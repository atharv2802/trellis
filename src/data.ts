import { createClient } from '@supabase/supabase-js'

export const showcase = import.meta.env.MODE === 'demo'
const url = showcase ? '' : import.meta.env.VITE_SUPABASE_URL
const key = showcase ? '' : import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const practice = showcase || (import.meta.env.DEV && !url && !key)
export const db = !practice && url && key ? createClient(url, key) : null

const demo = practice ? '/demo/' : '/'
export const sites = {
  Tandem: 'https://tandem-31s.pages.dev' + demo,
  Lantern: 'https://lantern-9tn.pages.dev' + demo,
}
export type App = keyof typeof sites

export interface Member {
  id: string
  name: string
  color: 'sprig' | 'luna'
}
interface Base {
  id: string
  owner: string | null // nobody means both of them
  photo?: boolean
}
export interface Plan extends Base {
  kind: 'plan'
  title: string
  date: string // the first day, if it repeats
  t: number | null // nothing means any time that day
  dur: number
  rep: number[] // the days of the week it repeats on
  remind: number
  done: string[]
  skip: string[]
}
export interface Todo extends Base {
  kind: 'todo'
  title: string
  day: string // in the Top 3 from this day on. Empty means the list
  done: string // the day it was done
  app?: App // it is finished in another app
}
export interface Habit extends Base {
  kind: 'habit'
  title: string
  color: string
  icon: string
  link?: Link // it follows a card on Today
  goal: number // minutes, or nothing for a simple tick
  days: number[]
}
export interface Streak extends Base {
  kind: 'streak'
  title: string
  since: string
}
export interface Step {
  title: string
  done: boolean
}
export interface Goal extends Base {
  kind: 'goal'
  title: string
  area: string
  by: string
  why: string
  steps: Step[]
  // It counts by hand, or by itself from the bookshelf or a habit.
  count?: { n: number; of: number; unit: string; from?: string; since: string }
}
export interface Book extends Base {
  kind: 'book'
  title: string
  page: number
  of: number
  opened: string // when it was last picked up
  finished: string
}
export interface Note extends Base {
  kind: 'note'
  title: string
  body: string
  pin: boolean
  changed: string
}
export interface Pin extends Base {
  kind: 'pin'
  title: string
  next: string
  art: string
}
export interface Settings extends Base {
  kind: 'me'
  words: Record<string, { word: string; why: string }> // one for each year
  wheel: number[]
  aim: Record<Aim, number>
  hide: string[]
  // Minutes for each part of the timer, and the tree it grows.
  focus: { work: number; short: number; long: number; tree: string; sound: boolean }
  remind: number
  tell: boolean
}
export type Aim = 'water' | 'sleep' | 'move' | 'pages' | 'books'
export type Link = 'water' | 'sleep' | 'move' | 'pages' | 'breathe'
export type Item = Plan | Todo | Habit | Streak | Goal | Book | Note | Pin | Settings
/* One whole focus session. */
export interface Tree {
  minutes: number
  kind: string
  what: string
}
/* What a person logged on one day. A habit's minutes are under "h:" and its id. A Tree is under
   "tree:" and the moment its session began. */
export interface Day {
  water?: number
  sleep?: number
  move?: number
  pages?: number
  breathe?: number
  mood?: number
  energy?: number
  line?: string
  good?: string[]
  well?: string // from the Sunday review
  kept?: string[] // the habits done that day, by the targets of that day
  [habit: `h:${string}`]: number
}
export interface Due {
  name: string
  day: string
}
export interface Loaded {
  me: string
  members: { id: string; name: string }[]
  items: (Item & { version: number })[]
  days: { member: string; day: string; data: Day }[]
  bills: Due[]
  wishes: Due[]
}

export interface Api {
  load(): Promise<Loaded>
  /* Answers with the new version. A copy older than the saved one is refused. */
  save(item: Item & { version: number }): Promise<number>
  drop(id: string): Promise<void>
  log(day: string, part: Day): Promise<void>
  photo(id: string): Promise<string>
  setPhoto(id: string, picture: string): Promise<void>
  /* Hangs up a wish in Lantern. */
  wish(name: string, kind: string): Promise<void>
}
/* The database said no, so trying again will not help. */
export class Refused extends Error {}

export async function rpc<T = void>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!db) throw Error('Connect Supabase to use Trellis.')
  const { data, error } = await db.rpc(name, args)
  if (!error) return data
  if (error.code === 'P0002')
    throw new Refused('That had just changed somewhere else. Here is the latest.')
  if (error.code === '42501') throw new Refused('This login cannot change that.')
  if (/^(22|23|P0001)/.test(error.code)) throw new Refused('That could not be saved.')
  throw Error('No connection. Trellis keeps trying.')
}
/* Tell the other person's phones. The change itself is already safe, so a failure is quiet. */
const announce = () => void db?.functions.invoke('trellis-news').catch(() => {})
const live: Api = {
  load: () => rpc('trellis'),
  async save(item) {
    const version = await rpc<number>('trellis_save', { item })
    if (item.kind === 'plan' && !item.owner) announce()
    return version
  },
  drop: (id) => rpc('trellis_drop', { target: id }),
  log: (day, part) => rpc('trellis_log', { on_day: day, part }),
  photo: (id) => rpc('trellis_photo', { target: id }),
  setPhoto: (id, picture) => rpc('trellis_set_photo', { target: id, picture }),
  wish: (name, kind) => rpc('lantern_add', { title: name, sort: kind, detail: '' }),
}
export const api: Promise<Api> = practice
  ? import('./practice').then((m) => m.api)
  : Promise.resolve(live)
