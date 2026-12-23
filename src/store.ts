import { useSyncExternalStore } from 'react'
import { api, Refused, type Day, type Item, type Loaded, type Member } from './data'

/* The planner as it is on this device. A change shows at once and is saved a moment later, in
   order. Until everything is saved, an answer from the database does not replace it. */
export interface Planner extends Omit<Loaded, 'members' | 'items'> {
  members: Member[]
  items: Item[]
}
type Change = { save: Item } | { drop: true } | { log: Day }

let planner: Planner | undefined
let trouble = ''
const versions = new Map<string, number>()
const outbox = new Map<string, Change>()
const listeners = new Set<() => void>()
let sending: Promise<void> | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let revision = 0
export const events = new EventTarget() // "refused", with what to tell the person

function show(next: Planner | undefined, message = '') {
  planner = next
  trouble = message
  for (const tell of listeners) tell()
}
const subscribe = (tell: () => void) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}
export const usePlanner = () => useSyncExternalStore(subscribe, () => planner)
export const useTrouble = () => useSyncExternalStore(subscribe, () => trouble)

export async function refresh() {
  await flush()
  const turn = ++revision
  try {
    const { members, items, ...rest } = await (await api).load()
    if (turn !== revision || outbox.size || sending) return
    versions.clear()
    show({
      ...rest,
      // In order of name, as in Tandem and Lantern, so each person is the same character in all.
      members: [...members]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((m, i) => ({ ...m, color: i ? 'luna' : 'sprig' })),
      items: items.map(({ version, ...item }) => {
        versions.set(item.id, version)
        return item as Item
      }),
    })
  } catch (e) {
    if (turn === revision) show(planner, (e as Error).message)
  }
}
export function forget() {
  revision++
  clearTimeout(timer)
  outbox.clear()
  versions.clear()
  show(undefined)
}

function later() {
  revision++ // an answer that is on its way is now old
  clearTimeout(timer)
  timer = setTimeout(flush, 250)
}
export function flush(): Promise<void> {
  clearTimeout(timer)
  return (sending ??= send().finally(() => (sending = undefined)))
}
async function send() {
  const server = await api
  for (let next; (next = outbox.entries().next().value);) {
    const [key, change] = next
    outbox.delete(key)
    try {
      if ('save' in change) {
        const version = versions.get(key) ?? 0
        versions.set(key, await server.save({ ...change.save, version }))
      } else if ('log' in change) await server.log(key, change.log)
      else if (versions.has(key)) {
        await server.drop(key)
        versions.delete(key)
      }
      if (trouble) show(planner)
    } catch (e) {
      if (e instanceof Refused) {
        // The saved copy is the true one, so show that.
        events.dispatchEvent(new CustomEvent('refused', { detail: e.message }))
        setTimeout(refresh)
        continue
      }
      // Keep the change, unless a newer one took its place meanwhile.
      const newer = outbox.get(key)
      if (!newer) outbox.set(key, change)
      else if ('log' in newer && 'log' in change)
        outbox.set(key, { log: { ...change.log, ...newer.log } })
      show(planner, (e as Error).message)
      timer = setTimeout(flush, 5000)
      return
    }
  }
}
/* A phone may close the page soon after it is hidden. */
document.addEventListener('visibilitychange', () => document.hidden && flush())
addEventListener('online', flush)

export function save(item: Item) {
  const { items } = planner!
  const known = items.some((i) => i.id === item.id)
  show({
    ...planner!,
    items: known ? items.map((i) => (i.id === item.id ? item : i)) : [...items, item],
  })
  outbox.set(item.id, { save: item })
  later()
}
export function drop(id: string) {
  show({ ...planner!, items: planner!.items.filter((i) => i.id !== id) })
  outbox.set(id, { drop: true })
  later()
}
export function log(day: string, part: Day) {
  const { me, days } = planner!
  const old = days.find((d) => d.member === me && d.day === day)
  const data = { ...old?.data, ...part }
  show({ ...planner!, days: [...days.filter((d) => d !== old), { member: me, day, data }] })
  const waiting = outbox.get(day)
  outbox.set(day, { log: { ...(waiting && 'log' in waiting && waiting.log), ...part } })
  later()
}
/* Makes some changes, and answers with a way to take exactly those back. */
export function undoable(changes: () => void) {
  const before = planner!.items
  changes()
  const after = planner!.items
  const gone = before.filter((i) => !after.includes(i))
  const made = after.filter((i) => !before.some((b) => b.id === i.id))
  return () => {
    for (const item of made) drop(item.id)
    for (const item of gone) save(item)
  }
}
export const create = <T extends Item>(item: Omit<T, 'id'>) => {
  const made = { ...item, id: crypto.randomUUID() } as T
  save(made)
  return made
}

/* Each photo is fetched once while the app is open. One that failed may be tried again. */
const photos = new Map<string, Promise<string>>()
export function photo(id: string) {
  if (!photos.has(id)) {
    const picture = api.then((a) => a.photo(id))
    photos.set(id, picture)
    picture.catch(() => photos.delete(id))
  }
  return photos.get(id)!
}
/* The item is saved first, because the photo is kept with it. */
export async function setPhoto(id: string, picture: string) {
  await flush()
  await (await api).setPhoto(id, picture)
  photos.set(id, Promise.resolve(picture))
  const item = planner!.items.find((i) => i.id === id)
  if (item)
    show({
      ...planner!,
      items: planner!.items.map((i) => (i === item ? { ...i, photo: true } : i)),
    })
}
