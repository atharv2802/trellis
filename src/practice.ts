import { Refused, type Api, type Day, type Item, type Loaded } from './data'
import { mondayOf, plus, today, weekday } from './dates'

/* A made-up household, kept in this browser. Two windows share it, one for each person. */
const members = [
  { id: 'kabir', name: 'Kabir' },
  { id: 'mira', name: 'Mira' },
]
const me = () => members.find((m) => m.id === sessionStorage.me)?.id ?? members[0].id
const ALL = [1, 2, 3, 4, 5, 6, 0]
const WORKDAYS = [1, 2, 3, 4, 5]

type Saved = Item & { version: number }
interface Store {
  items: Saved[]
  days: Loaded['days']
  photos: Record<string, string>
  wishes: Loaded['wishes']
}

function sample(): Store {
  const now = today()
  const monday = mondayOf(now)
  const items: Saved[] = []
  const [k, m] = members.map((x) => x.id)
  const add = (owner: string | null, item: object) => {
    const id = 'sample-' + items.length
    items.push({ ...item, id, owner, version: 1 } as Saved)
    return id
  }
  const plan = (owner: string | null, title: string, day: string, t: number | null, more = {}) => {
    const p = { kind: 'plan', title, date: day, t, dur: 30, rep: [], remind: 0, done: [], skip: [] }
    add(owner, { ...p, ...more })
  }
  /* A repeating plan that was mostly kept until today. */
  const routine = (owner: string, title: string, t: number, dur: number, rep: number[]) => {
    const from = plus(monday, -14)
    const past = Array.from({ length: 21 }, (_, i) => plus(from, i)).filter((d) => d < now)
    const done = past.filter((d, i) => rep.includes(weekday(d)) && i % 9 !== 4)
    plan(owner, title, from, t, { dur, rep, done })
  }
  routine(k, 'Gym', 420, 45, [1, 3, 5])
  routine(k, 'Deep work', 570, 120, WORKDAYS)
  routine(k, 'Plan the week', 1020, 60, [0])
  routine(m, 'Yoga', 450, 45, ALL)
  plan(null, 'Lunch together', now, 780, { dur: 60 })
  plan(k, 'Dentist', now, 960, { dur: 45, remind: 30 })
  plan(m, 'Pick up the parcel', now, 1020, { remind: 15 })
  plan(null, 'Film night', now, 1260, { dur: 120, remind: 30 })
  plan(m, 'Pottery class', plus(now, 1), 1080, { dur: 120, remind: 60 })
  plan(null, 'Dinner with friends', plus(now, 2), 1170, { dur: 120 })
  plan(k, 'Call home', plus(now, 3), 600)
  plan(m, 'Paint the shelf', plus(now, 3), 660, { dur: 90 })

  const todo = (owner: string, title: string, day = '', done = '') =>
    add(owner, { kind: 'todo', title, day, done })
  todo(k, 'Finish the proposal', now, now)
  todo(k, '30 minute walk', now)
  todo(k, 'Call the bank', now)
  for (const t of ['Buy flowers', 'Renew the library card', 'Fix the balcony light']) todo(k, t)
  todo(m, 'Send the sketches', now, now)
  todo(m, 'Book the train', now, now)
  todo(m, 'Water the plants', now)
  for (const t of ['Return the jacket', 'Print the photos']) todo(m, t)

  const habit = (owner: string, title: string, color: string, icon: string, more = {}) =>
    add(owner, { kind: 'habit', title, color, icon, goal: 0, days: ALL, ...more })
  const both = (owner: string) => [
    habit(owner, 'Drink water', 'blue', 'water', { link: 'water' }),
    habit(owner, 'Move', 'coral', 'move', { link: 'move' }),
    habit(owner, 'Sleep', 'lilac', 'sleep', { link: 'sleep' }),
    habit(owner, 'Read', 'tan', 'pages', { link: 'pages' }),
    habit(owner, 'Breathe', 'sky', 'breathe', { link: 'breathe' }),
  ]
  const usual = both(k)
  const spanish = habit(k, 'Spanish', 'mint', 'talk', { goal: 10 })
  const his = [...usual, spanish, habit(k, 'Phone down by 10', 'rose', 'phone')]
  habit(k, 'Call family', 'gold', 'heart', { days: [0] })
  const theirUsual = both(m)
  const draw = habit(m, 'Draw something', 'gold', 'pencil', { goal: 20 })
  const hers = [...theirUsual, draw, habit(m, 'Lights out by 11', 'rose', 'sleep')]

  const goal = (owner: string, title: string, area: string, by: string, why: string, more = {}) =>
    add(owner, { kind: 'goal', title, area, by, why, steps: [], ...more })
  const steps = (...list: string[]) => ({
    steps: list.map((s) => ({ title: s.replace(/^\*/, ''), done: s.startsWith('*') })),
  })
  goal(k, 'Run a half marathon', 'Body', 'October', 'To feel strong, not just tired.', {
    ...steps(
      '*Run 5 km without stopping',
      '*Buy proper shoes',
      'Run 10 km',
      'Sign up for the race',
    ),
  })
  goal(k, 'Breathe 100 times', 'Mind', 'March', 'A quieter head, a minute at a time.', {
    count: { n: 30, of: 100, unit: 'times', from: his[4], since: plus(now, -5) },
  })
  goal(
    k,
    'Speak basic Spanish',
    'Growth',
    'December',
    'So the next trip starts with a real hello.',
    {
      ...steps(
        '*Finish the first course',
        'Ten minutes a day for a month',
        'Order dinner in Spanish',
      ),
    },
  )
  goal(m, 'Sell my first print', 'Work', 'June', 'One stranger, one wall.', {
    ...steps('*Choose ten sketches', '*Find a print shop', 'Set up a small shop page'),
  })
  goal(m, 'Learn to swim', 'Body', 'August', 'To stop staying in the shallow end.', {
    ...steps('Book the first lesson', 'Swim one length'),
  })

  const book = (owner: string, title: string, page: number, of: number, i = 0) =>
    add(owner, {
      ...{ kind: 'book', title, page, of, opened: plus(now, -i) },
      finished: page === of ? plus(now, -9 * i) : '',
    })
  book(k, 'The Long Way Home', 148, 240)
  book(k, 'Kitchen Garden Days', 74, 288, 3)
  const his2 = [
    'Salt and Paper',
    'The Quiet Map',
    'Nine Winters',
    'Low Tide',
    'Small Rooms',
    'Moss',
  ]
  his2.forEach((t, i) => book(k, t, 200, 200, 7 - i))
  book(m, 'A Field of Stars', 212, 310)
  const hers2 = ['Paper Boats', 'The Glass Lake', 'Hours of Rain', 'Tall Grass', 'Tin Stars']
  hers2.forEach((t, i) => book(m, t, 200, 200, 6 - i))

  const note = (owner: string | null, title: string, back: number, body: string, pin = false) =>
    add(owner, { kind: 'note', title, body, pin, changed: plus(now, -back) })
  const packing = 'Warm socks\nBoard game\nThe good coffee\nCharge the torch thu 6pm'
  note(null, 'Packing for the cabin', 0, packing, true)
  note(
    k,
    'Ideas for the proposal',
    1,
    'Start with the problem, not the plan.\nOne page. One picture.',
  )
  note(null, 'Dinner with friends', 3, 'Seven people.\nMake the lemon cake again.')
  note(m, 'Print shop questions', 1, 'Which paper holds dark blue best?\nHow long for ten copies?')

  const pin = (owner: string | null, title: string, next: string, art: string) =>
    add(owner, { kind: 'pin', title, next, art })
  pin(null, 'A cabin by the lake', 'Pick a weekend in March', 'lake')
  pin(k, 'Cross that finish line', 'Sign up for the race', 'run')
  pin(null, 'A long table of friends', 'Write the guest list', 'table')
  pin(m, 'My print on a wall', 'Order the paper', 'print')
  pin(k, 'Sleep under real stars', 'Borrow a tent', 'tent')
  pin(m, 'Plants in every window', 'Repot the fern', 'plants')

  const streak = (owner: string, title: string, days: number) =>
    add(owner, { kind: 'streak', title, since: plus(now, -days) })
  streak(k, 'No phone in bed', 5)
  streak(k, 'No sugar on weekdays', 12)
  streak(m, 'Tea, not coffee', 3)

  const year = String(new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0))
  const person = (
    id: string,
    word: string,
    why: string,
    wheel: number[],
    aim: object,
    tree: string,
  ) =>
    items.push({
      ...{ id, owner: id, version: 1, kind: 'me', words: { [year]: { word, why } }, wheel },
      aim: { water: 8, sleep: 8, move: 30, pages: 20, books: 12, ...aim },
      focus: { work: 25, short: 5, long: 15, tree, sound: true },
      ...{ hide: [], remind: 30, tell: true },
    } as Saved)
  person(k, 'Steady', 'Small things, done every day.', [6, 7, 8, 6, 8, 7, 4, 7], {}, 'oak')
  person(m, 'Bold', 'Say yes a little sooner.', [7, 6, 7, 5, 9, 8, 7, 8], { pages: 15 }, 'cherry')

  const days: Store['days'] = []
  /* Focus sessions of one day, from 10 in the morning. */
  const kinds = ['oak', 'pine', 'cherry', 'maple', 'birch', 'willow']
  const grove = (day: string, many: number, turn: number, work: string[]) =>
    Object.fromEntries(
      Array.from({ length: many }, (_, i) => [
        `tree:${Date.parse(day + 'T10:00+05:30') + i * 18e5}`,
        { minutes: 25, kind: kinds[(turn + i * 2) % 6], what: work[(turn + i) % work.length] },
      ]),
    )
  const work = {
    [k]: ['The proposal', 'Spanish', 'Deep work'],
    [m]: ['Sketches', 'Print shop page', 'Drawing'],
  }
  for (let i = 24; i > 0; i--) {
    const day = plus(now, -i)
    const log = (member: string, habits: string[], turn: number) => {
      const done = habits.filter((_, n) => (i * 3 + n * 5 + turn) % 7 > 1 || i < 4 + n)
      const data: Day = {
        water: 5 + ((i + turn) % 4),
        sleep: 7 + ((i * 3 + turn) % 5) / 2,
        move: 10 * ((i + turn) % 5),
        pages: 6 * ((i + turn) % 4),
        mood: [3, 2, 4, 1, 3, 2, 4][(i + turn) % 7],
        kept: done,
        ...grove(day, (i * 3 + turn) % 5, i + turn, work[member]),
      }
      days.push({ member, day, data })
    }
    log(k, his, 0)
    log(m, hers, 3)
  }
  const last = (member: string, back: number, more: Day) =>
    Object.assign(days.find((d) => d.member === member && d.day === plus(now, -back))!.data, more)
  last(k, 1, {
    line: 'Hard thing done before lunch.',
    good: ['Finished the outline', 'Coffee with extra foam', 'Early night'],
  })
  last(k, 2, {
    line: 'Slept badly, still moved. That counts.',
    good: ['The gym was empty', '', ''],
  })
  last(m, 1, { line: 'Laughed so much at dinner.', good: ['The joke about the lamp', '', ''] })
  last(m, 2, { line: 'Quiet day. Needed it.' })
  const mine: Day = { water: 5, sleep: 7.5, move: 20, pages: 10, mood: 3, energy: 2 }
  days.push({
    member: k,
    day: now,
    data: { ...mine, ...grove(now, 2, 0, work[k]), [`h:${spanish}` as const]: 4 },
  })
  const theirs: Day = { water: 6, sleep: 8, move: 40, pages: 18, breathe: 1, mood: 4, energy: 3 }
  const words = { line: 'The light on the lake this morning.', well: 'We cooked twice.' }
  days.push({
    ...{ member: m, day: now },
    data: { ...theirs, ...grove(now, 3, 1, work[m]), ...words, [`h:${draw}` as const]: 20 },
  })
  return { items, days, photos: {}, wishes: [{ name: 'Mango Tree Café', day: now }] }
}

