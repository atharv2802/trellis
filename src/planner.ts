import { mondayOf, plus, week, weekday } from './dates.ts'
import type { App, Book, Day, Goal, Habit, Item, Link, Plan, Settings, Todo, Tree } from './data'
import type { Planner } from './store'

/* Whose planner is open: a person's id, or both of them. */
export type View = string
/* A plan on one day. Bills and wishes come from the other two apps and cannot be changed here. */
export interface Entry extends Omit<Plan, 'done'> {
  done: boolean
  from?: App
}

const defaults: Omit<Settings, 'id' | 'owner'> = {
  kind: 'me',
  words: {},
  wheel: [5, 5, 5, 5, 5, 5, 5, 5],
  aim: { water: 8, sleep: 8, move: 30, pages: 20, books: 12 },
  hide: [],
  focus: { work: 25, short: 5, long: 15, tree: 'oak', sound: true },
  remind: 30,
  tell: true,
}
export const settings = (p: Planner, member: string): Settings => ({
  ...defaults,
  ...p.items.find((i): i is Settings => i.kind === 'me' && i.owner === member),
  id: member,
  owner: member,
})
export const own = <K extends Item['kind']>(p: Planner, kind: K, member: string) =>
  p.items.filter((i): i is Extract<Item, { kind: K }> => i.kind === kind && i.owner === member)
/* Notes and pins of one person, with the shared ones. */
export const seen = <K extends 'note' | 'pin'>(p: Planner, kind: K, member: string) =>
  p.items.filter(
    (i): i is Extract<Item, { kind: K }> =>
      i.kind === kind && (i.owner === member || i.owner === null),
  )

export function occurs(e: Pick<Plan, 'date' | 'rep' | 'skip'>, day: string) {
  if (!e.rep.length) return e.date === day
  return day >= e.date && e.rep.includes(weekday(day)) && !e.skip.includes(day)
}
/* Everything on a day, earliest first and things without a time before those. */
export function on(p: Planner, day: string, view: View): Entry[] {
  const plans: Entry[] = p.items
    .filter(
      (i): i is Plan =>
        i.kind === 'plan' &&
        (view === 'both' || i.owner === view || i.owner === null) &&
        occurs(i, day),
    )
    .map((e) => ({ ...e, date: day, done: e.done.includes(day) }))
  const outside = (from: App, list: Planner['bills']): Entry[] =>
    list
      .filter((x) => x.day === day)
      .map((x) => ({
        id: `${from}:${x.name}`,
        owner: null,
        kind: 'plan',
        title: from === 'Tandem' ? `${x.name} due` : x.name,
        date: day,
        t: null,
        dur: 0,
        rep: [],
        remind: 0,
        skip: [],
        done: false,
        from,
      }))
  return [...plans, ...outside('Tandem', p.bills), ...outside('Lantern', p.wishes)].sort(
    (a, b) => (a.t ?? -1) - (b.t ?? -1) || b.dur - a.dur,
  )
}

/* ---------- days and habits ---------- */
export const dayOf = (p: Planner, member: string, day: string): Day =>
  p.days.find((d) => d.member === member && d.day === day)?.data ?? {}
export const linked: Record<Link, [string, (s: Settings) => number]> = {
  water: ['glasses', (s) => s.aim.water],
  sleep: ['hours', (s) => s.aim.sleep],
  move: ['min', (s) => s.aim.move],
  pages: ['pages', (s) => s.aim.pages],
  breathe: ['min', () => 1],
}
/* How far a habit is: what is done, out of what, and whether that is enough. */
export function progress(h: Habit, data: Day, s: Settings) {
  const got = (h.link ? data[h.link] : data[`h:${h.id}`]) ?? 0
  const goal = h.link ? linked[h.link][1](s) : h.goal
  return { got, goal, done: got > 0 && got >= goal }
}
export const due = (p: Planner, member: string, day: string) =>
  own(p, 'habit', member).filter((h) => h.days.includes(weekday(day)))
/* Which habits are done with these numbers. It is kept with the day, so that a new target later
   does not change the past. */
export const kept = (p: Planner, member: string, data: Day) => {
  const s = settings(p, member)
  return own(p, 'habit', member)
    .filter((h) => progress(h, data, s).done)
    .map((h) => h.id)
}
const keptOn = (p: Planner, member: string, day: string, today: string) =>
  day === today ? kept(p, member, dayOf(p, member, day)) : (dayOf(p, member, day).kept ?? [])
/* Days in a row. Every seven earn a rest day, up to three, and a missed day uses one up. */
export function run(from: string, today: string, state: (day: string) => boolean | null) {
  let days = 0
  let rest = 0
  for (let day = from; day <= today; day = plus(day, 1)) {
    const did = state(day)
    if (did) {
      days++
      if (days % 7 === 0) rest = Math.min(3, rest + 1)
    } else if (did === false && day !== today) {
      if (rest) rest--
      else days = 0
    }
  }
  return { days, rest }
}
const firstDay = (p: Planner, member: string, today: string) =>
  p.days.reduce((a, d) => (d.member === member && d.day < a ? d.day : a), today)
