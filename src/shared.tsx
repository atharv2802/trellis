import {
  createContext,
  useContext,
  useEffect,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import {
  BookOpen,
  Check,
  Droplet,
  Footprints,
  Heart,
  Languages,
  MoonStar,
  PencilLine,
  Smartphone,
  Sprout,
  Wind,
  type LucideIcon,
} from 'lucide-react'
import type { App, Item, Member, Todo } from './data'
import type { Line } from './reader'
import type { Entry, View } from './planner'
import type { Planner } from './store'

export type Page = 'Today' | 'Week' | 'Focus' | 'Year' | 'Notes' | 'Me'
export type Draft = Partial<Entry> & { todo?: Todo }
export interface Trellis {
  p: Planner
  me: Member
  other: Member
  view: View
  who: Member // whose planner is open
  mine: boolean
  today: string
  now: number // minutes since midnight
  year: number // the one being planned
  page: Page
  fresh: string // the plan that was just added or moved
  go: (page: Page) => void
  setView: (view: View) => void
  /* Bring a day into the calendar. */
  show: (day: string) => void
  edit: (draft: Draft) => void
  tell: (message: string, undo?: () => void) => void
  setFresh: (id: string) => void
  sort: (text: string, lines: Line[]) => void
}
export const Context = createContext<Trellis>(null!)
export const useTrellis = () => useContext(Context)

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/* A new page is there at once, and its parts rise into place one after another. */
export function arrive(parts: Iterable<Element>) {
  if (still()) return
  ;[...parts].forEach((part, i) =>
    part.animate([{ opacity: 0, transform: 'translateY(18px)' }, {}], {
      duration: 420,
      delay: Math.min(i, 6) * 50,
      easing: 'cubic-bezier(.2,.8,.2,1)',
      fill: 'backwards',
    }),
  )
}
export const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties
const phone = matchMedia('(max-width: 690px)')
export function useNarrow() {
  const [narrow, setNarrow] = useState(phone.matches)
  useEffect(() => {
    const look = () => setNarrow(phone.matches)
    phone.addEventListener('change', look)
    return () => phone.removeEventListener('change', look)
  }, [])
  return narrow
}

export const I = ({ of: Icon }: { of: LucideIcon }) => <Icon className="i" aria-hidden />
export const Logo = ({ of }: { of: 'Trellis' | App }) => (
  <img className="logo" src={`/${of.toLowerCase()}.svg`} alt="" />
)

export const Avatar = ({ of: { name, color } }: { of: Member }) => (
  <span title={name} className={'av ' + color}>
    <svg viewBox="0 0 30 18" aria-hidden>
      <path
        d={
          color === 'luna'
            ? 'M7 20C1 12 0 1 5 0s7 9 8 18ZM17 18C17 8 20-1 25 0s4 12-2 20Z'
            : 'M14 20q-1-5 0-9C7 12 3 8 2 3c7-1 11 1 13 6C17 2 22 0 29 1c-1 7-6 11-13 10q-1 5 0 9Z'
        }
      />
    </svg>
    {name[0].toUpperCase()}
  </span>
)
export function Duo() {
  const { p } = useTrellis()
  return (
    <span className="duo s">
      {p.members.map((m) => (
        <Avatar key={m.id} of={m} />
      ))}
    </span>
  )
}

/* Without an action it only shows whether something is done. */
export const Tick = ({
  on,
  label,
  toggle,
}: {
  on: boolean
  label: string
  toggle?: false | (() => void)
}) =>
  toggle ? (
    <button
      className={'tick ' + (on ? 'on' : '')}
      aria-pressed={on}
      aria-label={label}
      onClick={toggle}
    >
      <I of={Check} />
    </button>
  ) : (
    <span className={'tick ' + (on ? 'on' : '')} role="img" aria-label={on ? 'Done' : 'Not done'}>
      <I of={Check} />
    </span>
  )

export const Head = ({
  icon,
  title,
  right,
  children,
}: {
  icon: LucideIcon
  title: ReactNode
  right?: ReactNode
  children?: ReactNode
}) => (
  <div className="ch">
    <I of={icon} />
    <h2>{title}</h2>
    {right && <small>{right}</small>}
    {children}
  </div>
)
export const Card = ({
  area,
  className = '',
  label,
  children,
}: {
  area?: string
  className?: string
  label: string
  children: ReactNode
}) => (
  <section className={'card ' + className} style={{ gridArea: area }} aria-label={label}>
    {children}
  </section>
)

/* A few choices side by side. */
export const Pick = <T extends string | number>({
  className = 'pick',
  label,
  value,
  options,
  choose,
}: {
  className?: string
  label: string
  value: T
  options: readonly (readonly [T, ReactNode] | T)[]
  choose: (value: T) => void
}) => (
  <div className={className} role="group" aria-label={label}>
    {options.map((option) => {
      const [id, text] = (Array.isArray(option) ? option : [option, option]) as [T, ReactNode]
      return (
        <button
          key={id}
          className={id === value ? 'on' : ''}
          aria-pressed={id === value}
          onClick={() => choose(id)}
        >
          {text}
        </button>
      )
    })}
  </div>
)
/* Mine, or the other person's. The calendar can also show both. */
export function Whose({ both }: { both?: boolean }) {
  const { p, me, view, setView, page } = useTrellis()
  const long = page === 'Today'
  return (
    <Pick
      className="whose"
      label="Whose planner"
      value={view}
      choose={setView}
      options={[
        ...[me, ...p.members.filter((m) => m !== me)].map((m): [string, ReactNode] => [
          m.id,
          <>
            <Avatar of={m} />
            {m === me ? (long ? 'My planner' : 'Mine') : m.name + (long ? '’s planner' : '’s')}
          </>,
        ]),
        ...(both
          ? [
              [
                'both',
                <>
                  <Duo />
                  Both
                </>,
              ] as [string, ReactNode],
            ]
          : []),
      ]}
    />
  )
}

/* One line to type in. The words go to "add", and the field is ready for the next one. */
export function Add({
  label,
  placeholder,
  add,
  children,
  className = 'line',
}: {
  label: string
  placeholder: string
  add: (text: string, form: FormData) => void
  children?: ReactNode
  className?: string
}) {
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault()
        const form = e.currentTarget
        const values = new FormData(form)
        const text = String(values.get('text')).trim()
        if (!text) return
        form.reset()
        form.querySelector('input')!.focus()
        add(text, values)
      }}
    >
      <input
        className="field"
        name="text"
        maxLength={120}
        autoComplete="off"
        aria-label={label}
        placeholder={placeholder}
      />
      {children}
    </form>
  )
}