const read = (): Store => {
  if (!localStorage.planner) localStorage.planner = JSON.stringify(sample())
  return JSON.parse(localStorage.planner)
}
function write(change: (store: Store) => void) {
  const store = read()
  change(store)
  try {
    localStorage.planner = JSON.stringify(store)
  } catch {
    throw new Refused('This demo has no room for more photos.')
  }
}
const mayChange = (item?: Item) => item && (item.owner === null || item.owner === me())
const stale = () => new Refused('That had just changed somewhere else. Here is the latest.')

export const api: Api = {
  async load() {
    const { items, days, photos, wishes } = read()
    return {
      me: me(),
      members,
      items: items.map((i) => ({ ...i, photo: i.id in photos })),
      days,
      bills: [{ name: 'Electricity', day: today() }],
      wishes: [...wishes, { name: 'Night garden walk', day: plus(today(), 4) }],
    }
  },
  async save(item) {
    if (!mayChange(item)) throw new Refused('This login cannot change that.')
    write((s) => {
      const old = s.items.find((i) => i.id === item.id)
      if (old ? old.version !== item.version || !mayChange(old) : item.version) throw stale()
      const next = { ...item, version: item.version + 1 }
      s.items = old ? s.items.map((i) => (i === old ? next : i)) : [...s.items, next]
    })
    return item.version + 1
  },
  async drop(id) {
    write((s) => {
      if (!mayChange(s.items.find((i) => i.id === id))) throw stale()
      s.items = s.items.filter((i) => i.id !== id)
      delete s.photos[id]
    })
  },
  async log(day, part) {
    write((s) => {
      const old = s.days.find((d) => d.member === me() && d.day === day)
      if (old) Object.assign(old.data, part)
      else s.days.push({ member: me(), day, data: part })
    })
  },
  photo: async (id) => read().photos[id] ?? '',
  setPhoto: async (id, picture) => write((s) => void (s.photos[id] = picture)),
  wish: async () => {},
}
export function swap() {
  sessionStorage.me = members.find((m) => m.id !== me())!.id
}
export const reset = () => localStorage.removeItem('planner')