export const habitRun = (p: Planner, h: Habit, today: string) =>
  run(firstDay(p, h.owner!, today), today, (d) =>
    h.days.includes(weekday(d)) ? keptOn(p, h.owner!, d, today).includes(h.id) : null,
  )
export const memberRun = (p: Planner, member: string, today: string) =>
  run(firstDay(p, member, today), today, (d) => keptOn(p, member, d, today).length > 0)

/* ---------- the Top 3 and the list ---------- */
/* The day's three. What was not finished comes along to the next day. */
export const topOf = (p: Planner, member: string, day: string) =>
  own(p, 'todo', member).filter((t) => !t.app && t.day && (t.done ? t.done === day : t.day <= day))
export const listOf = (p: Planner, member: string, today: string) =>
  own(p, 'todo', member).filter((t) => !t.app && !t.day && (!t.done || t.done === today))
export const isOpen = (t: Todo) => !t.done

/* ---------- how a day is going ---------- */
interface Tickable {
  done: boolean
}
const things = (p: Planner, member: string, today: string): Tickable[] => {
  const did = keptOn(p, member, today, today)
  return [
    ...topOf(p, member, today).map((t) => ({ done: !!t.done })),
    ...due(p, member, today).map((h) => ({ done: did.includes(h.id) })),
  ]
}
/* A person's own flowers, and the gold ones they share. */
export function garden(p: Planner, member: string, today: string) {
  const plans = on(p, today, member).filter((e) => !e.from)
  const tally = (list: Tickable[]) => ({
    done: list.filter((x) => x.done).length,
    all: list.length,
  })
  const mine = tally([...things(p, member, today), ...plans.filter((e) => e.owner === member)])
  const both = tally(plans.filter((e) => !e.owner))
  const done = mine.done + both.done
  const all = mine.all + both.all
  return { mine, both, done, all, percent: all ? Math.round((100 * done) / all) : 0 }
}
/* How full a day was, from 0 to 4. */
export function level(p: Planner, member: string, day: string, today: string) {
  if (day > today) return 0
  const plans = on(p, day, member).filter((e) => e.done).length
  const todos = own(p, 'todo', member).filter((t) => t.done === day).length
  return Math.min(4, Math.ceil((keptOn(p, member, day, today).length + plans + todos) / 3))
}
export const flowers = (p: Planner, member: string, day: string, today: string) =>
  keptOn(p, member, day, today).length +
  on(p, day, member).filter((e) => e.done).length +
  own(p, 'todo', member).filter((t) => t.done === day).length

/* Everything planted between two days, oldest first. */
export const treesIn = (p: Planner, view: View, from: string, to: string) =>
  p.days
    .filter((d) => (view === 'both' || d.member === view) && d.day >= from && d.day <= to)
    .flatMap(({ member, data }) =>
      Object.entries(data)
        .filter(([key]) => key.startsWith('tree:'))
        .map(([key, tree]) => ({ ...(tree as Tree), at: Number(key.slice(5)), member })),
    )
    .sort((a, b) => a.at - b.at)

/* ---------- books and goals ---------- */
export const reading = (p: Planner, member: string) =>
  own(p, 'book', member)
    .filter((b) => !b.finished)
    .sort((a, b) => b.opened.localeCompare(a.opened))
export const shelf = (p: Planner, member: string) =>
  own(p, 'book', member)
    .filter((b) => b.finished)
    .sort((a, b) => a.finished.localeCompare(b.finished))
export const finishedIn = (books: Book[], year: number) =>
  books.filter((b) => b.finished.startsWith(String(year))).length
export function counted(p: Planner, g: Goal, today: string) {
  const { n, from, since } = g.count!
  if (from === 'books') return n + shelf(p, g.owner!).filter((b) => b.finished >= since).length
  if (!from) return n
  const days = p.days.filter((d) => d.member === g.owner && d.day >= since && d.day !== today)
  return (
    n +
    days.filter((d) => d.data.kept?.includes(from)).length +
    Number(keptOn(p, g.owner!, today, today).includes(from))
  )
}

/* ---------- free time ---------- */
/* Evenings of a week when neither of them has a plan between 6 and 10. */
export const freeEvenings = (p: Planner, monday: string, today: string) =>
  week(monday).filter(
    (d) =>
      d >= today && !on(p, d, 'both').some((e) => e.t !== null && e.t < 1320 && e.t + e.dur > 1080),
  )
/* Hours without a plan between 7am and 10pm, from now to the end of the week. */
export function freeHours(p: Planner, view: View, today: string, now: number) {
  let free = 0
  for (const day of week(mondayOf(today)).filter((d) => d >= today)) {
    let t = day === today ? Math.max(420, now) : 420
    for (const e of on(p, day, view)) {
      if (e.t === null) continue
      if (e.t > t) free += Math.min(e.t, 1320) - Math.min(t, 1320)
      t = Math.max(t, Math.min(1320, e.t + e.dur))
    }
    free += Math.max(0, 1320 - t)
  }
  return Math.round(free / 60)
}
