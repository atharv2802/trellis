import { useEffect, useState } from 'react'
import { Bell, Flame, Minus, Plus, Repeat, Sun, Target, X } from 'lucide-react'
import { practice, type Aim, type Habit, type Streak } from './data'
import { between, count, WEEKDAYS } from './dates'
import { own, settings } from './planner'
import { canNotify, listening, signOut, start, stop } from './push'
import { Add, Avatar, Card, COLORS, Head, I, useTrellis } from './shared'
import { REMINDERS } from './Sheets'
import { create, drop, flush, save, undoable } from './store'
import { CARDS, Starters } from './Today'
import { setMe } from './Year'

const WEEK = [1, 2, 3, 4, 5, 6, 0]
/* name, unit, step, least and most */
const AIMS: [Aim, string, string, number, number, number][] = [
  ['water', 'Water', 'glasses', 1, 1, 20],
  ['sleep', 'Sleep', 'hours', 0.5, 4, 12],
  ['move', 'Move', 'min', 5, 5, 240],
  ['pages', 'Reading', 'pages', 5, 5, 200],
  ['books', 'Books in a year', 'books', 1, 1, 200],
]
const Switch = ({ on, label, flip }: { on: boolean; label: string; flip: () => void }) => (
  <button className="sw" role="switch" aria-checked={on} aria-label={label} onClick={flip} />
)

export function MeHero() {
  const { me } = useTrellis()
  return (
    <div className="hero">
      <div className="meface">
        <Avatar of={me} />
        <div>
          <h1>{me.name}</h1>
          <p className="next" style={{ marginTop: 2 }}>
            What you change here is only for your planner.
          </p>
        </div>
      </div>
    </div>
  )
}

export function Me() {
  const { p, me, other, today, tell } = useTrellis()
  const s = settings(p, me.id)
  const shown = Object.keys(CARDS).filter((c) => !s.hide.includes(c)).length
  const remove = (id: string, title: string) =>
    tell(
      `${title} removed.`,
      undoable(() => drop(id)),
    )
  const bin = (id: string, title: string) => (
    <button className="round bin" aria-label={'Remove ' + title} onClick={() => remove(id, title)}>
      <I of={X} />
    </button>
  )
  function addHabit(text: string) {
    const m = text.match(/\s*(\d{1,3})\s*min\w*/i)
    const goal = Number(m?.[1] ?? 0)
    const habits = own(p, 'habit', me.id).length
    create<Habit>({
      kind: 'habit',
      owner: me.id,
      title: (m && text.replace(m[0], '').trim()) || text,
      color: Object.keys(COLORS)[(habits * 3 + 4) % 8],
      icon: 'sprout',
      goal,
      days: WEEK,
    })
  }
  return (
    <>
      <Card className="span6" label="Targets">
        <Head icon={Target} title="My targets" right="Each day" />
        {AIMS.map(([key, name, unit, step, least, most]) => {
          const n = s.aim[key]
          const set = (to: number) =>
            setMe(p, { aim: { ...s.aim, [key]: Math.min(most, Math.max(least, to)) } })
          return (
            <div key={key} className="setrow">
              <span className="grow name">{name}</span>
              <div className="step">
                <button aria-label={'Less: ' + name} onClick={() => set(n - step)}>
                  <I of={Minus} />
                </button>
                <b>
                  {n} <small>{unit}</small>
                </b>
                <button aria-label={'More: ' + name} onClick={() => set(n + step)}>
                  <I of={Plus} />
                </button>
              </div>
            </div>
          )
        })}
      </Card>
      <Card className="span6" label="Cards on Today">
        <Head
          icon={Sun}
          title="What shows on Today"
          right={`${shown} of ${Object.keys(CARDS).length}`}
        />
        <div className="show2">
          {Object.entries(CARDS).map(([key, name]) => {
            const on = !s.hide.includes(key)
            const hide = on ? [...s.hide, key] : s.hide.filter((c) => c !== key)
            return (
              <div key={key} className="setrow" style={{ minHeight: 44 }}>
                <span className="grow name">{name}</span>
                <Switch on={on} label={name} flip={() => setMe(p, { hide })} />
              </div>
            )
          })}
        </div>
      </Card>
      <Card className="span7" label="My habits">
        <Head icon={Repeat} title="My habits" right="Tap the days each one counts" />
        {own(p, 'habit', me.id).map((h) => (
          <div key={h.id} className="setrow hab">
            <span className="grow name">
              {h.title}
              {h.goal > 0 && <small>{h.goal} min</small>}
            </span>
            <div className="dow">
              {WEEK.map((d) => {
                const on = h.days.includes(d)
                const days = on ? h.days.filter((x) => x !== d) : [...h.days, d]
                return (
                  <button
                    key={d}
                    className={on ? 'on' : ''}
                    aria-pressed={on}
                    aria-label={`${h.title}, ${WEEKDAYS[d]}`}
                    onClick={() => save({ ...h, days })}
                  >
                    {WEEKDAYS[d][0].toUpperCase()}
                  </button>
                )
              })}
            </div>
            {bin(h.id, h.title)}
          </div>
        ))}
        <Add label="New habit" placeholder="Add a habit: stretch 10 min" add={addHabit}>
          <button className="btn2 plusb" aria-label="Add habit">
            <I of={Plus} />
          </button>
        </Add>
        <div style={{ marginTop: 12 }}>
          <Starters />
        </div>
      </Card>
      <div className="span5 stackc">
        <Card label="My streaks">
          <Head icon={Flame} title="My streaks" right="Days since" />
          {own(p, 'streak', me.id).map((x) => {
            const days = between(x.since, today)
            return (
              <div key={x.id} className="setrow">
                <span className="grow name">
                  {x.title}
                  <small>{days ? count(days, 'day') : 'Starts today'}</small>
                </span>
                <button
                  className="btn2"
                  onClick={() =>
                    tell(
                      'Day one again. That is fine.',
                      undoable(() => save({ ...x, since: today })),
                    )
                  }
                >
                  Start again
                </button>
                {bin(x.id, x.title)}
              </div>
            )
          })}
          <Add
            label="New streak"
            placeholder="Something you are giving up"
            add={(title) => create<Streak>({ kind: 'streak', owner: me.id, title, since: today })}
          >
            <button className="btn2 plusb" aria-label="Add streak">
              <I of={Plus} />
            </button>
          </Add>
        </Card>
        <Card label="Reminders">
          <Head icon={Bell} title="Reminders" />
          <div>
            <div className="setrow">
              <span className="grow name">
                Remind me before a plan
                <small>For new plans. You can change it on each one.</small>
              </span>
              <select
                className="field"
                style={{ width: 'auto' }}
                aria-label="Remind me before a plan"
                value={s.remind}
                onChange={(e) => setMe(p, { remind: Number(e.target.value) })}
              >
                {REMINDERS.map(([n, words]) => (
                  <option key={n} value={n}>
                    {words}
                  </option>
                ))}
              </select>
            </div>
            <div className="setrow">
              <span className="grow name">Tell me when {other.name} shares a plan</span>
              <Switch
                on={s.tell}
                label={`Tell me when ${other.name} shares a plan`}
                flip={() => setMe(p, { tell: !s.tell })}
              />
            </div>
            {practice ? <Practice /> : <Device />}
          </div>
        </Card>
      </div>
    </>
  )
}

