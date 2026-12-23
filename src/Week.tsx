import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent as Press,
  type ReactNode,
} from 'react'
import { ArrowRight } from 'lucide-react'
import { sites, type Plan, type Todo } from './data'
import { clock, dayName, format, iso, long, mondayOf, monthEnd, plus, toDate, week } from './dates'
import { freeEvenings, freeHours, isOpen, level, listOf, on, type Entry } from './planner'
import { read } from './reader'
import {
  Add,
  canChange,
  I,
  Logo,
  Pick,
  useNarrow,
  useTrellis,
  vars,
  Whose,
  type Trellis,
} from './shared'
import { create, drop, save, undoable } from './store'
import { addPlan, addTodo, when } from './Today'

const HOUR = 48
const views = ['Month', 'Week', 'Day'] as const
export interface Calendar {
  view: (typeof views)[number]
  day: string
  first: number // a phone shows three days, from this one
}
/* Which three days a phone shows, so that a day is among them. */
export const around = (day: string) =>
  Math.min(4, Math.max(0, week(mondayOf(day)).indexOf(day) - 1))

export interface Slot {
  date: string
  t: number | null
  dur: number
}
/* One day of a repeating plan becomes its own plan, so the others stay put. */
export function change(plan: Plan, day: string, part: Partial<Plan>) {
  if (plan.rep.length) {
    save({ ...plan, skip: [...plan.skip, day] })
    const { id, ...rest } = plan
    return create<Plan>({ ...rest, ...part, rep: [], skip: [], done: [] })
  }
  const moved = part.date && part.date !== plan.date
  const next = { ...plan, ...part, done: moved ? [] : plan.done }
  save(next)
  return next
}

export function WeekHero({ cal, set }: { cal: Calendar; set: (cal: Calendar) => void }) {
  const { p, view, today, now, other } = useTrellis()
  const monday = mondayOf(cal.day)
  const ends = plus(monday, 6)
  const month = (day: string) => format(day, { month: 'short' }, 'en-US')
  const title =
    cal.view === 'Day'
      ? format(cal.day, { weekday: 'short', month: 'short', day: 'numeric' }, 'en-US')
      : cal.view === 'Month'
        ? format(cal.day, { month: 'long', year: 'numeric' }, 'en-US')
        : `${month(monday)} ${toDate(monday).getDate()} – ${
            month(monday) === month(ends) ? '' : month(ends) + ' '
          }${toDate(ends).getDate()}`
  function shift(n: number) {
    const d = toDate(cal.day)
    const day = !n
      ? today
      : cal.view === 'Month'
        ? iso(new Date(d.getFullYear(), d.getMonth() + n, 1))
        : plus(cal.day, cal.view === 'Day' ? n : n * 7)
    set({ ...cal, day, first: n && cal.view === 'Week' ? 0 : around(day) })
  }
  const free = freeEvenings(p, monday, today).map((d) => format(d, { weekday: 'long' }))
  const list = free.length > 1 ? free.slice(0, -1).join(', ') + ' and ' + free.at(-1) : free[0]
  const current = monday === mondayOf(today)
  return (
    <div className="hero">
      <div className="range">
        <h1>{title}</h1>
        <div>
          <button className="ar l" aria-label="Earlier" onClick={() => shift(-1)}>
            <I of={ArrowRight} />
          </button>
          <button className="now" onClick={() => shift(0)}>
            {cal.view === 'Week' ? 'This week' : 'Today'}
          </button>
          <button className="ar" aria-label="Later" onClick={() => shift(1)}>
            <I of={ArrowRight} />
          </button>
        </div>
      </div>
      <p className="next">
        {ends < today
          ? 'This week has been.'
          : free.length === 7
            ? `You and ${other.name} are both free every evening.`
            : free.length
              ? `You’re both free on ${list} evening.`
              : 'Every evening has a plan.'}
        {cal.view === 'Week' && current && ` ${freeHours(p, view, today, now)} free hours left.`}
      </p>
      <div className="herorow">
        <Whose both />
        <Pick
          className="vw"
          label="View"
          value={cal.view}
          options={views}
          choose={(v) => set({ ...cal, view: v, first: around(cal.day) })}
        />
      </div>
    </div>
  )
}
/* Plans that overlap share the width of the day. */
type Timed = Entry & { t: number }
function lanes(list: Timed[]) {
  const out: { e: Timed; lane: number; of: number }[] = []
  let group: { e: Timed; lane: number }[] = []
  let end = -1
  const flush = () => {
    const of = Math.max(0, ...group.map((g) => g.lane + 1))
    out.push(...group.map((g) => ({ ...g, of })))
    group = []
  }
  for (const e of list) {
    if (e.t >= end) flush()
    let lane = 0
    while (group.some((g) => g.lane === lane && g.e.t + g.e.dur > e.t)) lane++
    group.push({ e, lane })
    end = Math.max(end, e.t + e.dur)
  }
  flush()
  return out
}
const colorOf = ({ p }: Trellis, e: Pick<Entry, 'owner' | 'from'>) =>
  e.from ? 'app-c' : (p.members.find((m) => m.id === e.owner)?.color ?? 'both') + '-c'

