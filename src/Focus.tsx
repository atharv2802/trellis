import { useEffect, useState, type ComponentProps } from 'react'
import {
  CalendarDays,
  Clock,
  ListTodo,
  Minus,
  Pause,
  Play,
  Plus,
  SkipForward,
  Timer,
  TreePine,
} from 'lucide-react'
import type { Settings } from './data'
import { count, format, long, mondayOf, today as dayAt, week } from './dates'
import { isOpen, listOf, on, settings, topOf, treesIn, type View } from './planner'
import Scene, { Critter } from './Scene'
import { Card, Head, I, Pick, Tick, useTrellis, vars, Whose, type Trellis } from './shared'
import { log, save, type Planner } from './store'
import { toggle } from './Today'
import { Growing, treeOf, TreePicture, TREES } from './trees'
import { setMe } from './Year'

/* ---------- the timer ---------- */
export interface Session {
  phase: 'focus' | 'break'
  minutes: number
  at: number // when it began. A pause moves this forward
  paused?: number // when it was paused
  what: string
  kind: string // of tree
}
const past = (s: Session) => ((s.paused ?? Date.now()) - s.at) / 60000
const share = (s: Session) => Math.min(1, Math.max(0, past(s) / s.minutes))
/* 24:59 */
function left(s: Session) {
  const seconds = Math.max(0, Math.ceil((s.minutes - past(s)) * 60))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/* Three soft notes. A browser only allows sound after a tap, so Start wakes it up. */
let audio: AudioContext | undefined
function wake() {
  audio ??= new AudioContext()
  void audio.resume()
}
function chime() {
  if (!audio) return
  const bus = audio
  ;[523, 659, 784].forEach((pitch, i) => {
    const [tone, volume, at] = [
      bus.createOscillator(),
      bus.createGain(),
      bus.currentTime + i * 0.28,
    ]
    tone.frequency.value = pitch
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(0.18, at + 0.03)
    volume.gain.exponentialRampToValueAtTime(0.001, at + 1.4)
    tone.connect(volume).connect(bus.destination)
    tone.start(at)
    tone.stop(at + 1.5)
  })
}

const title = document.title
/* The timer goes by the clock, so it is right after a reload, on another page or in another tab.
   A whole session plants one tree. A break follows by itself, and every fourth one is long. */
export function useFocus(p: Planner, tell: Trellis['tell']) {
  const key = 'focus:' + p.me
  const [session, setSession] = useState<Session | null>(() =>
    JSON.parse(localStorage.getItem(key) ?? 'null'),
  )
  const [what, setWhat] = useState(session?.what ?? '')
  const { focus } = settings(p, p.me)
  function keep(next: Session | null) {
    if (next) localStorage.setItem(key, JSON.stringify(next))
    else localStorage.removeItem(key)
    setSession(next)
  }
  function finish(s: Session) {
    const end = s.at + s.minutes * 60000
    const late = Date.now() - end > 120000 // Trellis was closed when it ended
    if (!late && focus.sound) chime()
    if (s.phase === 'break') {
      keep(null)
      if (!late) tell('Break over. Ready for the next tree?')
      return
    }
    const day = dayAt(new Date(end))
    const { minutes, kind, what } = s
    const planted = treesIn(p, p.me, day, day).filter((t) => t.at !== s.at).length + 1
    // Named after its start, so two open tabs plant it only once.
    log(day, { [`tree:${s.at}`]: { minutes, kind, what } } as {})
    const rest = planted % 4 ? focus.short : focus.long
    keep(end + rest * 60000 > Date.now() ? { ...s, phase: 'break', minutes: rest, at: end } : null)
    tell(`${treeOf(kind).name} planted in your forest.${late ? '' : ` Take ${rest} minutes.`}`)
  }
  useEffect(() => {
    const look = (e: StorageEvent) => e.key === key && setSession(JSON.parse(e.newValue ?? 'null'))
    addEventListener('storage', look)
    return () => removeEventListener('storage', look)
  }, [key])
  useEffect(() => {
    if (!session || session.paused) return
    const wait = session.at + session.minutes * 60000 - Date.now()
    const bell = setTimeout(() => finish(session), Math.max(0, wait))
    return () => clearTimeout(bell)
  }, [session, p])
  /* The time also shows in the browser's tab. */
  useEffect(() => {
    if (!session) return
    const show = () => (document.title = `${left(session)} ${session.phase}`)
    show()
    const beat = setInterval(show, 1000)
    return () => {
      clearInterval(beat)
      document.title = title
    }
  }, [session])
  return {
    session,
    what,
    setWhat,
    start(on = what) {
      wake()
      setWhat(on)
      keep({
        ...{ phase: 'focus', minutes: focus.work, at: Date.now() },
        ...{ what: on.trim(), kind: focus.tree },
      })
    },
    pause: () => keep({ ...session!, paused: Date.now() }),
    resume() {
      wake()
      const { paused, ...s } = session!
      keep({ ...s, at: s.at + Date.now() - paused! })
    },
    stop() {
      const old = session!
      keep(null)
      if (old.phase === 'focus') tell('Stopped, so no tree this time.', () => keep(old))
    },
  }
}
export type Focusing = ReturnType<typeof useFocus>

/* Draws again every second while a session runs. */
function useBeat(session: Session | null) {
  const [, tick] = useState(0)
  const going = !!session && !session.paused
  useEffect(() => {
    if (!going) return
    const beat = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(beat)
  }, [going])
}
export function Left({ session }: { session: Session }) {
  useBeat(session)
  return left(session)
}

/* ---------- the top of the page ---------- */
/* One sky for every page, so that it can glide from one to the next. Focus grows a tree in it. */
export function FocusSky({
  session,
  garden,
}: {
  session: Session | null
  garden: ComponentProps<typeof Scene>
}) {
  const { p, me, page } = useTrellis()
  useBeat(page === 'Focus' ? session : null)
  if (page !== 'Focus') return <Scene {...garden} />
  const focusing = session?.phase === 'focus'
  const grown = session ? (focusing ? share(session) : 1) : 0
  const percent = session ? Math.floor(share(session) * 100) : 0
  return (
    <Scene
      percent={percent}
      word={!session ? 'Ready' : focusing ? `${percent}% grown` : 'Resting'}
      lines={
        !session
          ? ['Press Start, and a seed goes in.', 'One whole session is one tree.']
          : session.paused
            ? ['We’ll wait here.']
            : focusing
              ? ['It grows while you work.', 'One thing at a time.', 'You’re doing well.']
              : ['Look at it! Now stretch a little.', 'Drink some water?']
      }
    >
      <Critter who="sprig" x={222} arm />
      <Critter who="luna" x={480} />
      <g transform="translate(350 454) scale(3.15)">
        <Growing kind={session?.kind ?? settings(p, me.id).focus.tree} grown={grown} />
      </g>
    </Scene>
  )
}
export function FocusHero({ timer }: { timer: Focusing }) {
  const { p, me, today } = useTrellis()
  const { session, what, setWhat } = timer
  useBeat(session)
  const { focus } = settings(p, me.id)
  const planted = treesIn(p, me.id, today, today).length
  const resting = session?.phase === 'break'
  return (
    <div className="hero">
      <p className="kicker">
        {session?.paused
          ? 'Paused'
          : resting
            ? session.minutes === focus.long
              ? 'Long break'
              : 'Short break'
            : `Focus ${(planted % 4) + 1} of 4`}
      </p>
      <h1 className="date" role="timer">
        {session ? left(session) : `${focus.work}:00`}
      </h1>
      {session ? (
        <p className="hello">
          {resting ? 'Step away for a moment.' : session.what || 'One thing at a time.'}
        </p>
      ) : (
        <input
          className="whyin"
          aria-label="What are you working on?"
          placeholder="What are you working on?"
          maxLength={120}
          autoComplete="off"
          value={what}
          onChange={(e) => setWhat(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && timer.start()}
        />
      )}
      <div className="focusrow">
        {!session ? (
          <button className="btn" onClick={() => timer.start()}>
            <I of={Play} />
            Start
          </button>
        ) : (
          <>
            {session.paused ? (
              <button className="btn" onClick={timer.resume}>
                <I of={Play} />
                Go on
              </button>
            ) : (
              <button className={resting ? 'btn2' : 'btn'} onClick={timer.pause}>
                <I of={Pause} />
                Pause
              </button>
            )}
            <button className="btn2" onClick={timer.stop}>
              {resting && <I of={SkipForward} />}
              {resting ? 'Skip the break' : 'Stop'}
            </button>
          </>
        )}
      </div>
      <p className="next">
        {planted ? `${count(planted, 'tree')} planted today.` : 'No trees yet today.'}
      </p>
    </div>
  )
}

/* ---------- the forest ---------- */
const periods = ['Today', 'Week', 'Month', 'Year'] as const
type Period = (typeof periods)[number]
const startOf = (period: Period, today: string) =>
  ({
    Today: today,
    Week: mondayOf(today),
    Month: today.slice(0, 8) + '01',
    Year: today.slice(0, 5) + '01-01',
  })[period]
const sum = (list: { minutes: number }[]) => list.reduce((n, t) => n + t.minutes, 0)
/* Spreads trees evenly without a pattern. Each keeps its place when more are planted. */
const part = (i: number, step: number) => (0.5 + i * step) % 1
const MOST = 250

function Forest({ trees, period, view }: { trees: Trees; period: Period; view: View }) {
  const { p } = useTrellis()
  const name = (id: string) => p.members.find((m) => m.id === id)!.name
  const size = trees.length < 13 ? 1 : trees.length < 41 ? 0.76 : trees.length < 101 ? 0.58 : 0.42
  const minutes = sum(trees)
  return (
    <div
      className="forest"
      role="img"
      aria-label={`${count(trees.length, 'tree')}, ${long(minutes)} of focus`}
    >
      <svg className="ridge" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden>
        <path
          fill="#5a4574"
          d="M0 130L130 50 240 110 390 28 540 116 690 44 830 118 1000 62V300H0Z"
        />
        <path fill="#24594f" d="M0 118C160 84 320 134 500 104S840 82 1000 114V300H0Z" />
        <path fill="#1f4d40" d="M0 206C220 176 420 222 640 194S900 190 1000 202V300H0Z" />
      </svg>
      {trees.slice(-MOST).map((t, i) => {
        const far = part(i, 0.5698403)
        return (
          <span
            key={period + view + t.member + t.at}
            style={{
              ...vars({ '--s': (1 - 0.5 * far) * size, '--d': Math.min(i, 40) * 18 + 'ms' }),
              left: 5 + 90 * part(i, 0.7548777) + '%',
              bottom: 5 + 47 * far + '%',
              zIndex: Math.round(100 - 99 * far),
            }}
          >
            <TreePicture
              kind={t.kind}
              title={[name(t.member), long(t.minutes), t.what].filter(Boolean).join(', ')}
            />
          </span>
        )
      })}
      {!trees.length && <p>The next tree goes here.</p>}
      <svg className="pair" viewBox="272 336 158 120" aria-hidden>
        <Critter who="sprig" x={314} />
        <Critter who="luna" x={388} />
      </svg>
    </div>
  )
}
type Trees = ReturnType<typeof treesIn>

export function Focus({ timer }: { timer: Focusing }) {
  const { p, me, other, view, mine, today } = useTrellis()
  const [period, setPeriod] = useState<Period>('Week')
  const trees = treesIn(p, view, startOf(period, today), today)
  const s = settings(p, me.id)
  const set = (part: Partial<Settings['focus']>) => setMe(p, { focus: { ...s.focus, ...part } })
  const step = (key: 'work' | 'short' | 'long', name: string, by: number, most: number) => {
    const n = s.focus[key]
    const to = (n: number) => set({ [key]: Math.min(most, Math.max(by, n)) })
    return (
      <div className="setrow">
        <span className="grow name">{name}</span>
        <div className="step">
          <button aria-label={'Less: ' + name} onClick={() => to(n - by)}>
            <I of={Minus} />
          </button>
          <b>
            {n} <small>min</small>
          </b>
          <button aria-label={'More: ' + name} onClick={() => to(n + by)}>
            <I of={Plus} />
          </button>
        </div>
      </div>
    )
  }
  /* The things to work on: the Top 3, today's plans, then the list. */
  const things = [
    ...[...topOf(p, me.id, today), ...listOf(p, me.id, today)].map((t) => ({
      id: t.id,
      title: t.title,
      done: !isOpen(t),
      tick: () => save({ ...t, done: t.done ? '' : today }),
    })),
    ...on(p, today, me.id)
      .filter((e) => !e.from)
      .map((e) => ({
        id: e.id,
        title: e.title,
        done: e.done,
        tick: () => toggle(p, e.id, today),
      })),
  ]
    .sort((a, b) => Number(a.done) - Number(b.done))
    .slice(0, 6)
  const days = week(mondayOf(today)).map((day) => ({ day, n: sum(treesIn(p, view, day, day)) }))
  const top = Math.max(60, ...days.map((d) => d.n))
  const by = new Map<string, number>()
  for (const t of trees) {
    const name = t.what || 'Something quiet'
    by.set(name, (by.get(name) ?? 0) + t.minutes)
  }
  const most = [...by].sort((a, b) => b[1] - a[1]).slice(0, 5)
  return (
    <>
      <Card className="span12" label="Forest">
        <Head
          icon={TreePine}
          title={
            view === 'both' ? 'The forest you share' : mine ? 'My forest' : `${other.name}’s forest`
          }
        >
          <Pick label="Forest of" value={period} options={periods} choose={setPeriod} />
        </Head>
        <Forest trees={trees} period={period} view={view} />
        <div className="forestfoot">
          <p>
            <b>{count(trees.length, 'tree')}</b> from {long(sum(trees))} of focus
            {trees.length > MOST && `. The newest ${MOST} are shown`}
          </p>
          <Whose both />
        </div>
      </Card>
      <Card className="span7" label="Things to focus on">
        <Head icon={ListTodo} title="Pick one thing" right="From your planner" />
        <ul className="rows">
          {things.map((x) => (
            <li key={x.id} className={x.done ? 'gone' : ''}>
              <Tick on={x.done} label={x.title} toggle={x.tick} />
              <span className="grow name">{x.title}</span>
              {!x.done &&
                (timer.session?.phase === 'focus' && timer.session.what === x.title ? (
                  <span className="note">Growing now</span>
                ) : (
                  <button
                    className="btn2"
                    disabled={timer.session?.phase === 'focus'}
                    aria-label={'Focus on ' + x.title}
                    onClick={() => {
                      timer.start(x.title)
                      scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                  >
                    <I of={Play} />
                    Focus
                  </button>
                ))}
            </li>
          ))}
        </ul>
        {!things.length && (
          <p className="note">Nothing on your planner today. Type it at the top.</p>
        )}
      </Card>
      <Card className="span5" label="Timer">
        <Head icon={Timer} title="Next tree" />
        <div className="seeds" role="group" aria-label="Kind of tree">
          {Object.entries(TREES).map(([kind, { name }]) => (
            <button
              key={kind}
              className={kind === s.focus.tree ? 'on' : ''}
              aria-pressed={kind === s.focus.tree}
              onClick={() => set({ tree: kind })}
            >
              <TreePicture kind={kind} />
              {name}
            </button>
          ))}
        </div>
        {step('work', 'Focus', 5, 120)}
        {step('short', 'Short break', 1, 30)}
        {step('long', 'Long break, after four', 5, 60)}
        <div className="setrow">
          <span className="grow name">Sound at the end</span>
          <button
            className="sw"
            role="switch"
            aria-checked={s.focus.sound}
            aria-label="Sound at the end"
            onClick={() => set({ sound: !s.focus.sound })}
          />
        </div>
      </Card>
      <Card className="span7" label="This week">
        <Head
          icon={CalendarDays}
          title="This week"
          right={long(sum(treesIn(p, view, days[0].day, today)))}
        />
        <div className="focusbars">
          {days.map(({ day, n }) => (
            <span key={day} className={day === today ? 't' : ''}>
              <small>{n ? long(n) : ''}</small>
              <i style={vars({ '--n': n / top })} />
              {format(day, { weekday: 'short' })}
            </span>
          ))}
        </div>
      </Card>
      <Card className="span5" label="Where the time went">
        <Head
          icon={Clock}
          title="Where it went"
          right={period === 'Year' ? today.slice(0, 4) : period}
        />
        {most.map(([name, n]) => (
          <div key={name} className="went">
            <span className="name">{name}</span>
            <small>{long(n)}</small>
            <div className="bar">
              <i style={vars({ '--p': (100 * n) / most[0][1] + '%' })} />
            </div>
          </div>
        ))}
        {!most.length && <p className="note">Nothing yet.</p>}
      </Card>
    </>
  )
}
