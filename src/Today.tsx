import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Activity,
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  Clock,
  Compass,
  Droplet,
  Flame,
  Footprints,
  ListTodo,
  Minus,
  MoonStar,
  Pause,
  PencilLine,
  Play,
  Plus,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  Target,
  UsersRound,
  Wind,
  X,
} from 'lucide-react'
import { sites, type App, type Habit, type Link, type Plan, type Todo } from './data'
import { between, clock, count, dayName, format, long, plus, repeats } from './dates'
import {
  counted,
  dayOf,
  due,
  habitRun,
  isOpen,
  kept,
  linked,
  listOf,
  memberRun,
  on,
  own,
  progress,
  reading,
  settings,
  topOf,
  type Entry,
} from './planner'
import { read, type Line, type Measure, type Place } from './reader'
import {
  Add,
  canChange,
  Card,
  COLORS,
  Duo,
  Faces,
  Head,
  I,
  ICONS,
  Logo,
  Petals,
  STARTERS,
  Tick,
  useTrellis,
  vars,
  type Trellis,
} from './shared'
import { api } from './data'
import { create, drop, log, save, undoable, type Planner } from './store'

/* ---------- changes that more than one screen makes ---------- */
type Part = Parameters<typeof log>[1]
/* Logs something, and keeps which habits that makes done. */
export function note(p: Planner, day: string, part: Part) {
  const data = { ...dayOf(p, p.me, day), ...part }
  log(day, { ...part, kept: kept(p, p.me, data) })
}
export function addPlan(
  line: Pick<Line, 'title' | 'date' | 't' | 'dur' | 'rep'>,
  owner: string | null,
) {
  const { title, date, t, dur, rep } = line
  return create<Plan>({
    kind: 'plan',
    owner,
    title,
    date,
    t,
    dur,
    rep,
    remind: 0,
    done: [],
    skip: [],
  })
}
export const addTodo = (owner: string, title: string, more: Partial<Todo> = {}) =>
  create<Todo>({ kind: 'todo', owner, title, day: '', done: '', ...more })
export function toggle(p: Planner, id: string, day: string) {
  const plan = p.items.find((i): i is Plan => i.id === id && i.kind === 'plan')!
  const done = plan.done.includes(day) ? plan.done.filter((d) => d !== day) : [...plan.done, day]
  save({ ...plan, done })
}
export const when = (line: Pick<Line, 'date' | 't' | 'dur' | 'rep'>) =>
  [
    repeats(line.rep) || dayName(line.date),
    line.t !== null && clock(line.t),
    line.dur !== 30 && line.t !== null && long(line.dur),
  ]
    .filter(Boolean)
    .join(', ')
export function turn(p: Planner, today: string, pages: number) {
  const book = reading(p, p.me)[0]
  const so = dayOf(p, p.me, today).pages ?? 0
  const by = Math.max(-so, book ? Math.min(pages, book.of - book.page) : pages)
  if (!by) return
  note(p, today, { pages: so + by })
  if (book) save({ ...book, page: Math.max(0, book.page + by), opened: new Date().toISOString() })
}
export function measure({ p, today }: Trellis, what: Measure, n: number) {
  if (what === 'pages') return turn(p, today, n)
  const so = dayOf(p, p.me, today)[what] ?? 0
  note(p, today, { [what]: what === 'sleep' ? Math.min(12, n) : Math.max(0, so + n) })
}

/* ---------- clear your head ---------- */
const kinds = { Eat: 'A place to eat', Watch: 'A film', Go: 'A place to go', Buy: 'To buy' }
type Kind = keyof typeof kinds
const kindOf = (line: Line): Kind => (/^watch\b/i.test(line.text) ? 'Watch' : 'Eat')

