import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Plan } from './data'
import { count, dayName, long, mondayOf, plus, repeats, week, weekday } from './dates'
import { dayOf, flowers, freeEvenings, isOpen, listOf, on, settings, topOf } from './planner'
import { Avatar, Duo, I, useTrellis, type Draft } from './shared'
import { create, drop, log, save, undoable } from './store'
import { addTodo, toggle } from './Today'
import { change } from './Week'

/* A panel over the page. A tap beside it, or Escape, closes it. */
export function Sheet({
  label,
  close,
  children,
}: {
  label: string
  close: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current!.showModal(), [])
  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onClose={close}
      onClick={(e) => e.target === dialog.current && close()}
    >
      {children}
    </dialog>
  )
}
export const REMINDERS: [number, string][] = [
  [0, 'No'],
  [15, '15 min before'],
  [30, '30 min before'],
  [60, '1 h before'],
]
const EVERY = [1, 2, 3, 4, 5, 6, 0]

/* Adds a plan, or changes one. */
export function PlanSheet({ draft, close }: { draft: Draft; close: () => void }) {
  const { p, me, other, today, show, tell, setFresh } = useTrellis()
  const old = p.items.find((i): i is Plan => i.id === draft.id && i.kind === 'plan')
  const day = draft.date ?? today
  const time = (t: number) =>
    [Math.floor(t / 60), t % 60].map((n) => String(n).padStart(2, '0')).join(':')
  const own = repeats(draft.rep ?? [])
  const lengths = [...new Set([15, 30, 45, 60, 90, 120, 180, draft.dur || 60])].sort(
    (a, b) => a - b,
  )
  const remind = draft.remind ?? settings(p, me.id).remind
  const [scope, setScope] = useState<'one' | 'all'>('one')

  function submit(form: FormData) {
    const text = (name: string) => String(form.get(name) ?? '')
    const title = text('title').trim()
    const date = text('date')
    if (!title || !date) return
    const [h, m] = text('time').split(':').map(Number)
    const t = text('time') ? h * 60 + m : null
    const rule = text('rep')
    const rep = {
      [own]: draft.rep ?? [],
      '': [],
      'Every day': EVERY,
      Weekdays: [1, 2, 3, 4, 5],
      weekly: [weekday(date)],
    }[rule]!
    const part = {
      ...{ title, date, t, dur: Number(text('dur')), rep },
      remind: t === null ? 0 : Number(text('remind')),
      owner: form.get('both') ? null : me.id,
    }
    let saved = ''
    const undo = undoable(() => {
      if (!old) {
        saved = create<Plan>({ kind: 'plan', done: [], skip: [], ...part }).id
        if (draft.todo) drop(draft.todo.id)
      } else if (old.rep.length && scope === 'one')
        saved = change(old, day, { ...part, rep: [] }).id
      else {
        // The first day of a repeating plan stays, whichever of its days was opened.
        save({ ...old, ...part, date: old.rep.length ? old.date : date })
        saved = old.id
      }
    })
    setFresh(saved)
    show(date)
    close()
    const on = dayName(date).replace('Today', 'today')
    tell(part.owner ? `Saved for ${on}.` : `In both planners, ${on}.`, undo)
  }
  function remove() {
    tell(
      `${old!.title} deleted.`,
      undoable(() => {
        if (old!.rep.length && scope === 'one') save({ ...old!, skip: [...old!.skip, day] })
        else drop(old!.id)
      }),
    )
    close()
  }
  return (
    <Sheet label={old ? 'Change this plan' : 'Add a plan'} close={close}>
      <div className="ch" style={{ margin: 0 }}>
        <h2 style={{ fontSize: 21 }}>{old ? 'Change this plan' : 'Add a plan'}</h2>
        <button className="round" style={{ marginLeft: 'auto' }} aria-label="Close" onClick={close}>
          <I of={X} />
        </button>
      </div>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          submit(new FormData(e.currentTarget))
        }}
      >
        <label className="full">
          What
          <input
            className="field"
            name="title"
            required
            maxLength={120}
            autoComplete="off"
            defaultValue={draft.title}
            placeholder="Dinner by the lake"
          />
        </label>
        <label>
          Day
          <input
            className="field"
            type="date"
            name="date"
            required
            min="2000-01-01"
            max="2099-12-31"
            defaultValue={day}
            disabled={!!old?.rep.length && scope === 'all'}
          />
          {old && old.rep.length > 0 && scope === 'all' && (
            <input type="hidden" name="date" value={day} />
          )}
        </label>
        <label>
          Time
          <input
            className="field"
            type="time"
            name="time"
            defaultValue={draft.t != null ? time(draft.t) : old || draft.t === null ? '' : '19:00'}
          />
        </label>
        <label>
          How long
          <select className="field" name="dur" defaultValue={draft.dur || 60}>
            {lengths.map((n) => (
              <option key={n} value={n}>
                {long(n)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Remind me
          <select className="field" name="remind" defaultValue={remind}>
            {REMINDERS.map(([n, words]) => (
              <option key={n} value={n}>
                {words}
              </option>
            ))}
          </select>
        </label>
        {!(old?.rep.length && scope === 'one') && (
          <label className="full">
            Repeat
            <select className="field" name="rep" defaultValue={own}>
              {[...new Set(['', 'Every day', 'Weekdays', 'weekly', own])].map((rule) => (
                <option key={rule} value={rule}>
                  {!rule ? 'Does not repeat' : rule === 'weekly' ? 'Every week on this day' : rule}
                </option>
              ))}
            </select>
          </label>
        )}
        {old && old.rep.length > 0 && (
          <label className="full">
            Change
            <select
              className="field"
              value={scope}
              onChange={(e) => setScope(e.target.value as 'one' | 'all')}
            >
              <option value="one">Just this day</option>
              <option value="all">Every {old.title}</option>
            </select>
          </label>
        )}
        <label className="share">
          <input type="checkbox" name="both" defaultChecked={draft.owner === null} />
          <span className="grow">
            Share with {other.name}
            <small>It shows in both planners, and either of you can change it.</small>
          </span>
          <Duo />
        </label>
        <button className="btn">{old ? 'Save' : 'Add it'}</button>
        {old && (
          <div className="full" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <button
              type="button"
              className="quiet"
              onClick={() => {
                toggle(p, old.id, day)
                close()
              }}
            >
              {draft.done ? 'Mark as not done' : 'Mark as done'}
            </button>
            <button type="button" className="quiet" onClick={remove}>
              Delete
            </button>
          </div>
        )}
      </form>
    </Sheet>
  )
}

/* The Sunday review: how it went, what was good, what can wait, and what matters next. */
export function Review({ close }: { close: () => void }) {
  const { p, me, other, today, show, tell } = useTrellis()
  const [step, setStep] = useState(0)
  const [well, setWell] = useState(dayOf(p, me.id, today).well ?? '')
  const [next, setNext] = useState(['', '', ''])
  const days = week(mondayOf(today))
  const monday = plus(days[0], 7)
  const open = [...topOf(p, me.id, today), ...listOf(p, me.id, today)].filter(isOpen)
  const shared = days.flatMap((d) => on(p, d, 'both')).filter((e) => !e.owner && !e.from).length
  const theirs = days.map((d) => dayOf(p, other.id, d).well).findLast(Boolean)
  const free = freeEvenings(p, days[0], today).length
  function finish() {
    next.filter((x) => x.trim()).forEach((x) => addTodo(me.id, x.trim(), { day: monday }))
    if (well.trim()) log(today, { well: well.trim() })
    close()
    show(monday)
    tell('Week closed. Here is the next one.')
  }
  const pages: [string, ReactNode][] = [
    [
      'How the week went',
      <>
        <div className="rvtwo">
          {[me, other].map((m) => (
            <div key={m.id}>
              <Avatar of={m} />
              <b className="num">{days.reduce((n, d) => n + flowers(p, m.id, d, today), 0)}</b>
              <small>flowers this week</small>
            </div>
          ))}
        </div>
        <p>
          You shared {count(shared, 'plan')} this week
          {free > 0 && `, and ${count(free, 'evening is', 'evenings are')} still free`}.
        </p>
      </>,
    ],
    [
      'What went well?',
      <>
        <textarea
          className="field"
          aria-label="What went well"
          placeholder="One thing is enough"
          maxLength={500}
          value={well}
          onChange={(e) => setWell(e.target.value)}
        />
        {theirs && (
          <p className="herq">
            <b>{other.name} wrote</b>
            {theirs}
          </p>
        )}
      </>,
    ],
    [
      'What can wait?',
      open.length ? (
        <ul className="rows">
          {open.map((x) => (
            <li key={x.id}>
              <span className="grow name">{x.title}</span>
              <button className="btn2" onClick={() => save({ ...x, day: monday })}>
                Next week
              </button>
              <button className="btn2" onClick={() => drop(x.id)}>
                Let it go
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>Nothing left over. Lovely.</p>
      ),
    ],
    [
      'What matters next week?',
      <>
        {['The big one', 'Something for you', 'Something for the two of you'].map((hint, i) => (
          <input
            key={hint}
            className="field"
            aria-label={'Thing ' + (i + 1)}
            placeholder={hint}
            maxLength={120}
            value={next[i]}
            onChange={(e) => setNext(next.map((x, n) => (n === i ? e.target.value : x)))}
          />
        ))}
        <p className="note">These become your Top 3 on Monday.</p>
      </>,
    ],
  ]
  return (
    <Sheet label="Sunday review" close={close}>
      <div className="rvbar">
        {pages.map(([title], i) => (
          <i key={title} className={i <= step ? 'on' : ''} />
        ))}
      </div>
      <div className="rv">
        <h2>{pages[step][0]}</h2>
        {pages[step][1]}
        <div className="rvfoot">
          <button className="quiet" onClick={() => (step ? setStep(step - 1) : close())}>
            {step ? 'Back' : 'Not now'}
          </button>
          <button className="btn" onClick={() => (step < 3 ? setStep(step + 1) : finish())}>
            {step < 3 ? 'Next' : 'Close the week'}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
