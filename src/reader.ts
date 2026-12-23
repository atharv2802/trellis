import { iso, MONTHS, plus, toDate, weekday, WEEKDAYS } from './dates.ts'

export type Place = 'My planner' | 'Both planners' | 'The list' | 'Log it' | 'Tandem' | 'Lantern'
export type Measure = 'water' | 'pages' | 'move' | 'sleep'
export interface Line {
  text: string
  title: string
  to: Place
  date: string // empty when it has no day
  t: number | null
  dur: number
  rep: number[]
  log?: [Measure, number]
}

const names = 'mon|tue|wed|thu|fri|sat|sun'
const capital = (s: string) => s && s[0].toUpperCase() + s.slice(1)
const unique = <T>(list: T[]) => [...new Set(list)]

/* Reads "dentist tue 4pm" or "gym every mon wed fri 7am". The rules are simple on purpose, and
   every line is shown to the person before it is saved. */
export function read(text: string, today: string, other: string): Line {
  text = text.trim()
  const line: Line = {
    text,
    title: capital(text),
    to: 'The list',
    date: '',
    t: null,
    dur: 30,
    rep: [],
  }

  const logged = text.match(
    /^(?:(?:drank|drink)\s+(\d+)\s+(?:glass(?:es)?|cups?)\b.*|read\s+(\d+)\s*pages?|(?:walked|ran|moved)\s+(?:for\s+)?(\d+)\s*min\w*|slept\s+(?:for\s+)?(\d+(?:\.\d+)?)\s*h\w*)$/i,
  )
  if (logged) {
    const i = logged.slice(1).findIndex(Boolean)
    const what = (['water', 'pages', 'move', 'sleep'] as const)[i]
    return { ...line, to: 'Log it', log: [what, Number(logged[i + 1])] }
  }
  if (/\b(paid|spent)\b/i.test(text) && /\d/.test(text)) return { ...line, to: 'Tandem' }

  let rest = ` ${text} `
  const take = (pattern: RegExp, use: (m: RegExpMatchArray) => void) => {
    const m = rest.match(pattern)
    if (!m) return
    rest = rest.replace(m[0], ' ')
    use(m)
  }
  const next = (days: number[]) => {
    let day = today
    while (!days.includes(weekday(day))) day = plus(day, 1)
    return day
  }
  take(/\s(?:every\s+day|daily)\b/i, () => (line.rep = [1, 2, 3, 4, 5, 6, 0]))
  take(/\s(?:every\s+weekday|(?:on\s+)?weekdays)\b/i, () => (line.rep = [1, 2, 3, 4, 5]))
  take(
    new RegExp(`\\severy\\s+((?:(?:${names})[a-z]*(?:\\s*,\\s*|\\s+and\\s+|\\s+|$))+)`, 'i'),
    (m) => {
      const days = m[1].toLowerCase().match(new RegExp(names, 'g'))!
      line.rep = unique(days.map((d) => WEEKDAYS.indexOf(d)))
      rest += ' '
    },
  )
  if (line.rep.length) line.date = next(line.rep)
  take(/\sfor\s+(\d+(?:\.\d+)?)\s*(min|m|hours?|hrs?|h)[a-z]*\b/i, (m) => {
    const minutes = Number(m[1]) * (m[2][0].toLowerCase() === 'h' ? 60 : 1)
    line.dur = Math.min(1440, Math.max(5, Math.round(minutes)))
  })
  take(/\s(?:at\s+)?(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))?\s*(am|pm)\b/i, (m) => {
    const noon = m[3].toLowerCase() === 'pm' ? 12 : 0
    line.t = ((Number(m[1]) % 12) + noon) * 60 + Number(m[2] ?? 0)
  })
  if (line.t === null)
    take(/\s(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/, (m) => {
      line.t = Number(m[1]) * 60 + Number(m[2])
    })
  take(/\s(?:on\s+)?(today|tonight)\b/i, () => (line.date = today))
  take(/\s(tomorrow|tmrw)\b/i, () => (line.date = plus(today, 1)))
  const months = MONTHS.join('|')
  const on = (day: number, month: string) => {
    const at = (year: number) => new Date(year, MONTHS.indexOf(month.toLowerCase()), day)
    const year = toDate(today).getFullYear()
    line.date = iso(at(iso(at(year)) < today ? year + 1 : year))
  }
  const month = `(${months})(?:uary|ruary|ch|il|e|y|ust|t|tember|ober|ember)?`
  take(new RegExp(`\\s(?:on\\s+)?${month}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i'), (m) =>
    on(Number(m[2]), m[1]),
  )
  take(new RegExp(`\\s(?:on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+${month}\\b`, 'i'), (m) =>
    on(Number(m[1]), m[2]),
  )
  if (!line.date)
    take(
      new RegExp(
        `\\s(?:on\\s+)?(next\\s+)?(${names})(?:day|sday|nesday|r|rs|rsday|urday|s)?\\b`,
        'i',
      ),
      (m) => {
        const day = next([WEEKDAYS.indexOf(m[2].toLowerCase())])
        line.date = m[1] && day === today ? plus(day, 7) : day
      },
    )

  line.title = capital(rest.replace(/\s+/g, ' ').trim()) || line.title
  if (line.date || line.t !== null) {
    line.date ||= today
    const both = new RegExp(`\\b(with ${other}|together|we|us)\\b`, 'i').test(text)
    return { ...line, to: both ? 'Both planners' : 'My planner' }
  }
  if (/^(try|watch|visit)\s/i.test(line.title))
    return { ...line, to: 'Lantern', title: capital(line.title.replace(/^(try|visit)\s+/i, '')) }
  return line
}
