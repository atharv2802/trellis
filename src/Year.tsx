import { useEffect, useState, type MouseEvent } from 'react'
import {
  BookOpen,
  CalendarDays,
  Check,
  Compass,
  Minus,
  Pin as PinIcon,
  Plus,
  Repeat,
  Sprout,
  Target,
  X,
} from 'lucide-react'
import { ART } from './art'
import type { Book, Goal, Pin, Settings } from './data'
import { between, count, dayName, format, iso, MONTHS, monthEnd, toDate } from './dates'
import { shrink } from './photos'
import { counted, finishedIn, level, on, own, reading, seen, settings, shelf } from './planner'
import { Critter } from './Scene'
import {
  Add,
  canChange,
  Card,
  Head,
  I,
  Petals,
  Pick,
  Tick,
  useTrellis,
  vars,
  Whose,
} from './shared'
import { create, drop, photo, save, setPhoto, undoable, type Planner } from './store'
import { turn } from './Today'

export const AREAS = ['Body', 'Mind', 'Work', 'Money', 'Love', 'Family', 'Fun', 'Growth']
export const setMe = (p: Planner, part: Partial<Settings>) =>
  save({ ...settings(p, p.me), ...part })
const capital = (s: string) => s[0].toUpperCase() + s.slice(1)

export function YearHero() {
  const { p, who, mine, today, year } = useTrellis()
  const s = settings(p, who.id)
  const { word, why } = s.words[year] ?? { word: '', why: '' }
  const left = between(today, `${year}-01-01`)
  const set = (part: object) => setMe(p, { words: { ...s.words, [year]: { word, why, ...part } } })
  return (
    <div className="hero">
      <p className="kick">
        {mine ? 'My' : who.name + '’s'} word for {year}
        {left > 0 && ` · ${count(left, 'day')} to go`}
      </p>
      {mine ? (
        <>
          <input
            className="bigword"
            aria-label={`My word for ${year}`}
            maxLength={14}
            value={word}
            placeholder="One word"
            onChange={(e) => set({ word: e.target.value })}
          />
          <input
            className="whyin"
            aria-label="What it means"
            maxLength={60}
            value={why}
            placeholder="What it means to you"
            onChange={(e) => set({ why: e.target.value })}
          />
        </>
      ) : (
        <>
          <h1 className="bigword">{word || 'No word yet'}</h1>
          <p className="whyin">{why}</p>
        </>
      )}
      <Whose />
    </div>
  )
}

