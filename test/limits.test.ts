import { describe, expect, it } from 'vitest'
import { classify, parseResetTime } from '../src/shared/limits'

const now = new Date(2026, 11, 29, 14, 0) // a Tuesday, 2 pm
const at = (text: string, n = now): string | undefined => { const t = parseResetTime(text, n); return t === undefined ? undefined : new Date(t).toString().slice(0, 21) }

describe('what Claude Code’s messages mean', () => {
  it.each([
    'You\'ve hit your session limit · resets 3:45pm', 'You\'ve hit your weekly limit · resets Mon 12:00am', 'You\'ve hit your Opus limit · resets 3:45pm',
    'You\'ve hit your Sonnet limit · resets 3:45pm', 'You\'ve hit your monthly spend limit · your session limit resets 3:45pm', 'You\'ve hit your team\'s shared budget · ask your admin',
    'You\'ve reached your Fable limit for this week', 'Claude usage limit reached. Your limit will reset at 5pm', '5-hour limit reached · resets 9pm', 'You\'re out of extra usage'
  ])('waits: %s', (text) => expect(classify(text).kind).toBe('limit'))
  it.each(['Not logged in · Please run /login', 'Login expired · Please run /login', 'Failed to authenticate: OAuth session expired and could not be refreshed', 'OAuth token revoked · Please run /login', 'Authentication required · Sign in again to continue'])(
    'asks her to sign in: %s', (text) => expect(classify(text).kind).toBe('auth'))
  it.each(['Unable to connect to API. Check your internet connection', 'API Error: 529 Overloaded', 'File not found: page-1.jpg'])(
    'is an ordinary failure: %s', (text) => expect(classify(text).kind).toBe('error'))
})

describe('when it carries on', () => {
  it('reads a time today, or tomorrow when it has passed', () => {
    expect(at('resets 3:45pm')).toBe('Tue Dec 29 2026 15:45')
    expect(at('will reset at 9am')).toBe('Wed Dec 30 2026 09:00')
    expect(at('resets 11pm (Asia/Calcutta)')).toBe('Tue Dec 29 2026 23:00')
    expect(at('resets 12am')).toBe('Wed Dec 30 2026 00:00')
  })
  it('reads a weekday', () => {
    expect(at('resets Mon 12:00am')).toBe('Mon Jan 04 2027 00:00')
    expect(at('resets Tue 5pm')).toBe('Tue Dec 29 2026 17:00')
    expect(at('resets Tue 9am')).toBe('Tue Jan 05 2027 09:00')
  })
  it('reads a date', () => {
    expect(at('resets Jan 1')).toBe('Fri Jan 01 2027 00:00')
    expect(at('resets Dec 31, 9am')).toBe('Thu Dec 31 2026 09:00')
  })
  it('tries again soon when the time has only just passed', () => {
    expect(at('resets 3:45pm', new Date(2026, 11, 29, 15, 45, 3))).toBe('Tue Dec 29 2026 15:47')
  })
  it('gives nothing when no time is named', () => {
    expect(at('resets in 3 hours')).toBeUndefined()
    expect(at('You\'ve hit your monthly spend limit')).toBeUndefined()
  })
})