/* ---------- dragging ---------- */
type Held = { who: string | null; title: string; dur: number; grab: number } & (
  | { kind: 'move' | 'size'; e: Entry }
  | { kind: 'todo'; todo: Todo }
  | { kind: 'draw'; date: string; min: number }
)
/* Moves, stretches and draws plans in steps of 15 minutes. A mouse drags at once. A finger holds
   for a moment first, so that swiping still scrolls the page. */
function useDrag(
  cal: Calendar,
  set: (cal: Calendar) => void,
  start: number,
  dropped: (held: Held, to: Slot) => void,
) {
  const [live, setLive] = useState<{ held: Held; to: Slot | null } | null>(null)
  const root = useRef<HTMLElement>(null)
  const settled = useRef(0) // the click that follows a drop is not a tap
  const latest = useRef({ cal, set, start, dropped })
  latest.current = { cal, set, start, dropped }
  const letGo = useRef<() => void>(undefined)
  useEffect(() => () => letGo.current?.(), [])

  function place(held: Held, x: number, y: number): Slot | null {
    const { cal, set, start } = latest.current
    const { dur, grab, kind } = held
    const under = <T extends Element>(selector: string) =>
      document
        .elementsFromPoint(x, y)
        .map((n) => n.closest<HTMLElement>(selector))
        .find((n) => n && root.current!.contains(n)) as T | undefined
    if (cal.view === 'Month') {
      const cell = under<HTMLElement>('.mcell')
      const time = kind === 'move' ? held.e.t : null
      return cell ? { date: cell.dataset.day!, t: time, dur } : null
    }
    if (kind === 'move' || kind === 'todo') {
      const chip = under<HTMLElement>('.strip button')
      if (chip) {
        // Resting on a day above the calendar opens that day.
        const day = chip.dataset.day!
        const first = around(day)
        if (cal.view === 'Day' ? day !== cal.day : first !== cal.first)
          set({ ...cal, first, day: cal.view === 'Day' ? day : cal.day })
        return null
      }
    }
    const find = (s: string) => root.current!.querySelector(s)!.getBoundingClientRect()
    const [any, grid] = [find('.wa'), find('.wg')]
    const own = kind === 'size' ? held.e.date : kind === 'draw' ? held.date : ''
    const column = [...root.current!.querySelectorAll<HTMLElement>('.col')].find((c) => {
      const box = c.getBoundingClientRect()
      return own ? c.dataset.day === own : x >= box.left && x < box.right
    })
    if (!column || y < any.top || y > grid.bottom + 30) return null
    const date = column.dataset.day!
    const min = ((y - grid.top) / HOUR) * 60 + start * 60
    const snap = (n: number) => Math.round(n / 15) * 15
    if (kind === 'draw') {
      const from = Math.max(0, Math.floor(Math.min(held.min, min) / 15) * 15)
      const until = Math.min(1440, Math.ceil(Math.max(held.min, min) / 15) * 15)
      return { date, t: from, dur: Math.max(15, until - from) }
    }
    if (kind === 'size') {
      const from = held.e.t!
      return { date, t: from, dur: Math.max(15, Math.min(1440 - from, snap(min - from + grab))) }
    }
    if (y < any.bottom) return { date, t: null, dur }
    return { date, t: Math.max(start * 60, Math.min(1440 - dur, snap(min - grab))), dur }
  }

  function press(ev: Press, held: Held) {
    if (ev.button || letGo.current) return
    ev.stopPropagation()
    const touch = ev.pointerType !== 'mouse'
    // A finger's events keep going to the element it landed on, even after that has left the page.
    const target = ev.target as Element
    const from = { x: ev.clientX, y: ev.clientY }
    let [x, y] = [from.x, from.y]
    let on = false
    let to: Slot | null = null
    let frame = 0
    const follow = () => {
      to = place(held, x, y)
      setLive({ held, to })
    }
    /* Near an edge the page scrolls along. */
    const drift = () => {
      const phone = innerWidth <= 690
      const by = y < (phone ? 104 : 70) ? -9 : y > innerHeight - (phone ? 120 : 60) ? 9 : 0
      const strip = document.elementFromPoint(x, y)?.closest('.strip')
      if (by && !strip) {
        scrollBy(0, by)
        follow()
      }
      frame = requestAnimationFrame(drift)
    }
    const begin = () => {
      on = true
      document.body.classList.add('dragging')
      follow()
      frame = requestAnimationFrame(drift)
    }
    const timer = touch ? setTimeout(begin, 280) : undefined
    const end = (ok: boolean) => {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      off.abort()
      letGo.current = undefined
      if (!on) return
      document.body.classList.remove('dragging')
      settled.current = Date.now()
      setLive(null)
      if (ok && to) latest.current.dropped(held, to)
    }
    const moved = (cx: number, cy: number, e: Event) => {
      ;[x, y] = [cx, cy]
      const far = Math.hypot(x - from.x, y - from.y)
      if (on) {
        if (e.cancelable) e.preventDefault()
        follow()
      } else if (touch && far > 9) end(false)
      else if (!touch && far > 5) begin()
    }
    const off = new AbortController()
    const { signal } = off
    letGo.current = () => end(false)
    if (touch) {
      const at = (e: Event) => (e as TouchEvent).changedTouches[0]
      const move = (e: Event) => moved(at(e).clientX, at(e).clientY, e)
      target.addEventListener('touchmove', move, { signal, passive: false })
      target.addEventListener(
        'touchend',
        (e) => {
          if (on && e.cancelable) e.preventDefault() // no click after a drop
          end(true)
        },
        { signal },
      )
      target.addEventListener('touchcancel', () => end(false), { signal })
      document.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    } else {
      document.addEventListener('pointermove', (e) => moved(e.clientX, e.clientY, e), { signal })
      document.addEventListener('pointerup', () => end(true), { signal })
      document.addEventListener('pointercancel', () => end(false), { signal })
    }
    document.addEventListener('keydown', (e) => e.key === 'Escape' && end(false), { signal })
  }
  const tapped = () => Date.now() - settled.current > 80
  /* Where in the day, in minutes, a pointer is. */
  const minute = (ev: MouseEvent, column: Element) =>
    ((ev.clientY - column.getBoundingClientRect().top) / HOUR) * 60 + start * 60
  return { root, live, press, tapped, minute }
}

