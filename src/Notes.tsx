import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  Heart,
  NotebookPen,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UsersRound,
} from 'lucide-react'
import type { Note } from './data'
import { dayName, format, monthEnd, plus, toDate, weekday } from './dates'
import { dayOf, seen } from './planner'
import { read } from './reader'
import {
  canChange,
  Card,
  Duo,
  Faces,
  Head,
  I,
  MOODS,
  Pick,
  useNarrow,
  useTrellis,
  Whose,
} from './shared'
import { create, drop, log, save, undoable } from './store'

export type NotesTab = 'Notes' | 'Journal'
export function NotesHero({ tab, set }: { tab: NotesTab; set: (tab: NotesTab) => void }) {
  const { mine } = useTrellis()
  return (
    <div className="hero">
      <h1 className="bigword">{tab}</h1>
      <p className="next" style={{ marginTop: 2 }}>
        {tab === 'Journal'
          ? 'A line a day, and how it felt.'
          : mine
            ? 'For anything that is not a plan yet.'
            : 'You can read all of these, and change the shared ones.'}
      </p>
      <div className="herorow">
        <Whose />
        <Pick
          className="vw"
          label="Notes or journal"
          value={tab}
          options={['Notes', 'Journal']}
          choose={set}
        />
      </div>
    </div>
  )
}

export function Notes() {
  const { p, me, other, who, mine, today, sort, tell } = useTrellis()
  const narrow = useNarrow()
  const [find, setFind] = useState('')
  const all = seen(p, 'note', who.id)
    .filter((n) => (n.title + ' ' + n.body).toLowerCase().includes(find.trim().toLowerCase()))
    .sort((a, b) => Number(b.pin) - Number(a.pin) || b.changed.localeCompare(a.changed))
  // A computer shows the first note next to the list. A phone shows one of the two.
  const [picked, setPicked] = useState('')
  const note = seen(p, 'note', who.id).find((n) => n.id === picked) ?? (narrow ? undefined : all[0])
  const can = !!note && canChange(note, me)
  const title = useRef<HTMLInputElement>(null)
  const write = (part: Partial<Note>) => {
    setPicked(note!.id) // it may move in the list, and stays open
    save({ ...note!, ...part, changed: today })
  }
  function open(id: string) {
    setPicked(id)
    if (narrow) scrollTo(0, 0)
  }
  return (
    <>
      <Card className={'span4 nlist ' + (narrow && note ? 'shut' : '')} label="All notes">
        <Head icon={NotebookPen} title={mine ? 'All notes' : `${other.name}’s notes`}>
          {mine && (
            <button
              className="btn2"
              onClick={() => {
                const empty = { title: '', body: '', pin: false, changed: today }
                setFind('')
                open(create<Note>({ kind: 'note', owner: me.id, ...empty }).id)
                setTimeout(() => title.current?.focus())
              }}
            >
              <I of={Plus} />
              New
            </button>
          )}
        </Head>
        <div className="search">
          <I of={Search} />
          <input
            className="field"
            type="search"
            aria-label="Search notes"
            placeholder="Search"
            value={find}
            onChange={(e) => setFind(e.target.value)}
          />
        </div>
        <div>
          {all.map((n) => (
            <button
              key={n.id}
              className={'nitem ' + (n === note ? 'on' : '')}
              onClick={() => open(n.id)}
            >
              <b>
                {n.pin && <I of={Pin} />}
                {n.title || 'New note'}
                {!n.owner && <Duo />}
              </b>
              <small>
                {dayName(n.changed)} · {n.body.trim().split('\n')[0] || 'Nothing written yet'}
              </small>
            </button>
          ))}
          {!all.length && (
            <p className="note" style={{ padding: '14px 2px' }}>
              {find ? 'No note has that in it.' : 'No notes yet.'}
            </p>
          )}
        </div>
      </Card>
      <Card className={'span8 editor ' + (narrow && !note ? 'shut' : '')} label="Note">
        {!note ? (
          <p className="note" style={{ margin: 'auto' }}>
            Pick a note to read it.
          </p>
        ) : (
          <>
            <div className="bar2">
              <button className="btn2 back" onClick={() => open('')}>
                All notes
              </button>
              {can ? (
                <>
                  <button
                    className={'btn2 ' + (note.owner ? '' : 'on')}
                    aria-pressed={!note.owner}
                    onClick={() => {
                      write({ owner: note.owner ? null : me.id })
                      tell(
                        note.owner
                          ? `${other.name} can now read and change this.`
                          : `${other.name} can still read this, but not change it.`,
                      )
                    }}
                  >
                    <I of={UsersRound} />
                    {note.owner ? `Share with ${other.name}` : 'Shared'}
                  </button>
                  <button
                    className={'btn2 ' + (note.pin ? 'on' : '')}
                    aria-pressed={note.pin}
                    onClick={() => write({ pin: !note.pin })}
                  >
                    <I of={Pin} />
                    {note.pin ? 'Pinned' : 'Pin'}
                  </button>
                  <button
                    className="btn2 sp"
                    onClick={() => {
                      const lines = note.body.split('\n').filter((l) => l.trim())
                      if (!lines.length) return tell('Write something first, one thing per line.')
                      sort(
                        lines.join('\n'),
                        lines.map((l) => read(l, today, other.name)),
                      )
                    }}
                  >
                    <I of={Sparkles} />
                    Turn into plans
                  </button>
                  <button
                    className="round"
                    aria-label="Delete note"
                    onClick={() => {
                      const undo = undoable(() => drop(note.id))
                      setPicked('')
                      tell('Note deleted.', undo)
                    }}
                  >
                    <I of={Trash2} />
                  </button>
                </>
              ) : (
                <span className="note">{other.name}’s note, so you can only read it</span>
              )}
            </div>
            <input
              ref={title}
              className="ntitle"
              aria-label="Title"
              placeholder="Title"
              maxLength={120}
              readOnly={!can}
              value={note.title}
              onChange={(e) => write({ title: e.target.value })}
            />
            <textarea
              className="nbody"
              aria-label="Note"
              placeholder="Write anything"
              maxLength={12000}
              readOnly={!can}
              value={note.body}
              onChange={(e) => write({ body: e.target.value })}
            />
          </>
        )}
      </Card>
    </>
  )
}

