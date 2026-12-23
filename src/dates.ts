/* Days are "2026-12-23" and times are minutes since midnight, both in India, as in the database. */
const zone = 'Asia/Kolkata'
export const today = (at = new Date()) => at.toLocaleDateString('en-CA', { timeZone: zone })
export function minutes() {
  const clock = new Date().toLocaleTimeString('en-GB', { timeZone: zone, hour12: false })
  const [h, m] = clock.split(':').map(Number)
  return h * 60 + m
}
export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
export const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')

export const toDate = (day: string) => new Date(day + 'T00:00')
export const iso = (d: Date) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
export function plus(day: string, days: number) {
  const d = toDate(day)
  d.setDate(d.getDate() + days)
  return iso(d)
}
export const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
export const weekday = (day: string) => toDate(day).getDay()
export const mondayOf = (day: string) => plus(day, -((weekday(day) + 6) % 7))
export const week = (monday: string) => Array.from({ length: 7 }, (_, i) => plus(monday, i))
export const monthEnd = (day: string) => {
  const d = toDate(day)
  return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

export const format = (day: string, options: Intl.DateTimeFormatOptions, locale = 'en-GB') =>
  toDate(day).toLocaleDateString(locale, options)
export const dayName = (day: string) =>
  day === today() ? 'Today' : format(day, { weekday: 'short', day: 'numeric', month: 'short' })
/* 4pm, 9:30am */
export function clock(t: number) {
  const h = Math.floor(t / 60) % 24
  const m = t % 60
  return (h % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm')
}
/* 1 h 30 min */
export const long = (minutes: number) =>
  [
    minutes >= 60 && Math.floor(minutes / 60) + ' h',
    (minutes % 60 || !minutes) && (minutes % 60) + ' min',
  ]
    .filter(Boolean)
    .join(' ')
/* Which days a plan or a habit repeats on. */
export function repeats(days: number[]) {
  if (!days.length) return ''
  if (days.length === 7) return 'Every day'
  if (days.length === 5 && !days.includes(0) && !days.includes(6)) return 'Weekdays'
  return [1, 2, 3, 4, 5, 6, 0]
    .filter((d) => days.includes(d))
    .map((d) => WEEKDAYS[d][0].toUpperCase() + WEEKDAYS[d].slice(1))
    .join(', ')
}
export const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`
