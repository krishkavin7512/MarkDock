/** What Claude Code's error texts mean. Its own list: https://code.claude.com/docs/en/errors */

const AUTH = /failed to authenticate|not logged in|login expired|please run .*login|claude (auth )?login|invalid api key|oauth token|authentication required|time limit and cannot be renewed/i
// "You've hit your session limit", "… your weekly limit", "… your Opus limit", "… your team's shared budget"
const LIMIT = /usage limit|limit reached|rate limit|out of (extra )?usage|(5-hour|session|weekly) limit|(hit|reached) your [^·.\n]{0,40}(limit|budget)/i

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const RESET = /resets?\s*(?:at\s+|on\s+)?(?:(sun|mon|tue|wed|thu|fri|sat)[a-z]*,?\s+|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})\b,?\s*(?:at\s+)?)?(?:(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b)?/i

/** "resets 4:30pm", "reset at 5pm", "resets Mon 12:00am", "resets Dec 1", "resets 11am (Asia/Calcutta)" -> the next such time. */
export function parseResetTime(text: string, now = new Date()): number | undefined {
  const m = RESET.exec(text)
  if (!m || (m[3] === undefined && m[4] === undefined)) return undefined
  const [, day, month, date, hour, minute, half] = m
  let h = Number(hour ?? 0)
  if (half) h = (h % 12) + (half.toLowerCase() === 'pm' ? 12 : 0)
  const t = new Date(now)
  t.setHours(h, Number(minute ?? 0), 0, 0)
  if (day) t.setDate(t.getDate() + ((DAYS.indexOf(day.toLowerCase()) - t.getDay() + 7) % 7))
  if (month) t.setMonth(MONTHS.indexOf(month.toLowerCase()), Number(date))
  const late = now.getTime() - t.getTime()
  if (late < 0) return t.getTime()
  // Just past it, and Claude still says no: the two clocks differ a little. Not tomorrow.
  if (late < 10 * 60_000) return now.getTime() + 2 * 60_000
  if (month) t.setFullYear(t.getFullYear() + 1)
  else t.setDate(t.getDate() + (day ? 7 : 1))
  return t.getTime()
}

export function classify(text: string): { kind: 'auth' | 'limit' | 'error'; resetAt?: number } {
  if (AUTH.test(text)) return { kind: 'auth' }
  if (LIMIT.test(text)) return { kind: 'limit', resetAt: parseResetTime(text) }
  return { kind: 'error' }
}

/** "3:45 pm", or "Mon 4 Jan, 12:00 am" when it isn't today. */
export function resumeClock(t: number, now = new Date()): string {
  const time: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }
  const at = new Date(t)
  return at.toDateString() === now.toDateString() ? at.toLocaleTimeString([], time) : at.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', ...time })
}
