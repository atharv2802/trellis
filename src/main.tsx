import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  CalendarDays,
  Flame,
  NotebookPen,
  Plus,
  Sun,
  Target,
  Timer,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { db, practice, showcase, sites, type App as Sibling } from './data'
import { clock, count, format, minutes, today as currentDay } from './dates'
import { Focus, FocusHero, FocusSky, Left, useFocus } from './Focus'
import { Journal, Notes, NotesHero, type NotesTab } from './Notes'
import { Me, MeHero } from './Me'
import { dayOf, garden, memberRun, on, settings, type View } from './planner'
import { startByDefault } from './push'
import type { Line } from './reader'
import Scene, { Maker } from './Scene'
import {
  arrive,
  Avatar,
  Context,
  I,
  Logo,
  still,
  vars,
  Whose,
  type Draft,
  type Page,
  type Trellis,
} from './shared'
import { PlanSheet, Review } from './Sheets'
import { events, forget, refresh, usePlanner, useTrouble, type Planner } from './store'
import {
  areas,
  Breathe,
  CARDS,
  Clear,
  Habits,
  List,
  Mood,
  Move,
  note,
  OneLine,
  PlanCard,
  Reading,
  Sky,
  Sleep,
  Streaks,
  Top,
  useTimer,
  Water,
  YearCard,
  type Breath,
} from './Today'
import { around, Week, WeekHero, type Calendar } from './Week'
import { Year, YearHero } from './Year'
import './style.css'

const greeting = (now: number) =>
  now < 300
    ? 'Still up'
    : now < 720
      ? 'Good morning'
      : now < 1020
        ? 'Good afternoon'
        : 'Good evening'