export function Week({
  cal,
  set,
  review,
}: {
  cal: Calendar
  set: (cal: Calendar) => void
  review: () => void
}) {
  const t = useTrellis()
  const { p, me, other, view, setView, today, now, fresh, setFresh, edit, tell, show } = t
  const narrow = useNarrow()
  const days7 = week(mondayOf(cal.day))
  const days =
    cal.view === 'Day' ? [cal.day] : narrow ? days7.slice(cal.first, cal.first + 3) : days7
  const early = days7
    .flatMap((d) => on(p, d, 'both'))
    .flatMap((e) => (e.t === null ? [] : Math.floor(e.t / 60)))
  const start = Math.min(6, ...early)
  const hours = Array.from({ length: 24 - start }, (_, i) => start + i)
  const whose = view === 'both' ? null : me.id // a new plan here belongs to
  const raw = (e: Entry) => p.items.find((i): i is Plan => i.id === e.id && i.kind === 'plan')!

  const { root, live, press, tapped, minute } = useDrag(cal, set, start, (held, to) => {
    if (held.kind === 'draw') return edit({ ...to, owner: held.who })
    const at =
      dayName(to.date).replace('Today', 'today') + (to.t === null ? '' : ', ' + clock(to.t))
    if (held.kind === 'todo') {
      const undo = undoable(() => {
        drop(held.todo.id)
        setFresh(addPlan({ title: held.title, rep: [], ...to }, me.id).id)
      })
      return tell(`${held.title}: ${at}.`, undo)
    }
    const { e } = held
    if (to.date === e.date && to.t === e.t && to.dur === e.dur) return
    const undo = undoable(() => setFresh(change(raw(e), e.date, to).id))
    tell(
      held.kind === 'size'
        ? `${e.title} is now ${long(to.dur)}.`
        : `${e.title} moved to ${at}.${e.rep.length ? ' Just this one.' : ''}`,
      undo,
    )
  })

  function open(e: Entry) {
    if (!tapped()) return
    if (canChange(e, me)) edit(e)
    else if (e.from) window.open(sites[e.from], '_blank', 'noopener')
    else tell(`${e.title} is ${other.name}’s, so only ${other.name} can change it.`)
  }
  /* What every plan has in common, wherever it is drawn. */
  const block = (e: Entry, className = '') => ({
    className: [
      'evb',
      colorOf(t, e),
      e.done && 'gone',
      !canChange(e, me) && 'lock',
      e.id === fresh && 'fresh',
      live?.held.kind === 'move' &&
        live.held.e.id === e.id &&
        live.held.e.date === e.date &&
        'lift',
      className,
    ]
      .filter(Boolean)
      .join(' '),
    role: 'button',
    tabIndex: 0,
    'aria-label': `${e.title}, ${dayName(e.date)}${e.t === null ? '' : ', ' + clock(e.t)}`,
    onClick: (ev: MouseEvent) => {
      ev.stopPropagation()
      open(e)
    },
    onKeyDown: (ev: React.KeyboardEvent) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return
      ev.preventDefault()
      open(e)
    },
    onPointerDown: (ev: Press) => {
      ev.stopPropagation()
      if (!canChange(e, me)) return
      const size = (ev.target as Element).closest('.rz')
      const column = (ev.target as Element).closest('.col')
      const min = column ? minute(ev, column) : 0
      const grab = e.t === null || !column ? 15 : size ? e.t + e.dur - min : min - e.t
      const { owner: who, title } = e
      press(ev, { kind: size ? 'size' : 'move', e, who, title, dur: e.dur || 30, grab })
    },
  })
  const ghost = (day: string, any: boolean) => {
    if (!live?.to || live.to.date !== day || (live.to.t === null) !== any) return
    const { held, to } = live
    return (
      <div
        className={`evb ghost ${colorOf(t, { owner: held.who })}`}
        style={
          to.t === null
            ? undefined
            : {
                top: (to.t / 60 - start) * HOUR,
                height: Math.max(36, (to.dur / 60) * HOUR - 2),
                left: 2,
                width: 'calc(100% - 4px)',
              }
        }
      >
        <b>{held.title}</b>
        <span>{to.t === null ? 'Any time' : `${clock(to.t)} to ${clock(to.t + to.dur)}`}</span>
      </div>
    )
  }
  const mark = (d: string) => (d === today ? 't' : '')
  /* How full the day was. */
  const dots = (d: string) => {
    const n = level(p, view === 'both' ? me.id : view, d, today)
    return (
      n > 0 && (
        <span className="hd" title="How much got done">
          {Array.from({ length: n }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      )
    )
  }
  const owners = (d: string) => {
    const list = on(p, d, view).filter((e) => !e.from)
    return ['sprig-c', 'luna-c', 'both-c'].filter((c) => list.some((e) => colorOf(t, e) === c))
  }
  const small = (e: Entry) => (
    <div key={e.id} {...block(e)}>
      {e.from && <Logo of={e.from} />}
      <b>{e.title}</b>
    </div>
  )

  const loose = listOf(p, me.id, today).filter(isOpen)
  const key = (words: ReactNode) => (
    <div className="key">
      {p.members.map((m) => (
        <span key={m.id} className={m.color + '-c'}>
          <i />
          {m.name}
        </span>
      ))}
      <span className="both-c">
        <i />
        Both of you
      </span>
      <span>{words}</span>
    </div>
  )
  function month() {
    const head = cal.day.slice(0, 8) + '01'
    const from = mondayOf(head)
    const cells = plus(from, 34) < monthEnd(cal.day) ? 42 : 35
    return (
      <>
        <div className="mhead">
          {days7.map((d) => (
            <span key={d}>{format(d, { weekday: 'short' })}</span>
          ))}
        </div>
        <div className="mgrid">
          {Array.from({ length: cells }, (_, i) => plus(from, i)).map((d) => {
            const list = on(p, d, view)
            // With too many to fit, the special ones show first.
            const weight = (e: Entry) => Number(!!e.from) + 2 * Number(e.rep.length > 0)
            const seen =
              list.length < 4 ? list : [...list].sort((a, b) => weight(a) - weight(b)).slice(0, 3)
            return (
              <div
                key={d}
                data-day={d}
                className={`cell mcell ${mark(d)} ${d.slice(0, 7) === cal.day.slice(0, 7) ? '' : 'out'} ${live?.to?.date === d ? 'over' : ''}`}
                onClick={() => tapped() && set({ view: 'Day', day: d, first: around(d) })}
              >
                <button className="dn" aria-label={'Open ' + dayName(d)}>
                  {toDate(d).getDate()}
                  {dots(d)}
                </button>
                {seen.map(small)}
                {list.length > seen.length && (
                  <span className="more">{list.length - seen.length} more</span>
                )}
                <span className="dots">
                  {owners(d).map((c) => (
                    <u key={c} className={c} />
                  ))}
                </span>
              </div>
            )
          })}
        </div>
        {key('Drag a plan to another day, or open a day to see its hours.')}
      </>
    )
  }
  const hoursView = () => (
    <>
      <div className="strip">
        {days7.map((d, i) => (
          <button
            key={d}
            data-day={d}
            className={`${(cal.view === 'Day' ? d === cal.day : i >= cal.first && i < cal.first + 3) ? 'in' : ''} ${mark(d)}`}
            aria-label={format(d, { weekday: 'long', day: 'numeric', month: 'long' })}
            onClick={() => set({ ...cal, day: d, first: around(d) })}
          >
            {format(d, { weekday: 'short' })}
            <b>{toDate(d).getDate()}</b>
            <i>
              {owners(d).map((c) => (
                <u key={c} className={c} />
              ))}
            </i>
          </button>
        ))}
      </div>
      <div className="wk" style={vars({ '--n': days.length, '--hour': HOUR + 'px' })}>
        <div className="wh">
          <span />
          {days.map((d) => (
            <p key={d} className={mark(d)}>
              {format(d, { weekday: 'short' })}
              <b>{toDate(d).getDate()}</b>
              {dots(d)}
            </p>
          ))}
        </div>
        <div className="wa">
          <small>Any time</small>
          {days.map((d) => (
            <div key={d} data-day={d} className={'cell ' + mark(d)}>
              {on(p, d, view)
                .filter((e) => e.t === null)
                .map(small)}
              {ghost(d, true)}
            </div>
          ))}
        </div>
        <div className="wg" style={{ height: hours.length * HOUR }}>
          <div className="gut">
            {hours.slice(1).map((h, i) => (
              <span key={h} style={{ top: (i + 1) * HOUR }}>
                {clock(h * 60)}
              </span>
            ))}
          </div>
          {days.map((d) => (
            <div
              key={d}
              data-day={d}
              className={'col ' + mark(d)}
              onPointerDown={(ev) => {
                if (view === other.id) return
                const min = minute(ev, ev.currentTarget)
                const title = 'New plan'
                press(ev, { kind: 'draw', date: d, min, who: whose, title, dur: 60, grab: 0 })
              }}
              onClick={(ev) => {
                if (!tapped()) return
                if (view === other.id)
                  return tell(
                    `This is ${other.name}’s week. Switch to Both to plan something together.`,
                  )
                const min = Math.floor(minute(ev, ev.currentTarget) / 30) * 30
                edit({ date: d, t: min, owner: whose })
              }}
            >
              {lanes(on(p, d, view).filter((e): e is Timed => e.t !== null)).map(
                ({ e, lane, of }) => {
                  const h = Math.max(20, (e.dur / 60) * HOUR - 2)
                  const size = h < 30 ? 'short tiny' : h < 37 ? 'short' : h < 58 ? 'one' : ''
                  return (
                    <div
                      key={e.id}
                      {...block(e, size)}
                      style={{
                        top: (e.t / 60 - start) * HOUR,
                        height: h,
                        left: `calc(${(100 * lane) / of}% + 2px)`,
                        width: `calc(${100 / of}% - 4px)`,
                      }}
                    >
                      <b>{e.title}</b>
                      {!(h < 37 && of > 1) && <span>{clock(e.t)}</span>}
                      {canChange(e, me) && <i className="rz" />}
                    </div>
                  )
                },
              )}
              {ghost(d, false)}
              {d === today && now >= start * 60 && (
                <i className="nowl" style={{ top: (now / 60 - start) * HOUR }} />
              )}
            </div>
          ))}
        </div>
      </div>
      {key(
        narrow
          ? 'Hold a plan, then drag it. Drag onto a day above to go further.'
          : 'Drag to move, pull the bottom edge to make it longer, or drag on an empty space to add.',
      )}
    </>
  )
  return (
    <section
      ref={root}
      className={'card cal ' + (cal.view === 'Day' ? 'one' : '')}
      aria-label={cal.view}
      onDragStart={(e) => e.preventDefault()}
    >
      <Add
        className="quick"
        label="Add to the week"
        placeholder="Type it like you’d say it: dentist tue 4pm"
        add={(text) => {
          const line = read(text, today, other.name)
          if (line.to === 'Tandem' || line.to === 'Lantern' || line.to === 'Log it')
            return t.sort(text, [line])
          if (line.to === 'The list') {
            addTodo(me.id, line.title)
            return tell('No day in that, so it waits above. Drag it in.')
          }
          const owner = line.to === 'Both planners' ? null : whose
          let plan: Plan
          const undo = undoable(() => (plan = addPlan(line, owner)))
          if (view === other.id && owner) setView(me.id)
          setFresh(plan!.id)
          show(line.date)
          tell(`${line.title}: ${when(line)}.`, undo)
        }}
      >
        <button className="btn">Add</button>
        <button type="button" className="btn2" onClick={review}>
          Sunday review
        </button>
      </Add>
      <div className="tray">
        <span>
          {!loose.length
            ? 'Nothing waiting on your list'
            : cal.view === 'Week'
              ? 'Drag into the week'
              : 'Drag onto a day'}
        </span>
        {loose.map((todo) => (
          <button
            key={todo.id}
            className="loose"
            onPointerDown={(ev) => {
              const { title } = todo
              press(ev, { kind: 'todo', todo, title, who: me.id, dur: 60, grab: 15 })
            }}
            onClick={() => {
              const monday = days7[0]
              if (tapped()) edit({ title: todo.title, todo, date: monday > today ? monday : today })
            }}
          >
            {todo.title}
          </button>
        ))}
      </div>
      {cal.view === 'Month' ? month() : hoursView()}
    </section>
  )
}
