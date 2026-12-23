import assert from 'node:assert/strict'
import test from 'node:test'
import { count, repeats, mondayOf, plus } from '../src/dates.ts'
import * as plan from '../src/planner.ts'
import { read } from '../src/reader.ts'

const today = '2026-12-23' // a Wednesday
const line = (text) => {
  const { to, title, date, t, dur, rep } = read(text, today, 'Mira')
  return { to, title, date, t, dur, rep: repeats(rep) }
}
const plain = { date: '', t: null, dur: 30, rep: '' }

test('a typed line finds its day, time and place', () => {
  const cases = {
    'dentist tue 4pm': { to: 'My planner', title: 'Dentist', date: '2026-12-29', t: 960 },
    'gym every mon wed fri 7am': {
      ...{ to: 'My planner', title: 'Gym', date: today, t: 420, rep: 'Mon, Wed, Fri' },
    },
    'dinner with Mira sat 8:30pm for 2 hours': {
      ...{ to: 'Both planners', title: 'Dinner with Mira', date: '2026-12-26', t: 1230, dur: 120 },
    },
    'stretch every day': { to: 'My planner', title: 'Stretch', date: today, rep: 'Every day' },
    'call home tomorrow': { to: 'My planner', title: 'Call home', date: '2026-12-24' },
    'passport 5 jan 10am': { to: 'My planner', title: 'Passport', date: '2027-01-05', t: 600 },
    'party dec 31': { to: 'My planner', title: 'Party', date: '2026-12-31' },
    'meeting at 14:30': { to: 'My planner', title: 'Meeting', date: today, t: 870 },
    'lunch wed 12pm': { to: 'My planner', title: 'Lunch', date: today, t: 720 },
    'buy flowers': { to: 'The list', title: 'Buy flowers' },
    'fix the wedding frame': { to: 'The list', title: 'Fix the wedding frame' },
    'paid 400 for lunch': { to: 'Tandem', title: 'Paid 400 for lunch' },
    'try Paper Moon Ramen': { to: 'Lantern', title: 'Paper Moon Ramen' },
    'watch the lighthouse film': { to: 'Lantern', title: 'Watch the lighthouse film' },
  }
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(line(text), { ...plain, ...expected }, text)
})
test('a measure is logged', () => {
  assert.deepEqual(read('drank 2 glasses of water', today, 'Mira').log, ['water', 2])
  assert.deepEqual(read('read 20 pages', today, 'Mira').log, ['pages', 20])
  assert.deepEqual(read('walked for 30 min', today, 'Mira').log, ['move', 30])
  assert.deepEqual(read('slept 7.5 hours', today, 'Mira').log, ['sleep', 7.5])
  assert.equal(read('read the lease', today, 'Mira').to, 'The list')
})

const item = (kind, more) => ({ id: kind, owner: 'k', kind, ...more })
const planner = (items, days = [], more = {}) => ({
  ...{ me: 'k', members: [], bills: [], wishes: [] },
  items,
  days: Object.entries(days).map(([day, data]) => ({ member: 'k', day, data })),
  ...more,
})
const event = (more) => ({
  ...item('plan', { title: 'Gym', date: today, t: 420, dur: 60, rep: [], remind: 0 }),
  ...{ done: [], skip: [] },
  ...more,
})