function Home({ p }: { p: Planner }) {
  const me = p.members.find((m) => m.id === p.me)!
  const other = p.members.find((m) => m !== me)!
  const trouble = useTrouble()
  const [page, setPage] = useState<Page>('Today')
  const [view, setView] = useState<View>(me.id)
  const [today, setToday] = useState(currentDay)
  const [now, setNow] = useState(minutes)
  const [cal, setCal] = useState<Calendar>({ view: 'Week', day: today, first: around(today) })
  const [tab, setTab] = useState<NotesTab>('Notes')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [reviewing, setReviewing] = useState(false)
  const [fresh, setFresh] = useState('')
  const [thoughts, setThoughts] = useState('')
  const [lines, setLines] = useState<Line[] | null>(null)
  const [breath, setBreath] = useState<Breath | null>(null)
  const [pours, setPours] = useState(0)
  const [toast, setToast] = useState<{ text: string; undo?: () => void }>({ text: '' })
  const [told, setTold] = useState(false)

  useEffect(() => {
    const beat = setInterval(() => {
      setToday(currentDay())
      setNow(minutes())
    }, 15000)
    return () => clearInterval(beat)
  }, [])
  useEffect(startByDefault, [])
  const hush = useRef<ReturnType<typeof setTimeout>>(undefined)
  function tell(text: string, undo?: () => void) {
    setToast({ text, undo })
    setTold(true)
    clearTimeout(hush.current)
    hush.current = setTimeout(() => setTold(false), undo ? 6000 : 3200)
  }
  useEffect(() => {
    const refused = (e: Event) => tell((e as CustomEvent<string>).detail)
    events.addEventListener('refused', refused)
    return () => events.removeEventListener('refused', refused)
  }, [])

  useLayoutEffect(() => arrive(document.querySelectorAll('.hero, main > *')), [page])
  function go(next: Page) {
    if (next === 'Me' || (!['Week', 'Focus'].includes(next) && view === 'both')) setView(me.id)
    setPage(next)
    scrollTo({ top: 0, behavior: 'instant' })
  }
  const who = p.members.find((m) => m.id === view) ?? me
  const year = Number(today.slice(0, 4)) + (today.slice(5, 7) === '12' ? 1 : 0)
  const t: Trellis = {
    ...{ p, me, other, view, who, today, now, year, page, fresh },
    mine: view !== other.id,
    go,
    setView,
    show(day) {
      if (page !== 'Week' && page !== 'Year') return
      setCal((c) => ({ ...c, day, first: around(day) }))
      if (page === 'Year') go('Week')
    },
    edit: setDraft,
    tell,
    setFresh,
    sort(text, found) {
      setThoughts(text)
      setLines(found)
      go('Today')
    },
  }

  /* Breathing goes on when another page is open, and counts whole minutes. */
  function breathe(next: Breath | null) {
    if (breath && !next) {
      const done = Math.min(breath.minutes, Math.floor((Date.now() - breath.at) / 60000))
      if (done) note(p, today, { breathe: (dayOf(p, me.id, today).breathe ?? 0) + done })
    }
    setBreath(next)
  }
  useEffect(() => {
    if (!breath) return
    const bell = setTimeout(
      () => {
        breathe(null)
        tell('Well done. That counts for today.')
      },
      Math.max(0, breath.at + breath.minutes * 60000 - Date.now()),
    )
    return () => clearTimeout(bell)
  }, [breath, p, today])
  const timing = useTimer(p, tell)
  const focus = useFocus(p, tell)

  const { hide } = settings(p, who.id)
  // Something to sort shows its card, even when that one is turned off.
  const hidden = lines && t.mine ? hide.filter((c) => c !== 'clear') : hide
  const cards = {
    clear: <Clear draft={thoughts} setDraft={setThoughts} lines={lines} setLines={setLines} />,
    top: <Top />,
    sky: <Sky />,
    habits: (
      <Habits
        timing={timing}
        breathe={() => {
          breathe({ at: Date.now(), minutes: 1 })
          const card = document.querySelector('.breathe')
          if (card) card.scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' })
          else tell('Breathe in for four, out for six. One minute.')
        }}
      />
    ),
    water: <Water pour={() => setPours((n) => n + 1)} />,
    plan: <PlanCard />,
    sleep: <Sleep />,
    move: <Move />,
    mood: <Mood />,
    reading: <Reading />,
    list: <List />,
    streaks: <Streaks />,
    line: <OneLine />,
    breathe: <Breathe breath={breath} set={breathe} />,
    year: <YearCard />,
  }

  const [a, b] = useMemo(() => p.members.map((m) => garden(p, m.id, today)), [p, today])
  const mineNow = who === p.members[0] ? a : b
  const running = memberRun(p, who.id, today).days
  const next = on(p, today, who.id).find((e) => e.t !== null && e.t > now && !e.done)
  const tales = [
    ...(mineNow.all && mineNow.done === mineNow.all ? ['The whole vine is in bloom!'] : []),
    mineNow.all
      ? `${count(mineNow.mine.done, 'flower')} on ${t.mine ? 'your' : other.name + '’s'} vine so far.`
      : 'Each thing you finish opens a flower on this vine.',
    ...(next
      ? [`${next.title} at ${clock(next.t!)}. ${next.owner ? 'Plenty of time.' : 'Both of you!'}`]
      : []),
    'A gold flower opens when you do something together.',
  ]

  const tabs = (list: [Page, LucideIcon][]) =>
    list.map(([id, icon]) => (
      <button
        key={id}
        className={id === page ? 'on' : ''}
        aria-current={id === page ? 'page' : undefined}
        aria-label={id === 'Focus' ? id : undefined}
        onClick={() => go(id)}
      >
        <I of={icon} />
        {id === 'Year' ? (
          year
        ) : id === 'Focus' && focus.session ? (
          <Left session={focus.session} />
        ) : (
          id
        )}
      </button>
    ))
  const pages: [Page, LucideIcon][] = [
    ['Today', Sun],
    ['Week', CalendarDays],
    ['Focus', Timer],
    ['Year', Target],
    ['Notes', NotebookPen],
    ['Me', UserRound],
  ]
  return (
    <Context value={t}>
      <div
        className={'world ' + (page === 'Today' || page === 'Focus' ? '' : 'sub')}
        data-page={page}
      >
        <FocusSky
          session={focus.session}
          garden={{
            percent: mineNow.percent,
            sprig: a.mine,
            luna: b.mine,
            both: a.both,
            pours,
            lines: page === 'Today' ? tales : [],
          }}
        />
        <div className="shell">
          <header className="head">
            <div className="apps">
              <span className="word">
                <Logo of="Trellis" />
                Trellis
              </span>
              {(Object.keys(sites) as Sibling[]).map((app) => (
                <a key={app} className="app" href={sites[app]} aria-label={'Open ' + app}>
                  <Logo of={app} />
                  <span>{app}</span>
                </a>
              ))}
            </div>
            <nav className="nav" aria-label="Pages">
              {tabs(pages)}
            </nav>
            <div className="right">
              <button aria-label="Me" onClick={() => go('Me')}>
                <Avatar of={me} />
              </button>
            </div>
          </header>
          {page === 'Today' && (
            <div className="hero">
              <p className="kicker">
                {format(today, { weekday: 'long' })}, {clock(now)}
              </p>
              <h1 className="date">
                {format(today, { month: 'short' }, 'en-US')} <b>{Number(today.slice(8))}</b>
              </h1>
              <p className="hello">
                {t.mine ? `${greeting(now)}, ${me.name}.` : `This is ${other.name}’s day.`}
              </p>
              <p className="next">
                {next
                  ? `Next up: ${next.title} at ${clock(next.t!)}.`
                  : 'Nothing else planned today.'}
              </p>
              <div className="pills">
                <span className="pill">
                  <I of={Flame} />
                  {running ? `${count(running, 'day')} in a row` : 'Day one'}
                </span>
              </div>
              <Whose />
              <div className="race">
                {p.members.map((m, i) => {
                  const { done, all, percent } = [a, b][i]
                  return (
                    <div key={m.id} className={m.color}>
                      <i style={vars({ '--p': percent + '%' })} />
                      {m.name} <b>{done}</b> of {all}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          {page === 'Week' && <WeekHero cal={cal} set={setCal} />}
          {page === 'Focus' && <FocusHero timer={focus} />}
          {page === 'Year' && <YearHero />}
          {page === 'Notes' && <NotesHero tab={tab} set={setTab} />}
          {page === 'Me' && <MeHero />}
          <main style={page === 'Today' ? areas(hidden) : undefined}>
            {page === 'Today' &&
              (Object.keys(CARDS) as (keyof typeof CARDS)[])
                .filter((c) => !hidden.includes(c))
                .map((c) => <Fragment key={c + who.id}>{cards[c]}</Fragment>)}
            {page === 'Week' && <Week cal={cal} set={setCal} review={() => setReviewing(true)} />}
            {page === 'Focus' && <Focus timer={focus} />}
            {page === 'Year' && <Year />}
            {page === 'Notes' && (tab === 'Notes' ? <Notes key={who.id} /> : <Journal />)}
            {page === 'Me' && <Me />}
          </main>
          {showcase && (
            <footer className="note">Demo · Made-up people, kept in this browser</footer>
          )}
          <Maker />
        </div>
      </div>
      <nav className="mnav" aria-label="Pages">
        {tabs(pages.slice(0, 3))}
        <button className="add" aria-label="Add a plan" onClick={() => setDraft({})}>
          <I of={Plus} />
        </button>
        {tabs(pages.slice(3))}
      </nav>
      {draft && <PlanSheet draft={draft} close={() => setDraft(null)} />}
      {reviewing && <Review close={() => setReviewing(false)} />}
      {trouble && (
        <p role="alert" className="offline">
          {trouble}
        </p>
      )}
      <div role="status" className={'toast ' + (told ? 'show' : '')}>
        {toast.text}
        {told && toast.undo && (
          <button
            onClick={() => {
              toast.undo!()
              setTold(false)
            }}
          >
            Undo
          </button>
        )}
      </div>
    </Context>
  )
}

const Word = () => (
  <h1 className="word">
    <Logo of="Trellis" />
    Trellis
  </h1>
)
function Login() {
  const [message, setMessage] = useState('')
  async function login(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const form = new FormData(ev.currentTarget)
    setMessage('Signing in…')
    const { error } = await db!.auth.signInWithPassword({
      email: String(form.get('email')).trim(),
      password: String(form.get('password')),
    })
    if (error) setMessage(error.message)
  }
  return (
    <form className="card" onSubmit={login}>
      <Word />
      <p>Use the same email and password as Tandem.</p>
      <label>
        Email
        <input className="field" type="email" name="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input
          className="field"
          type="password"
          name="password"
          autoComplete="current-password"
          required
        />
      </label>
      <button className="btn">
        Sign in
        <I of={ArrowRight} />
      </button>
      {message && <small role="alert">{message}</small>}
    </form>
  )
}

function App() {
  const [session, setSession] = useState(practice ? 'practice' : undefined)
  const planner = usePlanner()
  const trouble = useTrouble()
  useEffect(() => {
    const listener = db?.auth.onAuthStateChange((_, s) => setSession(s?.user.id ?? ''))
    return () => listener?.data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!session) return
    const look = () => void (document.hidden || refresh())
    look()
    const timer = setInterval(look, 20000)
    addEventListener('focus', look)
    addEventListener('storage', look)
    // Coming back to the Home Screen app does not always count as focus.
    document.addEventListener('visibilitychange', look)
    return () => {
      forget()
      clearInterval(timer)
      removeEventListener('focus', look)
      removeEventListener('storage', look)
      document.removeEventListener('visibilitychange', look)
    }
  }, [session])

  // Someone already looking at their planner keeps it while the connection is away.
  if (session && planner) return <Home key={planner.me} p={planner} />
  return (
    <div className="world" data-page="Login">
      <Scene />
      <main className="login">
        {/* Until it is known who is signed in, only the sky shows. */}
        {session === undefined ? null : !session ? (
          <Login />
        ) : (
          <div className="card opening">
            <Word />
            <p role={trouble ? 'alert' : 'status'}>{trouble || 'Opening your planner…'}</p>
            {trouble && (
              <>
                <button className="btn" onClick={refresh}>
                  Try again
                </button>
                <button className="quiet" onClick={() => db?.auth.signOut({ scope: 'local' })}>
                  Sign out
                </button>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