/* ---------- habits and moods ---------- */
export const COLORS: Record<string, string> = {
  blue: '#6fb9e8',
  coral: '#ff9d7a',
  lilac: '#b9a2f2',
  tan: '#d9b27a',
  mint: '#7fd6ae',
  rose: '#f095b4',
  sky: '#8fb4f0',
  gold: '#f0c65a',
}
export const ICONS: Record<string, LucideIcon> = {
  water: Droplet,
  move: Footprints,
  sleep: MoonStar,
  pages: BookOpen,
  breathe: Wind,
  talk: Languages,
  phone: Smartphone,
  heart: Heart,
  pencil: PencilLine,
  sprout: Sprout,
}
/* The habits that follow a card on Today, so they never need a tick of their own. */
export const STARTERS = [
  { title: 'Drink water', color: 'blue', icon: 'water', link: 'water' },
  { title: 'Move', color: 'coral', icon: 'move', link: 'move' },
  { title: 'Sleep', color: 'lilac', icon: 'sleep', link: 'sleep' },
  { title: 'Read', color: 'tan', icon: 'pages', link: 'pages' },
  { title: 'Breathe', color: 'sky', icon: 'breathe', link: 'breathe' },
] as const

export const MOODS = [
  ['Rough', '#7f95d6', 'M15 36q6-6 12 0'],
  ['Low', '#9db5dc', 'M16 35q5-3 10 0'],
  ['Okay', '#c9c3d4', 'M16 34h10'],
  ['Good', '#ffbf8a', 'M15 32q6 5 12 0'],
  ['Great', '#ffd45e', 'M14 31q7 9 14 0'],
] as const
export function Faces({
  value,
  choose,
}: {
  value?: number
  choose?: false | ((n: number) => void)
}) {
  const face = (i: number) => {
    const [name, color, smile] = MOODS[i]
    const ry = i === 4 ? 1.2 : 2.6
    return (
      <>
        <svg viewBox="0 0 42 46" aria-hidden>
          <path
            fill="#66c069"
            d="M21 9C20 3 14 1 9 2c1 5 6 8 12 7ZM21 9c0-6 6-9 12-7-1 6-6 9-12 7Z"
          />
          <circle cx="21" cy="27" r="17" fill={color} />
          <g fill="#1e2b3a">
            <ellipse cx="15" cy="25" rx="2" ry={ry} />
            <ellipse cx="27" cy="25" rx="2" ry={ry} />
          </g>
          <path fill="none" stroke="#1e2b3a" strokeWidth="2" strokeLinecap="round" d={smile} />
        </svg>
        {name}
      </>
    )
  }
  return (
    <div className="faces" role="group" aria-label="Mood">
      {MOODS.map(([name], i) =>
        choose ? (
          <button
            key={name}
            className={value === i ? 'on' : ''}
            aria-pressed={value === i}
            onClick={() => choose(i)}
          >
            {face(i)}
          </button>
        ) : (
          <span key={name} className={value === i ? 'on' : ''}>
            {face(i)}
          </span>
        ),
      )}
    </div>
  )
}

/* ---------- flowers ---------- */
const turns = [0, 72, 144, 216, 288].map((a) => (a * Math.PI) / 180)
export const Petals = ({ r = 6, d = 7, middle = '#ffd45e' }) => (
  <>
    <g>
      {turns.map((a) => (
        <circle key={a} cx={(d * Math.cos(a)).toFixed(1)} cy={(d * Math.sin(a)).toFixed(1)} r={r} />
      ))}
    </g>
    <circle r={r * 0.75} fill={middle} />
  </>
)
export const canChange = (item: Pick<Item, 'owner'> & { from?: App }, me: Member) =>
  !item.from && (item.owner === null || item.owner === me.id)