test('a repeating plan starts on its first day and leaves out skipped ones', () => {
  const gym = event({ rep: [1, 3], skip: ['2026-12-28'] })
  assert.deepEqual(
    ['2026-12-21', today, '2026-12-28', '2026-12-30', '2026-12-31'].map((d) => plan.occurs(gym, d)),
    [false, true, false, true, false],
  )
})
test('each view holds its own plans, shared ones, bills and wishes', () => {
  const p = planner(
    [event({ id: 'a' }), event({ id: 'b', owner: 'm' }), event({ id: 'c', owner: null, t: null })],
    {},
    { bills: [{ name: 'Power', day: today }], wishes: [{ name: 'Lake', day: today }] },
  )
  const ids = (view) => plan.on(p, today, view).map((e) => e.id)
  assert.deepEqual(ids('k'), ['c', 'Tandem:Power', 'Lantern:Lake', 'a'])
  assert.deepEqual(ids('m'), ['c', 'Tandem:Power', 'Lantern:Lake', 'b'])
  assert.equal(ids('both').length, 5)
})
test('seven days in a row earn a rest day, and a missed day uses it', () => {
  const run = (days) =>
    plan.run(plus(today, 1 - days.length), today, (d) => {
      const state = days.at(-1 - Math.round((Date.parse(today) - Date.parse(d)) / 864e5))
      return state === '-' ? null : state === 'x'
    })
  assert.deepEqual(run([...'xxxxxxx.x']), { days: 8, rest: 0 })
  assert.deepEqual(run([...'xxx.xx']), { days: 2, rest: 0 })
  assert.deepEqual(run([...'xx--x']), { days: 3, rest: 0 })
  assert.deepEqual(run([...'xxx.']), { days: 3, rest: 0 }, 'today is not over yet')
})
test('a new target does not change what was kept before', () => {
  const water = item('habit', { id: 'w', link: 'water', goal: 0, days: [0, 1, 2, 3, 4, 5, 6] })
  const days = { '2026-12-22': { water: 5, kept: ['w'] }, [today]: { water: 5 } }
  assert.deepEqual(plan.kept(planner([water], days), 'k', { water: 5 }), [])
  assert.deepEqual(plan.habitRun(planner([water], days), water, today), { days: 1, rest: 0 })
})
test('what was not finished comes along to today', () => {
  const todo = (id, day, done) => item('todo', { id, title: id, day, done })
  const p = planner([
    todo('old', '2026-12-20', ''),
    todo('was done', '2026-12-20', '2026-12-21'),
    todo('just done', '2026-12-20', today),
    todo('later', '2026-12-28', ''),
    todo('list', '', ''),
  ])
  assert.deepEqual(
    plan.topOf(p, 'k', today).map((t) => t.id),
    ['old', 'just done'],
  )
  assert.deepEqual(
    plan.listOf(p, 'k', today).map((t) => t.id),
    ['list'],
  )
})
test('goals count from the bookshelf and from a habit', () => {
  const book = (finished) => item('book', { title: 'x', finished, opened: '' })
  const goal = (from, since) => item('goal', { count: { n: 2, of: 12, unit: 'x', from, since } })
  const h = item('habit', { id: 'h', goal: 0, days: [0, 1, 2, 3, 4, 5, 6] })
  const days = {
    '2026-12-20': { kept: ['h'] },
    '2026-12-22': { kept: ['h'] },
    [today]: { 'h:h': 1 },
  }
  const p = planner([h, book('2026-01-02'), book('2025-12-31'), book('')], days)
  assert.equal(plan.counted(p, goal('books', '2026-01-01'), today), 3)
  assert.equal(plan.counted(p, goal('h', '2026-12-21'), today), 4)
  assert.equal(plan.counted(p, goal(undefined, today), today), 2)
})
test('trees come in the order they were planted, for one person or both', () => {
  const tree = { minutes: 25, kind: 'oak', what: '' }
  const p = planner([], {
    '2026-12-21': { 'tree:9': tree },
    [today]: { 'tree:30': tree, water: 2 },
  })
  p.days.push({ member: 'm', day: today, data: { 'tree:20': tree } })
  const at = (...args) => plan.treesIn(p, ...args).map((t) => t.at)
  assert.deepEqual(at('k', '2026-12-21', today), [9, 30])
  assert.deepEqual(at('both', today, today), [20, 30])
})
test('free evenings and hours', () => {
  const p = planner([event({ date: '2026-12-25', t: 1170 }), event({ date: today, t: 840 })])
  assert.deepEqual(plan.freeEvenings(p, mondayOf(today), today), [
    ...[today, '2026-12-24', '2026-12-26', '2026-12-27'],
  ])
  assert.equal(plan.freeHours(p, 'k', '2026-12-27', 1200), 2)
})
test('words', () => {
  assert.equal(count(1, 'day'), '1 day')
  assert.equal(count(2, 'day'), '2 days')
})