/* In the demo, who you are belongs to this window, so two windows can be two people. */
function Practice() {
  const { me, other } = useTrellis()
  async function change(what: 'swap' | 'reset') {
    await flush()
    const household = await import('./practice')
    household[what]()
    location.reload()
  }
  return (
    <div className="setrow">
      <span className="grow name">
        You are {me.name}
        <small>A made-up household, kept in this browser.</small>
      </span>
      <button className="btn2" onClick={() => change('swap')}>
        Be {other.name}
      </button>
      <button
        className="btn2"
        onClick={() => {
          if (confirm('Clear your changes and bring back the made-up planner?')) change('reset')
        }}
      >
        Start again
      </button>
    </div>
  )
}

function Device() {
  const { tell } = useTrellis()
  const [on, setOn] = useState<boolean>()
  useEffect(() => {
    listening().then(setOn, () => setOn(false))
  }, [])
  async function attempt(task: () => Promise<void>) {
    try {
      await task()
    } catch (e) {
      tell((e as Error).message)
    }
  }
  async function toggle() {
    if (on) {
      await stop()
      localStorage.quiet = '1'
    } else {
      await start()
      localStorage.removeItem('quiet')
    }
    setOn(!on)
  }
  return (
    <>
      <div className="setrow">
        <span className="grow name">
          Notifications on this device
          {!canNotify && (
            <small>On an iPhone, open Trellis in Safari, tap Share, then Add to Home Screen.</small>
          )}
        </span>
        {canNotify && (
          <Switch on={!!on} label="Notifications on this device" flip={() => attempt(toggle)} />
        )}
      </div>
      <div className="setrow">
        <span className="grow name">
          Signed in
          <small>The same email and password as Tandem and Lantern.</small>
        </span>
        <button
          className="btn2"
          onClick={() =>
            attempt(async () => {
              await flush()
              await signOut()
            })
          }
        >
          Sign out
        </button>
      </div>
    </>
  )
}