export function Clear({
  draft,
  setDraft,
  lines,
  setLines,
}: {
  draft: string
  setDraft: (text: string) => void
  lines: Line[] | null
  setLines: (lines: Line[] | null) => void
}) {
  const t = useTrellis()
  const { p, me, other, mine, today, edit, tell } = t
  const [wishes, setWishes] = useState<Record<number, Kind>>({})
  if (!mine) {
    const shared = on(p, today, other.id).filter((e) => !e.owner && !e.from)
    return (
      <Card area="clear" label="Shared today">
        <Head icon={UsersRound} title="The two of you today" />
        {shared.length > 0 && (
          <ul className="rows">
            {shared.map((e) => (
              <li key={e.id} className={e.done ? 'gone' : ''}>
                <Duo />
                <button className="grow" onClick={() => edit(e)}>
                  <span className="name">{e.title}</span>
                  <small>{e.t === null ? 'Any time' : `${clock(e.t)}, ${long(e.dur)}`}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="foot">
          <span className="note">Shared plans show in both planners.</span>
          <button className="btn" onClick={() => edit({ owner: null })}>
            <I of={Plus} />
            Plan something together
          </button>
        </div>
      </Card>
    )
  }
  const change = (i: number, part: Partial<Line>) =>
    setLines(lines!.map((l, n) => (n === i ? { ...l, ...part } : l)))
  function finish() {
    const wished: [string, Kind][] = []
    let away = 0
    lines!.forEach((line, i) => {
      const { to, title, date, log: measured } = line
      if (to === 'The list') addTodo(me.id, title)
      else if (to === 'Log it') measure(t, ...measured!)
      else if (to === 'Lantern') wished.push([title, wishes[i] ?? kindOf(line)])
      else if (to === 'Tandem') {
        addTodo(me.id, title, { app: 'Tandem' })
        away++
      } else addPlan({ ...line, date: date || today }, to === 'Both planners' ? null : me.id)
    })
    const saved = lines!.length
    setLines(null)
    setDraft('')
    setWishes({})
    tell(
      away
        ? `Saved. ${count(away, 'thing')} to finish in Tandem.`
        : saved === 1
          ? 'Saved.'
          : `All ${saved} saved.`,
    )
    // A wish that does not get through goes back to the box, so it is not lost.
    for (const [name, kind] of wished)
      api
        .then((a) => a.wish(name, kind))
        .then(
          () => tell(`${name} is hanging in Lantern.`),
          () => {
            setDraft('try ' + name)
            tell(`${name} did not reach Lantern. Try it again.`)
          },
        )
  }
  const places: Place[] = ['My planner', 'Both planners', 'The list', 'Tandem', 'Lantern']
  const waiting = own(p, 'todo', me.id).filter((x) => x.app && isOpen(x))
  return (
    <Card area="clear" label="Clear your head">
      <Head
        icon={Sparkles}
        title="Clear your head"
        right={lines ? 'Check where each one goes' : 'One thought per line'}
      />
      {lines ? (
        <>
          <ul className="rows sorted">
            {lines.map((line, i) => (
              <li key={i}>
                <span className="grow">
                  <span className="name">{line.title}</span>
                  <small>
                    {line.to === 'The list'
                      ? 'No day yet'
                      : line.to === 'Log it'
                        ? 'Counts towards today'
                        : line.to === 'Tandem'
                          ? 'Money: you finish it in Tandem'
                          : line.to === 'Lantern'
                            ? 'A wish, for both of you to see'
                            : when({ ...line, date: line.date || today })}
                  </small>
                </span>
                {line.to === 'Lantern' && (
                  <select
                    aria-label={`What ${line.title} is`}
                    value={wishes[i] ?? kindOf(line)}
                    onChange={(e) => setWishes({ ...wishes, [i]: e.target.value as Kind })}
                  >
                    {Object.entries(kinds).map(([kind, words]) => (
                      <option key={kind} value={kind}>
                        {words}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  aria-label={`Where ${line.title} goes`}
                  value={line.to}
                  onChange={(e) => change(i, { to: e.target.value as Place })}
                >
                  {[...(line.log ? ['Log it'] : []), ...places].map((place) => (
                    <option key={place}>{place}</option>
                  ))}
                </select>
                <button
                  className="round"
                  aria-label={'Remove ' + line.title}
                  onClick={() => {
                    const rest = lines.filter((l) => l !== line)
                    setLines(rest.length ? rest : null)
                    setWishes({})
                  }}
                >
                  <I of={X} />
                </button>
              </li>
            ))}
          </ul>
          <div className="foot">
            <button className="quiet" onClick={() => setLines(null)}>
              Back to typing
            </button>
            <button className="btn" onClick={finish}>
              <I of={Check} />
              Save {lines.length === 1 ? 'it' : 'all ' + lines.length}
            </button>
          </div>
        </>
      ) : (
        <>
          <textarea
            className="field"
            aria-label="One thought per line"
            placeholder={'dentist tue 4pm\ngym every mon wed fri 7am\nbuy flowers'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="foot">
            <span className="note">Plans, chores, wishes, anything.</span>
            <button
              className="btn"
              disabled={!draft.trim()}
              onClick={() =>
                setLines(
                  draft
                    .split('\n')
                    .filter((l) => l.trim())
                    .map((l) => read(l, today, other.name)),
                )
              }
            >
              Sort it
              <I of={ArrowRight} />
            </button>
          </div>
        </>
      )}
      {waiting.map((x) => (
        <div key={x.id} className="wait">
          <Tick on={false} label={x.title} toggle={() => save({ ...x, done: today })} />
          <span className="grow">{x.title}</span>
          <Open app={x.app!}>Finish in {x.app}</Open>
        </div>
      ))}
    </Card>
  )
}
export const Open = ({ app, children }: { app: App; children: ReactNode }) => (
  <a className="tag" href={sites[app]} target="_blank" rel="noreferrer">
    <Logo of={app} />
    {children}
  </a>
)

/* ---------- the Top 3 and the list ---------- */
function Row({ todo }: { todo: Todo }) {
  const { mine, today, edit, tell } = useTrellis()
  const { title, done } = todo
  return (
    <li className={done ? 'gone' : ''}>
      <Tick
        on={!!done}
        label={title}
        toggle={mine && (() => save({ ...todo, done: done ? '' : today }))}
      />
      {mine && !done ? (
        <button
          className="grow name"
          aria-label={`Give ${title} a time`}
          onClick={() => edit({ title, todo })}
        >
          {title}
        </button>
      ) : (
        <span className="grow name">{title}</span>
      )}
      {mine && (
        <button
          className="round bin"
          aria-label={'Remove ' + title}
          onClick={() =>
            tell(
              `${title} removed.`,
              undoable(() => drop(todo.id)),
            )
          }
        >
          <I of={X} />
        </button>
      )}
    </li>
  )
}
export function Top() {
  const { p, who, me, mine, today } = useTrellis()
  const top = topOf(p, who.id, today)
  return (
    <Card area="top" label="Top 3">
      <Head
        icon={Target}
        title="Top 3"
        right={`${top.filter((x) => x.done).length} of ${top.length}`}
      />
      <ul className="rows">
        {top.map((x) => (
          <Row key={x.id} todo={x} />
        ))}
      </ul>
      {!mine && !top.length && <p className="note">Nothing picked yet.</p>}
      {mine && top.length < 3 && (
        <Add
          label="Add to the Top 3"
          placeholder={
            ['What matters most today?', 'And after that?', 'One more, if you like'][top.length]
          }
          add={(title) => addTodo(me.id, title, { day: today })}
        >
          <button className="btn2 plusb" aria-label="Add to the Top 3">
            <I of={Plus} />
          </button>
        </Add>
      )}
    </Card>
  )
}
export function List() {
  const { p, who, me, mine, today } = useTrellis()
  const list = listOf(p, who.id, today)
  return (
    <Card area="list" label="The list">
      <Head icon={ListTodo} title="The list" right={`${list.filter(isOpen).length} open`} />
      <ul className="rows">
        {list.map((x) => (
          <Row key={x.id} todo={x} />
        ))}
      </ul>
      {mine && (
        <Add
          label="Add to the list"
          placeholder="Add something with no day"
          add={(title) => addTodo(me.id, title)}
        />
      )}
    </Card>
  )
}

/* ---------- today's plan ---------- */
const parts: [string, (t: number | null) => boolean][] = [
  ['Any time', (t) => t === null],
  ['Morning', (t) => t !== null && t < 720],
  ['Afternoon', (t) => t !== null && t >= 720 && t < 1020],
  ['Evening', (t) => t !== null && t >= 1020],
]
export function PlanCard() {
  const { p, me, other, who, mine, today, now, edit, tell } = useTrellis()
  const list = on(p, today, who.id)
  const plans = list.filter((e) => !e.from)
  const row = (e: Entry) => {
    if (e.from)
      return (
        <li key={e.id}>
          <time>Today</time>
          <span className="grow">
            <span className="name">{e.title}</span>
            <small>
              {e.from === 'Tandem' ? 'It usually comes around now' : 'You picked today for it'}
            </small>
          </span>
          <Open app={e.from}>{e.from}</Open>
        </li>
      )
    const current = e.t !== null && e.t <= now && now < e.t + e.dur && !e.done
    const can = canChange(e, me)
    const words = (
      <>
        <span className="name">{e.title}</span>
        <small>
          {[e.t !== null && long(e.dur), repeats(e.rep)].filter(Boolean).join(' · ')}
          {e.t !== null && e.remind > 0 && (
            <>
              {' · '}
              <I of={Bell} />
              {e.remind} min before
            </>
          )}
        </small>
      </>
    )
    return (
      <li key={e.id} className={`${e.done ? 'gone' : ''} ${current ? 'now' : ''}`}>
        <time>{e.t === null ? 'Today' : current ? 'Now' : clock(e.t)}</time>
        {can ? (
          <button className="grow" onClick={() => edit(e)}>
            {words}
          </button>
        ) : (
          <span className="grow">{words}</span>
        )}
        {!e.owner && <Duo />}
        <Tick on={e.done} label={e.title} toggle={can && (() => toggle(p, e.id, today))} />
      </li>
    )
  }
  return (
    <Card area="plan" className="plan" label="Plan">
      <Head
        icon={Clock}
        title={mine ? 'Today’s plan' : `${who.name}’s plan`}
        right={`${plans.filter((e) => e.done).length} of ${plans.length}`}
      />
      {!list.length && <p className="note">Nothing planned. A free day.</p>}
      {parts.map(([name, fits]) => {
        const some = list.filter((e) => fits(e.t))
        return (
          some.length > 0 && (
            <div key={name}>
              <p className="part">{name}</p>
              <ul className="rows">{some.map(row)}</ul>
            </div>
          )
        )
      })}
      {mine && (
        <Add
          label="Add to your planner"
          placeholder={`Add a plan: lunch with ${other.name} fri 1pm`}
          add={(text) => {
            const line = read(text, today, other.name)
            const both = line.to === 'Both planners'
            const plan = { ...line, date: line.date || today }
            addPlan(plan, both ? null : me.id)
            tell(`${line.title}: ${when(plan)}${both ? ', in both planners' : ''}.`)
          }}
        >
          <button className="btn2 plusb" aria-label="Add">
            <I of={Plus} />
          </button>
        </Add>
      )}
    </Card>
  )
}

/* ---------- the day across the sky ---------- */
export function Sky() {
  const { p, me, who, mine, today, now, edit } = useTrellis()
  const plans = on(p, today, who.id).filter((e) => e.t !== null && e.t >= 360) as (Entry & {
    t: number
  })[]
  const busy = plans.find((e) => e.t <= now && now < e.t + e.dur && !e.done)
  const next = plans.find((e) => e.t > now)
  const at = (t: number) => ((t - 360) / 1080) * 94 + 3
  const high = (t: number) => 108 + 66 * ((t - 780) / 480) ** 2
  const run = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = run.current!
    el.scrollLeft = (el.scrollWidth * at(Math.max(360, now))) / 100 - el.clientWidth / 2
  }, [])
  const ends: number[] = []
  const here = Math.max(360, now)
  return (
    <Card area="sky" className="skycard" label="Your day across the sky">
      <Head
        icon={Sun}
        title={`${mine ? 'Your day' : who.name + '’s day'}, sunrise to midnight`}
        right={
          busy
            ? `${busy.title} until ${clock(busy.t + busy.dur)}`
            : next
              ? `Free until ${clock(next.t)}`
              : 'Free from here'
        }
      />
      <div className="skyrun" ref={run} tabIndex={0} aria-label="Scroll through the day">
        <div className="skyin">
          <svg viewBox="0 36 1000 226" preserveAspectRatio="none" aria-hidden>
            <g fill="#fff">
              {Array.from({ length: 26 }, (_, i) => (
                <circle
                  key={i}
                  cx={800 + ((i * 73) % 200)}
                  cy={18 + ((i * 47) % 150)}
                  r={0.8 + (i % 3) * 0.4}
                  opacity={0.3 + Math.min(0.6, ((i * 73) % 200) / 220)}
                />
              ))}
            </g>
            <path
              fill="none"
              stroke="#fff"
              strokeOpacity=".5"
              strokeDasharray="3 6"
              strokeWidth="1.5"
              d={
                'M' +
                Array.from({ length: 33 }, (_, i) => 420 + i * 22.5)
                  .map((t) => `${(at(t) * 10).toFixed(1)} ${(high(t) + 36).toFixed(1)}`)
                  .join('L')
              }
            />
            <path fill="#3f8168" d="M0 208C160 176 300 226 480 200S820 176 1000 206V262H0Z" />
            <path fill="#28604f" d="M0 230C200 208 380 246 600 224S880 216 1000 232V262H0Z" />
          </svg>
          <i className="nowv" style={{ left: at(here) + '%', top: Math.min(180, high(here)) }} />
          {now >= 390 && now <= 1170 && (
            <i className="sunb" style={{ left: at(now) + '%', top: high(now) }} />
          )}
          {plans.map((e) => {
            const x = at(e.t)
            let lane = ends.findIndex((end) => end <= x)
            if (lane < 0) lane = Math.min(2, ends.length)
            ends[lane] = x + Math.max(9, e.title.length * 0.85 + 3.5)
            const props = {
              className: `flag ${who.color}-c ${e.owner ? '' : 'both-c'} ${e.done ? 'gone' : ''}`,
              style: { top: 12 + lane * 50, ...(x > 86 ? { right: '1.5%' } : { left: x + '%' }) },
              children: (
                <>
                  <b>{e.title}</b>
                  <small>{clock(e.t)}</small>
                </>
              ),
            }
            return canChange(e, me) ? (
              <button key={e.id} {...props} onClick={() => edit(e)} />
            ) : (
              <span key={e.id} {...props} />
            )
          })}
          {[540, 720, 900, 1080, 1260].map((t) => (
            <span key={t} className="hr" style={{ left: at(t) + '%' }}>
              {t === 720 ? 'Noon' : clock(t)}
            </span>
          ))}
        </div>
      </div>
    </Card>
  )
}

/* ---------- habits as flowers ---------- */
export interface Timer {
  id: string
  day: string
  at: number
  from: number // minutes that were already there
}
const elapsed = (timer: Timer) => timer.from + (Date.now() - timer.at) / 60000
const tenth = (n: number) => Math.round(n * 10) / 10
/* The timer keeps running when Trellis is closed, and stops by itself at the goal. */
export function useTimer(p: Planner, tell: Trellis['tell']) {
  const [timer, setTimer] = useState<Timer | null>(() =>
    JSON.parse(localStorage.getItem('timer:' + p.me) ?? 'null'),
  )
  const habit = timer && own(p, 'habit', p.me).find((h) => h.id === timer.id)
  function keep(next: Timer | null) {
    if (next) localStorage.setItem('timer:' + p.me, JSON.stringify(next))
    else localStorage.removeItem('timer:' + p.me)
    setTimer(next)
  }
  function stop() {
    if (timer && habit)
      note(p, timer.day, { [`h:${habit.id}`]: tenth(Math.min(habit.goal, elapsed(timer))) })
    keep(null)
  }
  useEffect(() => {
    if (!timer) return
    if (!habit) return keep(null)
    const wait = (habit.goal - timer.from) * 60000 - (Date.now() - timer.at)
    const bell = setTimeout(
      () => {
        stop()
        tell(`${habit.title} done. That one is in bloom.`)
      },
      Math.max(0, wait),
    )
    return () => clearTimeout(bell)
  }, [timer, habit, p])
  return {
    timer,
    start(h: Habit, day: string) {
      stop()
      keep({ id: h.id, day, at: Date.now(), from: dayOf(p, p.me, day)[`h:${h.id}`] ?? 0 })
    },
    stop,
  }
}

function Sprouting({ share, color }: { share: number; color: string }) {
  const top = 50 - 34 * share
  return (
    <svg className="fw" viewBox="0 0 36 66" aria-hidden>
      <path
        stroke="#3f9c69"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
        d={`M18 68V${top}`}
      />
      <path
        fill="#66c069"
        d={`M18 ${top + 22}C11 ${top + 13} 4 ${top + 14} 1 ${top + 17}c4 7 11 9 17 5Z`}
      />
      <path fill="#4aa66f" d={`M18 ${top + 17}c6-9 13-8 17-5-4 7-11 9-17 5Z`} />
      {share === 1 ? (
        <g transform={`translate(18 ${top - 2}) scale(1.15)`}>
          <g className="bloom" fill={color}>
            <Petals />
          </g>
        </g>
      ) : (
        <path fill={color} d={`M18 ${top - 8}q7 6 0 13q-7-7 0-13Z`} />
      )}
    </svg>
  )
}
function Tile({
  h,
  timing,
  breathe,
}: {
  h: Habit
  timing: ReturnType<typeof useTimer>
  breathe: () => void
}) {
  const t = useTrellis()
  const { p, who, mine, today } = t
  const running = mine && timing.timer?.id === h.id && timing.timer
  const [, tick] = useState(0)
  useEffect(() => {
    if (!running) return
    const beat = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(beat)
  }, [!!running])
  const data = dayOf(p, who.id, today)
  const { got: saved, goal, done } = progress(h, data, settings(p, who.id))
  const got = running ? elapsed(running) : saved
  const share = done ? 1 : goal ? Math.min(0.96, got / goal) : 0
  const color = COLORS[h.color] ?? COLORS.mint
  const mark = <I of={done ? Check : (ICONS[h.icon] ?? Sprout)} />
  const more: Partial<Record<Link, number>> = { water: 1, move: 5, pages: 1 }
  const action: [string, ReactNode, () => void] | false =
    mine &&
    (h.link === 'breathe'
      ? ['Start breathing', <I of={Play} />, breathe]
      : h.link && more[h.link]
        ? [`More: ${h.title}`, <I of={Plus} />, () => measure(t, h.link as Measure, more[h.link!]!)]
        : !h.link && h.goal && !done
          ? running
            ? [`Pause ${h.title}`, <I of={Pause} />, timing.stop]
            : [`Start ${h.title}`, <I of={Play} />, () => timing.start(h, today)]
          : false)
  return (
    <div
      className={'tile ' + (done ? 'done' : '')}
      style={vars({ '--c': color, '--f': Math.round(share * 100) + '%' })}
    >
      <div className="tp">
        {mine && !h.link ? (
          <button
            className="ringi"
            aria-pressed={done}
            aria-label={h.title}
            onClick={() => {
              if (running) timing.stop()
              note(p, today, { [`h:${h.id}`]: done ? 0 : h.goal || 1 })
            }}
          >
            {mark}
          </button>
        ) : (
          <span className="ringi">{mark}</span>
        )}
        <span title="Days in a row">
          <I of={Flame} />
          {habitRun(p, h, today).days}
        </span>
        {action && (
          <button className="do" aria-label={action[0]} onClick={action[2]}>
            {action[1]}
          </button>
        )}
      </div>
      <span className="nm">{h.title}</span>
      <small>
        {goal
          ? `${h.link ? got : Math.floor(got)} of ${goal} ${h.link ? linked[h.link][0] : 'min'}`
          : done
            ? 'Done'
            : 'Not yet'}
      </small>
      <Sprouting share={share} color={color} />
    </div>
  )
}
/* Offers the habits that follow Today's cards, until they are all there. */
export function Starters() {
  const { p, me } = useTrellis()
  const have = own(p, 'habit', me.id).map((h) => h.link)
  const left = STARTERS.filter((s) => !have.includes(s.link))
  return (
    left.length > 0 && (
      <div className="starters">
        {left.map((s) => (
          <button
            key={s.link}
            className="btn2"
            onClick={() =>
              create<Habit>({
                ...s,
                kind: 'habit',
                owner: me.id,
                goal: 0,
                days: [0, 1, 2, 3, 4, 5, 6],
              })
            }
          >
            <I of={Plus} />
            {s.title}
          </button>
        ))}
      </div>
    )
  )
}
export function Habits(props: { timing: ReturnType<typeof useTimer>; breathe: () => void }) {
  const { p, who, mine, today, go } = useTrellis()
  const list = due(p, who.id, today)
  const did = kept(p, who.id, dayOf(p, who.id, today))
  const done = list.filter((h) => did.includes(h.id)).length
  const gap = 240 / Math.max(1, list.length - 1)
  const { rest } = memberRun(p, who.id, today)
  return (
    <Card area="habits" label="Habits">
      <div className="ch">
        <I of={Sprout} />
        <h2>Habits</h2>
        <span className="note">
          {list.length ? `${done} of ${list.length} in bloom` : 'None for today'}
        </span>
        {list.length > 0 && (
          <svg className="garland" viewBox="0 0 260 22" aria-hidden>
            <path stroke="#66c069" strokeWidth="2" d="M10 11H250" />
            {list.map((h, i) => (
              <g
                key={h.id}
                fill={COLORS[h.color]}
                transform={`translate(${10 + i * gap} 11) scale(.78)`}
              >
                {did.includes(h.id) ? <Petals /> : <circle r="4.5" />}
              </g>
            ))}
          </svg>
        )}
      </div>
      {list.length > 0 ? (
        <div className="tiles">
          {list.map((h) => (
            <Tile key={h.id} h={h} {...props} />
          ))}
        </div>
      ) : (
        mine && (
          <>
            <p className="note" style={{ marginBottom: 12 }}>
              Plant a few to begin. These count by themselves as you use Trellis.
            </p>
            <Starters />
          </>
        )
      )}
      <div className="tfoot">
        <p className="note rest">
          <I of={Snowflake} />
          {rest
            ? `${count(rest, 'rest day')} saved. Miss a day and the days in a row stay safe.`
            : 'Seven days in a row earn a rest day.'}
        </p>
        {mine && (
          <button className="btn2" onClick={() => go('Me')}>
            <I of={Plus} />
            Plant another
          </button>
        )}
      </div>
    </Card>
  )
}

/* ---------- water, sleep and move ---------- */
export function Water({ pour }: { pour: () => void }) {
  const t = useTrellis()
  const { p, who, mine, today } = t
  const got = dayOf(p, who.id, today).water ?? 0
  const aim = settings(p, who.id).aim.water
  const [filling, setFilling] = useState({ from: got, turn: 0 })
  const y = (n: number) => 206 - Math.min(1, n / aim) * 138
  function add() {
    setFilling({ from: got, turn: filling.turn + 1 })
    measure(t, 'water', 1)
    pour()
  }
  return (
    <Card area="water" className="water" label="Water">
      <Head icon={Droplet} title="Water" right={`${got} of ${aim} glasses`} />
      <svg
        key={who.id + filling.turn}
        className={'jug ' + (filling.turn && mine ? 'pour' : '')}
        style={vars({ '--from': y(filling.from) + 'px', '--to': y(got) + 'px' })}
        viewBox="0 0 220 212"
        role="img"
        aria-label={`${got} of ${aim} glasses`}
      >
        <clipPath id="cup">
          <path d="M44 50H164L152 200Q151 207 144 207H64Q57 207 56 200Z" />
        </clipPath>
        <g clipPath="url(#cup)">
          <g className="wt">
            <rect width="220" height="230" />
            <ellipse className="top" cx="104" cy="1" rx="66" ry="6" />
            {got > 0 && (
              <g className="ice">
                <rect x="74" y="-7" width="22" height="21" rx="5" transform="rotate(-9 85 3)" />
                <rect x="104" y="-5" width="21" height="20" rx="5" transform="rotate(12 114 4)" />
              </g>
            )}
          </g>
        </g>
        <path className="gls" d="M44 50H164L152 200Q151 207 144 207H64Q57 207 56 200Z" />
        <path className="mk" d="M145 80h11M143 108h8M141 136h11M139 164h8" />
        <rect
          className="stream"
          x="112"
          y="34"
          width="7"
          height={Math.max(20, y(got) - 34)}
          rx="3"
        />
        <g className="pit">
          <path d="M150 6h46l-5 46h-36Z" />
          <path style={{ fill: 'none' }} d="M195 14q18 2 15 16t-18 12" />
          <path d="M150 6l-12 6 13 9Z" />
        </g>
      </svg>
      {mine && (
        <div className="pourrow">
          <button
            className="btn2"
            aria-label="One glass less"
            disabled={!got}
            onClick={() => measure(t, 'water', -1)}
          >
            <I of={Minus} />
          </button>
          <button className="btn" onClick={add}>
            <I of={Plus} />
            Pour a glass
          </button>
        </div>
      )}
    </Card>
  )
}

const spot = (h: number): [number, number] => {
  const a = Math.PI * (h / 12)
  return [150 - 104 * Math.cos(a), 122 - 104 * Math.sin(a)]
}
const path = (h: number) => {
  const [x, y] = spot(h)
  return `M46 122A104 104 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`
}
/* Drag the moon along its arc: twelve hours from left to right, in quarters. */
function Moon({ hours, change }: { hours: number; change: false | ((hours: number) => void) }) {
  const [held, setHeld] = useState<number | null>(null)
  const h = held ?? hours
  const [x, y] = spot(h)
  const svg = useRef<SVGSVGElement>(null)
  function follow(clientX: number, clientY: number) {
    const box = svg.current!.getBoundingClientRect()
    const dx = ((clientX - box.left) * 300) / box.width - 150
    const dy = 122 - ((clientY - box.top) * 140) / box.height
    const a = dy < 0 ? (dx < 0 ? 0 : Math.PI) : Math.PI - Math.atan2(dy, dx)
    setHeld(Math.round((a / Math.PI) * 48) / 4)
  }
  const words = h ? long(h * 60) : '0 h'
  return (
    <svg className="moonarc" viewBox="0 0 300 140" ref={svg}>
      <path className="a" d={path(12)} />
      <path className="f" d={path(h)} />
      <text x="150" y="104">
        {words}
      </text>
      <text className="u" x="150" y="124">
        {change ? 'Drag the moon' : 'Last night'}
      </text>
      <g
        className={change ? 'grab' : ''}
        transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
        {...(change && {
          role: 'slider',
          tabIndex: 0,
          'aria-label': 'Hours slept',
          'aria-valuemin': 0,
          'aria-valuemax': 12,
          'aria-valuenow': h,
          'aria-valuetext': words,
          onPointerDown: (e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            setHeld(h)
          },
          onPointerMove: (e) => held !== null && follow(e.clientX, e.clientY),
          onPointerUp: () => {
            if (held !== null && held !== hours) change(held)
            setHeld(null)
          },
          onPointerCancel: () => setHeld(null),
          onKeyDown: (e) => {
            const step = { ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25 }[
              e.key
            ]
            if (!step) return
            e.preventDefault()
            change(Math.min(12, Math.max(0, hours + step)))
          },
        })}
      >
        <circle className="hit" r="30" />
        <circle className="h" r="23" />
        <circle className="o" r="15" />
        <circle className="cr" cx="-4" cy="-4" r="3.5" />
        <circle className="cr" cx="5" cy="4" r="2.5" />
      </g>
    </svg>
  )
}
export function Sleep() {
  const t = useTrellis()
  const { p, who, mine, today } = t
  const nights = Array.from({ length: 7 }, (_, i) => plus(today, i - 6)).map((day) => ({
    day,
    hours: dayOf(p, who.id, day).sleep ?? 0,
  }))
  const known = nights.filter((n) => n.hours)
  const usual = known.reduce((sum, n) => sum + n.hours, 0) / known.length
  return (
    <Card area="sleep" className="sleep" label="Sleep">
      <Head
        icon={MoonStar}
        title="Sleep"
        right={known.length ? `About ${usual.toFixed(1)} h a night` : 'Last night'}
      />
      <Moon hours={nights[6].hours} change={mine && ((h) => measure(t, 'sleep', h))} />
      <div className="bars">
        {nights.map(({ day, hours }) => (
          <span key={day}>
            <i style={vars({ '--n': hours })} />
            {format(day, { weekday: 'short' })}
          </span>
        ))}
      </div>
    </Card>
  )
}
const Steps = ({ of }: { of: [string, ReactNode, string, () => void][] }) => (
  <div className="step">
    {of.map(([label, face, className, act]) => (
      <button key={label} className={className} aria-label={label} onClick={act}>
        {face}
      </button>
    ))}
  </div>
)
export function Move() {
  const t = useTrellis()
  const { p, who, mine, today } = t
  const got = dayOf(p, who.id, today).move ?? 0
  const aim = settings(p, who.id).aim.move
  const around = 2 * Math.PI * 40
  return (
    <Card area="move" className="move" label="Move">
      <Head icon={Footprints} title="Move" />
      <div className="mid2">
        <svg className="rg" viewBox="0 0 92 92" role="img" aria-label={`${got} of ${aim} minutes`}>
          <circle cx="46" cy="46" r="40" />
          <circle
            className="r"
            cx="46"
            cy="46"
            r="40"
            strokeDasharray={around}
            strokeDashoffset={around * (1 - Math.min(1, got / aim))}
          />
          <text x="46" y="49">
            {got}
          </text>
          <text className="u" x="46" y="64">
            of {aim} min
          </text>
        </svg>
        {mine && (
          <Steps
            of={[
              ['Five minutes less', <I of={Minus} />, '', () => measure(t, 'move', -5)],
              ['Add 5 minutes', '+5', 'w', () => measure(t, 'move', 5)],
              ['Add 10 minutes', '+10', 'p w', () => measure(t, 'move', 10)],
            ]}
          />
        )}
      </div>
    </Card>
  )
}

/* ---------- mood, breathing, reading, streaks and one line ---------- */
export const POWER = ['Empty', 'Low', 'Steady', 'High', 'Full']
export function Mood() {
  const { p, who, mine, today } = useTrellis()
  const { mood, energy } = dayOf(p, who.id, today)
  return (
    <Card area="mood" label="Check-in">
      <Head icon={Activity} title={mine ? 'How do you feel?' : `How ${who.name} feels`} />
      <Faces value={mood} choose={mine && ((n) => log(today, { mood: n }))} />
      <label className="energy">
        Energy
        {mine ? (
          <input
            type="range"
            min="0"
            max="4"
            value={energy ?? 2}
            onChange={(e) => log(today, { energy: Number(e.target.value) })}
          />
        ) : (
          <span className="bar" style={{ flex: 1 }}>
            <i style={vars({ '--p': (energy ?? 0) * 25 + '%' })} />
          </span>
        )}
        <b>{energy === undefined ? 'Not set' : POWER[energy]}</b>
      </label>
    </Card>
  )
}

export interface Breath {
  at: number
  minutes: number
}
/* Four seconds in, six seconds out. */
export function Breathe({
  breath,
  set,
}: {
  breath: Breath | null
  set: (b: Breath | null) => void
}) {
  const { p, who, mine, today } = useTrellis()
  const [minutes, setMinutes] = useState(1)
  const [, tick] = useState(0)
  const on = mine && breath
  useEffect(() => {
    if (!on) return
    const beat = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(beat)
  }, [!!on])
  const got = dayOf(p, who.id, today).breathe ?? 0
  const past = on ? (Date.now() - on.at) / 1000 : 0
  const left = on ? Math.max(0, Math.ceil(on.minutes * 60 - past)) : 0
  // The animation joins in at the right moment, also after coming back to this page.
  const [ago, setAgo] = useState(0)
  useEffect(() => setAgo(past), [on && on.at])
  return (
    <Card area="breathe" className="breathe" label="Breathe">
      <Head icon={Wind} title="Breathe" right={got ? `${got} min today` : 'A minute is enough'} />
      <div className={'petals5 ' + (on ? 'run' : '')} style={vars({ '--ago': -ago + 's' })}>
        <div className="pt">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <i key={n} style={vars({ '--n': n })} />
          ))}
        </div>
        <span>
          {on ? (
            <>
              {past % 10 < 4 ? 'Breathe in' : 'Breathe out'}
              <small>
                {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} left
              </small>
            </>
          ) : mine ? (
            <>
              Four in,
              <br />
              six out
            </>
          ) : got ? (
            'Done'
          ) : (
            'Not yet'
          )}
        </span>
      </div>
      {on && (
        <button className="btn2" style={{ height: 42 }} onClick={() => set(null)}>
          Stop
        </button>
      )}
      {mine && !on && (
        <>
          <button className="btn" onClick={() => set({ at: Date.now(), minutes })}>
            Begin
          </button>
          <div className="mins" style={{ marginTop: 12 }} role="group" aria-label="Minutes">
            {[1, 3, 5, 10].map((m) => (
              <button
                key={m}
                className={m === minutes ? 'on' : ''}
                aria-pressed={m === minutes}
                onClick={() => setMinutes(m)}
              >
                {m} min
              </button>
            ))}
          </div>
        </>
      )}
    </Card>
  )
}

export function Reading() {
  const { p, who, mine, today, go } = useTrellis()
  const book = reading(p, who.id)[0]
  const got = dayOf(p, who.id, today).pages ?? 0
  const aim = settings(p, who.id).aim.pages
  return (
    <Card area="reading" label="Reading">
      <Head icon={BookOpen} title="Reading" />
      {book ? (
        <>
          <p className="name">{book.title}</p>
          <small>
            Page {book.page} of {book.of}
          </small>
        </>
      ) : (
        <p className="note">Nothing open right now.</p>
      )}
      {!book && mine && (
        <button
          className="btn2"
          style={{ alignSelf: 'start', marginTop: 12 }}
          onClick={() => go('Year')}
        >
          Pick a book
        </button>
      )}
      <span className="num" style={{ margin: '8px 0 10px' }}>
        {got}
        <small>of {aim}</small>
      </span>
      <div className="bar" style={{ marginBottom: 14 }}>
        <i style={vars({ '--p': Math.min(100, (100 * got) / aim) + '%' })} />
      </div>
      {mine && (
        <Steps
          of={[
            ['One page less', <I of={Minus} />, '', () => turn(p, today, -1)],
            ['One page more', <I of={Plus} />, 'p', () => turn(p, today, 1)],
            ['Five pages more', '+5', 'w', () => turn(p, today, 5)],
          ]}
        />
      )}
    </Card>
  )
}

const marks = [7, 14, 30, 60, 100, 180, 365]
export function Streaks() {
  const { p, who, mine, today, go } = useTrellis()
  const list = own(p, 'streak', who.id)
  return (
    <Card area="streaks" label="Streaks">
      <Head icon={Flame} title="Streaks" />
      {!list.length && <p className="note">Days since you gave something up.</p>}
      {!list.length && mine && (
        <button
          className="btn2"
          style={{ alignSelf: 'start', marginTop: 12 }}
          onClick={() => go('Me')}
        >
          Start one
        </button>
      )}
      {list.map((s) => {
        const days = between(s.since, today)
        const next = marks.find((m) => m > days) ?? Math.ceil((days + 1) / 365) * 365
        return (
          <div key={s.id} className="streak">
            <span className="num">{days}</span>
            <div className="grow">
              <span className="name">{s.title}</span>
              <div className="bar">
                <i style={vars({ '--p': (100 * days) / next + '%' })} />
              </div>
              <small>
                {count(next - days, 'more day')} to {next}
              </small>
            </div>
          </div>
        )
      })}
    </Card>
  )
}

export function OneLine() {
  const { p, who, mine, today } = useTrellis()
  const line = dayOf(p, who.id, today).line ?? ''
  const past = p.days
    .filter((d) => d.member === who.id && d.day < today && d.data.line)
    .sort((a, b) => b.day.localeCompare(a.day))
    .slice(0, 2)
  return (
    <Card area="line" label="One line a day">
      <Head icon={PencilLine} title="One line a day" />
      {mine ? (
        <input
          className="field"
          aria-label="One line about today"
          placeholder="What is worth remembering about today?"
          value={line}
          onChange={(e) => log(today, { line: e.target.value })}
        />
      ) : (
        <p className="old">
          <b>Today</b>
          {line || 'Nothing yet.'}
        </p>
      )}
      {past.map((d) => (
        <p key={d.day} className="old">
          <b>{format(d.day, { weekday: 'short', day: 'numeric' })}</b>
          {d.data.line}
        </p>
      ))}
    </Card>
  )
}

export function YearCard() {
  const { p, who, mine, today, year, go } = useTrellis()
  const { word, why } = settings(p, who.id).words[year] ?? { word: '', why: '' }
  return (
    <Card area="year" label={String(year)}>
      <div className="ch">
        <I of={Compass} />
        <h2>{year}</h2>
        <button className="btn2" onClick={() => go('Year')}>
          Open {year}
          <I of={ArrowRight} />
        </button>
      </div>
      <div className="year">
        <div>
          <small>{mine ? 'My' : who.name + '’s'} word for the year</small>
          <p className="wordy">{word || (mine ? 'Pick a word' : 'No word yet')}</p>
          <p>{why}</p>
        </div>
        <ul className="rows">
          {own(p, 'goal', who.id)
            .slice(0, 3)
            .map((g) => {
              const next = g.steps.find((s) => !s.done)
              return (
                <li key={g.id} style={{ minHeight: 58 }}>
                  <span className="grow">
                    <span className="name">{g.title}</span>
                    <small>
                      {g.count
                        ? g.why || g.area
                        : next
                          ? 'Next: ' + next.title
                          : g.steps.length
                            ? 'In full bloom'
                            : 'No steps yet'}
                    </small>
                  </span>
                  <span className="days" style={{ width: 'auto' }}>
                    {g.count
                      ? `${counted(p, g, today)} of ${g.count.of}`
                      : `${g.steps.filter((s) => s.done).length} of ${g.steps.length}`}
                  </span>
                </li>
              )
            })}
        </ul>
      </div>
    </Card>
  )
}

/* ---------- which cards show ---------- */
export const CARDS = {
  clear: 'Clear your head',
  top: 'Top 3',
  sky: 'Your day in the sky',
  habits: 'Habits',
  water: 'Water',
  plan: 'Today’s plan',
  sleep: 'Sleep',
  move: 'Move',
  mood: 'Check-in',
  reading: 'Reading',
  list: 'The list',
  streaks: 'Streaks',
  line: 'One line a day',
  breathe: 'Breathe',
  year: 'Goals for the year',
}
/* The layout closes up around whatever is hidden: twelve columns on a computer, two on a tablet
   and one or two on a phone. */
export function areas(hide: string[]) {
  const has = (x: string) => !hide.includes(x)
  const row = (ids: string[], sizes: number[], total = 12) => {
    const left = ids.map((x, i) => ({ x, n: sizes[i] })).filter(({ x }) => has(x))
    const missing = total - left.reduce((sum, { n }) => sum + n, 0)
    // What is left shares the space. The first one takes any remainder.
    left.forEach((c, i) => {
      c.n += Math.floor(missing / left.length) + (i ? 0 : missing % left.length)
    })
    return left.map(({ x, n }) => Array(n).fill(x).join(' ')).join(' ')
  }
  const full = has('plan')
  const pairs = [
    ['sleep', 'move'],
    ['mood', 'reading'],
  ]
  // One short card next to the plan would leave a gap, so the water joins it there.
  const beside = pairs.flat().filter(has)
  const short = full && has('habits') && has('water') && beside.length === 1
  const left = short ? 7 : 5
  const side = short
    ? [row(['water'], [5], 5), row(beside, [5], 5)]
    : pairs.map((x) => (full ? row(x, [4, 3], 7) : row(x, [7, 5]))).filter(Boolean)
  const plan = Array(left).fill('plan').join(' ')
  const middle =
    full && side.length ? side.map((s) => plan + ' ' + s) : [row(['plan'], [12]), ...side]
  const quote = (rows: string[]) =>
    rows
      .filter(Boolean)
      .map((s) => `"${s}"`)
      .join(' ')
  const two = (rows: string) =>
    quote(rows.split(',').map((r) => row(r.split(' '), r.includes(' ') ? [6, 6] : [12])))
  return vars({
    '--areas': quote([
      row(['clear', 'top'], [7, 5]),
      row(['sky'], [12]),
      short ? row(['habits'], [12]) : row(['habits', 'water'], [8, 4]),
      ...middle,
      row(['list', 'streaks', 'line'], [4, 4, 4]),
      row(['breathe', 'year'], [4, 8]),
    ]),
    '--areas-m': two(
      'clear,top,sky,habits,water plan,sleep move,mood reading,list streaks,line breathe,year',
    ),
    '--areas-s': two(
      'clear,top,plan,sky,habits,water,sleep,move reading,mood,breathe,list,streaks,line,year',
    ),
  })
}