const hints = ['Something small', 'Someone kind', 'Something you did']
export function Journal() {
  const { p, other, who, mine, today } = useTrellis()
  const [day, setDay] = useState(today)
  const { mood, line = '', good = ['', '', ''] } = dayOf(p, who.id, day)
  const first = day.slice(0, 8) + '01'
  useEffect(() => setDay(today), [who.id])
  return (
    <>
      <Card className="span7" label="Diary">
        <div className="jnav">
          <h2>
            {day === today && 'Today, '}
            {format(day, { weekday: 'long', day: 'numeric', month: 'long' })}
          </h2>
          <button className="btn2 l" aria-label="Day before" onClick={() => setDay(plus(day, -1))}>
            <I of={ArrowRight} />
          </button>
          <button
            className="btn2"
            aria-label="Day after"
            disabled={day >= today}
            onClick={() => setDay(plus(day, 1))}
          >
            <I of={ArrowRight} />
          </button>
        </div>
        <Faces value={mood} choose={mine && ((n) => log(day, { mood: n }))} />
        <textarea
          className="nbody jbody"
          aria-label="Diary"
          placeholder={mine ? 'One line is plenty.' : 'Nothing written this day.'}
          maxLength={6000}
          readOnly={!mine}
          value={line}
          onChange={(e) => log(day, { line: e.target.value })}
        />
        <p className="note" style={{ marginTop: 10 }}>
          This is the same line you see on Today. {other.name} can read it, and you can read{' '}
          {other.name}’s.
        </p>
      </Card>
      <div className="span5 stackc">
        <Card label="Three good things">
          <Head icon={Heart} title="Three good things" />
          {hints.map((hint, i) => (
            <div key={hint} className="good">
              {mine ? (
                <input
                  aria-label={'Good thing ' + (i + 1)}
                  placeholder={hint}
                  maxLength={200}
                  value={good[i]}
                  onChange={(e) =>
                    log(day, { good: good.map((g, n) => (n === i ? e.target.value : g)) })
                  }
                />
              ) : (
                <p>{good[i] || <span className="note">Nothing here</span>}</p>
              )}
            </div>
          ))}
        </Card>
        <Card label="Month in moods">
          <Head icon={CalendarDays} title={format(day, { month: 'long' }) + ' in moods'}>
            <div className="pick">
              <button
                aria-label="Month before"
                className="l"
                onClick={() => setDay(plus(first, -1))}
              >
                <I of={ArrowRight} />
              </button>
              <button
                aria-label="Month after"
                disabled={monthEnd(day) >= today}
                onClick={() => {
                  const end = monthEnd(plus(monthEnd(day), 1))
                  setDay(end < today ? end : today)
                }}
              >
                <I of={ArrowRight} />
              </button>
            </div>
          </Head>
          <div className="moods">
            {Array.from({ length: (weekday(first) + 6) % 7 }, (_, i) => (
              <span key={i} />
            ))}
            {Array.from({ length: toDate(monthEnd(day)).getDate() }, (_, i) => {
              const d = plus(first, i)
              const m = dayOf(p, who.id, d).mood
              const felt = m === undefined ? undefined : MOODS[m]
              return (
                <button
                  key={d}
                  className={`${felt ? 'has' : ''} ${d === day ? 'sel' : ''}`}
                  style={{ background: felt?.[1] }}
                  disabled={d > today}
                  aria-label={dayName(d) + (felt ? ', ' + felt[0] : '')}
                  onClick={() => setDay(d)}
                >
                  {i + 1}
                </button>
              )
            })}
          </div>
        </Card>
      </div>
    </>
  )
}