/* ---------- goals ---------- */
const petals = ['#ff9d5c', '#c8b4f7', '#f3a9c4', '#8fc7f0']
function Plant({ done, all, turn }: { done: number; all: number; turn: number }) {
  const grown = all ? done / all : 0
  const top = 66 - 46 * grown
  const color = petals[turn % 4]
  return (
    <svg className="plant" viewBox="0 0 64 92" aria-hidden>
      <path
        fill="none"
        stroke="#4aa66f"
        strokeWidth="3.5"
        strokeLinecap="round"
        d={`M32 68V${top}`}
      />
      {Array.from({ length: done }, (_, n) => (
        <path
          key={n}
          fill={n % 2 ? '#66c069' : '#4aa66f'}
          transform={`translate(32 ${64 - ((64 - top) * (n + 0.6)) / done}) scale(${n % 2 ? 1 : -1} 1) rotate(-24)`}
          d="M0 0C5-8 15-8 20 0 15 6 5 6 0 0Z"
        />
      ))}
      {grown === 1 ? (
        <g fill={color} transform={`translate(32 ${top - 4}) scale(1.25)`}>
          <Petals />
        </g>
      ) : (
        <path fill={color} d={`M32 ${top - 12}q8 7 0 14q-8-7 0-14Z`} />
      )}
      <path fill="#d9694f" d="M16 70H48L44 91H20Z" />
      <path fill="#b9533d" d="M13 65H51V73H13Z" />
    </svg>
  )
}
function GoalCard({ g, turn }: { g: Goal; turn: number }) {
  const { p, mine, today, edit, tell } = useTrellis()
  const { steps, count: c } = g
  const n = c ? counted(p, g, today) : 0
  const done = steps.filter((s) => s.done).length
  const next = steps.find((s) => !s.done)
  const percent = c ? Math.min(100, Math.round((100 * n) / c.of)) : 0
  const from =
    c?.from === 'books'
      ? 'your bookshelf'
      : own(p, 'habit', g.owner!).find((h) => h.id === c?.from)?.title
  const setCount = (by: number) =>
    save({ ...g, count: { ...c!, n: Math.min(c!.of, Math.max(0, c!.n + by)) } })
  return (
    <article className="goal">
      <header>
        {c ? (
          <Plant done={Math.floor((6 * percent) / 100)} all={6} turn={turn} />
        ) : (
          <Plant done={done} all={steps.length} turn={turn} />
        )}
        <div className="grow">
          <h3>{g.title}</h3>
          <small>
            {g.area} · {g.by}
          </small>
          <small>
            {c
              ? `${percent}% there`
              : !steps.length
                ? 'No steps yet'
                : next
                  ? `${done} of ${count(steps.length, 'step')}`
                  : 'In full bloom'}
          </small>
        </div>
        {mine && (
          <button
            className="round bin"
            aria-label={'Remove ' + g.title}
            onClick={() =>
              tell(
                `${g.title} removed.`,
                undoable(() => drop(g.id)),
              )
            }
          >
            <I of={X} />
          </button>
        )}
      </header>
      {g.why && <p className="quote">{g.why}</p>}
      {c ? (
        <div className="count">
          <span className="num">
            {n}
            <small>
              of {c.of} {c.unit}
            </small>
          </span>
          <div className="bar" style={{ marginTop: 10 }}>
            <i style={{ ...vars({ '--p': percent + '%' }), background: '#66c069' }} />
          </div>
          {from ? (
            <p className="auto">
              <I of={Repeat} />
              Counts by itself from {mine || c.from !== 'books' ? from : 'the bookshelf'}
            </p>
          ) : (
            mine && (
              <div className="step" style={{ marginTop: 12 }}>
                <button aria-label={'One less: ' + g.title} onClick={() => setCount(-1)}>
                  <I of={Minus} />
                </button>
                <button
                  className="p"
                  aria-label={'One more: ' + g.title}
                  onClick={() => setCount(1)}
                >
                  <I of={Plus} />
                </button>
              </div>
            )
          )}
        </div>
      ) : (
        <>
          <ul className="rows">
            {steps.map((s, i) => (
              <li key={i} className={s.done ? 'gone' : ''}>
                <Tick
                  on={s.done}
                  label={s.title}
                  toggle={
                    mine &&
                    (() =>
                      save({
                        ...g,
                        steps: steps.map((x) => (x === s ? { ...x, done: !x.done } : x)),
                      }))
                  }
                />
                <span className="grow name">{s.title}</span>
                {mine && s === next && (
                  <button className="btn2" onClick={() => edit({ title: s.title })}>
                    Plan it
                  </button>
                )}
                {mine && (
                  <button
                    className="round bin"
                    aria-label={'Remove ' + s.title}
                    onClick={() => save({ ...g, steps: steps.filter((x) => x !== s) })}
                  >
                    <I of={X} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {mine && (
            <div style={{ marginTop: 'auto' }}>
              <Add
                label={'Add a step to ' + g.title}
                placeholder="Add a step"
                add={(title) => save({ ...g, steps: [...steps, { title, done: false }] })}
              >
                <button className="btn2 plusb" aria-label="Add step">
                  <I of={Plus} />
                </button>
              </Add>
            </div>
          )}
        </>
      )}
    </article>
  )
}
/* "Read 12 books" counts from the bookshelf, "Draw on 200 days" from a habit that starts with the
   same word, and any other number by hand. */
export function countIn(p: Planner, title: string, today: string, year: number): Goal['count'] {
  const m = title.match(/\b(\d{1,3}(?:,?\d{3})*)\s+([a-z]+)/i)
  const of = Number(m?.[1].replace(',', ''))
  if (!m || !of) return
  const unit = m[2].toLowerCase()
  if (/^books?$/.test(unit)) return { n: 0, of, unit, from: 'books', since: `${year}-01-01` }
  const first = (s: string) => s.toLowerCase().split(/\s/)[0]
  const habit =
    /^(days?|times)$/.test(unit) &&
    own(p, 'habit', p.me).find((h) => first(h.title) === first(title))
  return { n: 0, of, unit, since: today, ...(habit && { from: habit.id }) }
}
function Goals() {
  const { p, me, who, mine, today, year, tell } = useTrellis()
  const goals = own(p, 'goal', who.id)
  return (
    <div className="goals">
      {goals.map((g, i) => (
        <GoalCard key={g.id} g={g} turn={i} />
      ))}
      {!mine && !goals.length && <p className="note">Nothing planted yet.</p>}
      {mine && (
        <Add
          className="goal newgoal"
          label="New goal"
          placeholder="Read 12 books, or learn to swim"
          add={(title, form) => {
            const c = countIn(p, title, today, year)
            create<Goal>({
              kind: 'goal',
              owner: me.id,
              title: capital(title),
              area: String(form.get('area')),
              by: String(form.get('by')),
              why: String(form.get('why')).trim(),
              steps: [],
              ...(c && { count: c }),
            })
            tell(c ? `Planted. It counts up to ${c.of}.` : 'Planted. Add a first step.')
          }}
        >
          <input
            className="field"
            name="why"
            maxLength={120}
            autoComplete="off"
            aria-label="Why it matters"
            placeholder="Why it matters to you"
          />
          <div className="two">
            <select className="field" name="area" aria-label="Part of life">
              {AREAS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
            <select className="field" name="by" aria-label="By when">
              <option>All year</option>
              {MONTHS.map((_, i) => (
                <option key={i}>
                  {new Date(year, i).toLocaleDateString('en', { month: 'long' })}
                </option>
              ))}
            </select>
          </div>
          <button className="btn">
            <I of={Sprout} />
            Plant it
          </button>
        </Add>
      )}
    </div>
  )
}

/* ---------- the picture board ---------- */
function Picture({ pin }: { pin: Pin }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!pin.photo) return
    let open = true
    photo(pin.id).then(
      (picture) => open && setSrc(picture),
      () => {},
    )
    return () => {
      open = false
    }
  }, [pin.id, pin.photo])
  return src ? (
    <img src={src} alt="" />
  ) : (
    <svg
      viewBox="0 0 200 150"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      dangerouslySetInnerHTML={{ __html: ART[pin.art] ?? ART.lake }}
    />
  )
}
function Board() {
  const { p, me, who, mine, edit, tell } = useTrellis()
  const pins = seen(p, 'pin', who.id)
  function takeDown(pin: Pin) {
    const picture = pin.photo && photo(pin.id)
    const back = undoable(() => drop(pin.id))
    tell(`${pin.title} taken down.`, () => {
      back()
      if (picture) picture.then((src) => setPhoto(pin.id, src)).catch(() => {})
    })
  }
  async function pinUp(title: string, form: FormData) {
    const file = form.get('photo') as File
    try {
      const picture = file.size ? await shrink(file) : ''
      const arts = Object.keys(ART)
      const { id } = create<Pin>({
        kind: 'pin',
        owner: form.get('both') ? null : me.id,
        title: capital(title),
        next: String(form.get('next')).trim(),
        art: arts[pins.length % arts.length],
      })
      if (picture) await setPhoto(id, picture)
      tell('Pinned to your board.')
    } catch (e) {
      tell((e as Error).message)
    }
  }
  return (
    <div className="pins">
      {pins.map((pin, i) => (
        <article
          key={pin.id}
          className="pin"
          style={vars({ '--r': [-2, 1.5, -1, 2][i % 4] + 'deg' })}
        >
          <Picture pin={pin} />
          <b>{pin.title}</b>
          <small>
            {pin.next ? 'Next: ' + pin.next : 'No next step yet'}
            {!pin.owner && ' · for both of you'}
          </small>
          {canChange(pin, me) && (
            <>
              {pin.next && (
                <button
                  className="btn2"
                  onClick={() => edit({ title: pin.next, owner: pin.owner })}
                >
                  Plan it
                </button>
              )}
              <button
                className="round bin"
                aria-label={'Take down ' + pin.title}
                onClick={() => takeDown(pin)}
              >
                <I of={X} />
              </button>
            </>
          )}
        </article>
      ))}
      {!mine && !pins.length && <p className="note">Nothing pinned yet.</p>}
      {mine && (
        <Add
          className="pinform"
          label="What you want"
          placeholder="Pin something you want"
          add={pinUp}
        >
          <input
            className="field"
            name="next"
            maxLength={120}
            autoComplete="off"
            aria-label="A next step"
            placeholder="A next step"
          />
          <input type="file" name="photo" accept="image/*" aria-label="Your photo" />
          <label className="check">
            <input type="checkbox" name="both" />
            For both of us
          </label>
          <button className="btn2" style={{ height: 40 }}>
            <I of={PinIcon} />
            Pin it
          </button>
        </Add>
      )}
    </div>
  )
}

/* ---------- the life wheel ---------- */
const spoke = (i: number, r: number) => {
  const a = ((-90 + i * 45) * Math.PI) / 180
  return [150 + r * Math.cos(a), 125 + r * Math.sin(a)].map((n) => n.toFixed(1))
}
function Wheel() {
  const { p, who, mine } = useTrellis()
  const { wheel } = settings(p, who.id)
  const low = Math.min(...wheel)
  const rate = (i: number, n: number) =>
    setMe(p, { wheel: wheel.map((x, j) => (i === j ? Math.min(10, Math.max(1, n)) : x)) })
  /* A tap on the wheel rates the nearest part of life. */
  function tap(e: MouseEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - box.left) * 300) / box.width - 150
    const y = ((e.clientY - box.top) * 250) / box.height - 125
    const i = (Math.round(((Math.atan2(y, x) * 180) / Math.PI + 90) / 45) + 8) % 8
    rate(i, Math.round(Math.hypot(x, y) / 10))
  }
  const shape = (r: (i: number) => number) =>
    'M' + AREAS.map((_, i) => spoke(i, r(i))).join('L') + 'Z'
  return (
    <Card className="span7" label="Life wheel">
      <Head icon={Compass} title="How is life going?" right="1 to 10" />
      <div className="lifebox">
        <svg
          className="wheel"
          style={mine ? undefined : { cursor: 'default' }}
          onClick={mine ? tap : undefined}
          viewBox="0 0 300 250"
          role="img"
          aria-label={'Life wheel: ' + AREAS.map((a, i) => `${a} ${wheel[i]}`).join(', ')}
        >
          {[25, 50, 75, 100].map((r) => (
            <path key={r} className="web" d={shape(() => r)} />
          ))}
          {AREAS.map((a, i) => (
            <path key={a} className="web" d={`M150 125L${spoke(i, 100)}`} />
          ))}
          <path className="blob" d={shape((i) => wheel[i] * 10)} />
          {AREAS.map((a, i) => {
            const [cx, cy] = spoke(i, wheel[i] * 10)
            const [x, y] = spoke(i, i % 4 ? 122 : 112)
            return (
              <g key={a}>
                <circle cx={cx} cy={cy} r="4.5" />
                <text x={x} y={Number(y) + 4}>
                  {a}
                </text>
              </g>
            )
          })}
        </svg>
        <div className="rate">
          {AREAS.map((a, i) => (
            <label key={a}>
              {a}
              {mine ? (
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={wheel[i]}
                  onChange={(e) => rate(i, Number(e.target.value))}
                />
              ) : (
                <span className="bar">
                  <i style={{ ...vars({ '--p': wheel[i] * 10 + '%' }), background: '#66c069' }} />
                </span>
              )}
              <b>{wheel[i]}</b>
            </label>
          ))}
        </div>
      </div>
      <p className="note" style={{ marginTop: 14 }}>
        {low === Math.max(...wheel) ? (
          mine && 'Slide each one to how it feels right now.'
        ) : (
          <>
            Lowest right now: <b style={{ color: 'var(--ink)' }}>{AREAS[wheel.indexOf(low)]}</b>. A
            good place to start.
          </>
        )}
      </p>
    </Card>
  )
}

/* ---------- the year in days ---------- */
const FULL = [
  'Nothing written down.',
  'A quiet day.',
  'A steady day.',
  'A full day.',
  'A very full day.',
]
function Days() {
  const { p, who, today, year, show } = useTrellis()
  const [open, setOpen] = useState(Number(today.slice(0, 4)))
  const [day, setDay] = useState(today)
  const planned = (d: string) => on(p, d, who.id).filter((e) => !e.from)
  const plans = planned(day).length
  function move(key: string, from: HTMLElement) {
    const d = toDate(day)
    const by = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[key]
    if (!by) return false
    const next = iso(new Date(d.getFullYear(), d.getMonth() + by[0], d.getDate() + by[1]))
    if (!next.startsWith(String(open))) return true
    setDay(next)
    from.querySelector<HTMLElement>(`[data-day='${next}']`)!.focus()
    return true
  }
  return (
    <Card className="span5" label="Year in days">
      <Head icon={CalendarDays} title="The year in days">
        <Pick
          label="Year"
          value={open}
          options={[year - 1, year]}
          choose={(y) => {
            setOpen(y)
            setDay(today.startsWith(String(y)) ? today : `${y}-01-01`)
          }}
        />
      </Head>
      <div className="months" onKeyDown={(e) => move(e.key, e.currentTarget) && e.preventDefault()}>
        {MONTHS.map((name, m) => {
          const first = iso(new Date(open, m, 1))
          return (
            <div key={name}>
              <span>{capital(name)}</span>
              {Array.from({ length: toDate(monthEnd(first)).getDate() }, (_, i) => {
                const d = first.slice(0, 8) + String(i + 1).padStart(2, '0')
                const full = level(p, who.id, d, today)
                const gold = d > today && planned(d).some((e) => !e.rep.length)
                return (
                  <button
                    key={d}
                    data-day={d}
                    className={`${full ? 'l' + full : ''} ${d === today ? 'now' : ''} ${gold ? 'pl' : ''} ${d === day ? 'sel' : ''}`}
                    tabIndex={d === day ? 0 : -1}
                    aria-label={dayName(d)}
                    onClick={() => setDay(d)}
                  />
                )
              })}
            </div>
          )
        })}
      </div>
      <div className="dayline">
        <span>
          <b>
            {format(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}.
          </b>{' '}
          {day <= today
            ? FULL[level(p, who.id, day, today)]
            : plans
              ? `${count(plans, 'plan')} so far.`
              : 'Nothing planned yet.'}
        </span>
        <button className="btn2" onClick={() => show(day)}>
          Open week
        </button>
      </div>
      <p className="note">Fuller days glow brighter. A gold edge means something is planned.</p>
    </Card>
  )
}

/* ---------- the bookshelf ---------- */
const SPINES = '#4aa66f #8e78cf #d9a03f #3f7fa8 #b9533d #e8dcc0 #2f7d62 #a0587a #5d74b4'.split(' ')
const COVERS = ['#d9694f', '#3f7fa8', '#4a7d5f', '#8e6bb5']
function Shelf() {
  const { p, me, who, mine, today, year, tell } = useTrellis()
  const [fresh, setFresh] = useState('')
  const { aim } = settings(p, who.id)
  const books = reading(p, who.id)
  const read = shelf(p, who.id)
  const book = books[0]
  const left = book ? book.of - book.page : 0
  const thisYear = Number(today.slice(0, 4))
  const now = () => new Date().toISOString()
  const luna = who.color === 'luna'
  const cover = (b: Book, i: number) => {
    const inside = (
      <>
        <b>{b.title}</b>
        <small>
          Page {b.page} of {b.of}
        </small>
      </>
    )
    const look = {
      className: 'cover',
      style: vars({ '--r': (100 * b.page) / b.of, '--cv': COVERS[b.title.length % 4] }),
    }
    return mine && i > 0 ? (
      <button
        key={b.id}
        {...look}
        aria-label={`Read ${b.title} now`}
        onClick={() => save({ ...b, opened: now() })}
      >
        {inside}
      </button>
    ) : (
      <div key={b.id} {...look}>
        {inside}
      </div>
    )
  }
  return (
    <Card className="span12" label="Bookshelf">
      <Head
        icon={BookOpen}
        title={mine ? 'My bookshelf' : `${who.name}’s bookshelf`}
        right={`Aiming for ${aim.books} in ${year}`}
      />
      <div>
        <div className="shelf">
          {books.map(cover)}
          {read.map((b, i) => (
            <span
              key={b.id}
              className={'spine ' + (b.id === fresh ? 'fresh' : '')}
              style={vars({
                '--c': SPINES[i % 9],
                '--w': 34 + ((b.title.length * 7) % 17) + 'px',
                '--h2': 150 + ((b.title.length * 13) % 42) + 'px',
                ...(i % 9 === 5 && { '--t': '#3b3226' }),
              })}
            >
              <span>{b.title}</span>
            </span>
          ))}
          <div className="frame">
            <b>{finishedIn(read, thisYear)}</b>
            <small>books in {thisYear}</small>
          </div>
          <svg className="reader" viewBox={`${luna ? 350 : 276} 336 76 120`} aria-hidden>
            <Critter who={who.color} x={luna ? 388 : 314} />
          </svg>
        </div>
        <div className="board" />
      </div>
      {book && (
        <div className="under">
          <span className="grow">
            <b>{book.title}:</b>{' '}
            {left
              ? `${count(left, 'page')} left. At ${aim.pages} a day, that is ${count(Math.ceil(left / aim.pages), 'more day')}.`
              : 'the last page is behind you.'}
          </span>
          {mine && (
            <>
              <button
                className="btn2"
                style={{ height: 42 }}
                disabled={!left}
                onClick={() => turn(p, today, 5)}
              >
                Read 5 pages
              </button>
              <button
                className="btn"
                onClick={() => {
                  setFresh(book.id)
                  tell(
                    `${book.title} is on your shelf.`,
                    undoable(() => save({ ...book, page: book.of, finished: today })),
                  )
                }}
              >
                <I of={Check} />
                Finished it
              </button>
              <button
                className="round"
                aria-label={'Remove ' + book.title}
                onClick={() =>
                  tell(
                    `${book.title} removed.`,
                    undoable(() => drop(book.id)),
                  )
                }
              >
                <I of={X} />
              </button>
            </>
          )}
        </div>
      )}
      {mine && (
        <div className="under" style={{ marginTop: 12 }}>
          <Add
            className=""
            label="Next book"
            placeholder="Start another book"
            add={(title, form) =>
              create<Book>({
                kind: 'book',
                owner: me.id,
                title: capital(title),
                page: 0,
                of: Number(form.get('of')) || 250,
                opened: now(),
                finished: '',
              })
            }
          >
            <input
              className="field n"
              name="of"
              type="number"
              min="1"
              max="5000"
              aria-label="Number of pages"
              placeholder="Pages"
            />
            <button className="btn2" style={{ height: 42, margin: 0 }}>
              Start
            </button>
          </Add>
        </div>
      )}
    </Card>
  )
}

export function Year() {
  const { who, mine, year } = useTrellis()
  const [tab, setTab] = useState<'Goals' | 'Board'>('Goals')
  const goals = tab === 'Goals'
  return (
    <>
      <Card className="span12" label={tab}>
        <Head
          icon={goals ? Target : PinIcon}
          title={goals ? `Where ${mine ? 'I am' : who.name + ' is'} heading` : 'Picture board'}
        >
          <Pick
            label={`Goals or board for ${year}`}
            value={tab}
            options={['Goals', 'Board']}
            choose={setTab}
          />
        </Head>
        {goals ? <Goals /> : <Board />}
      </Card>
      <Wheel />
      <Days />
      <Shelf />
    </>
  )
}
