import type { Student } from './types'

/**
 * Matching a handwritten name ("M.V. Meenakshi", "meenakshi mv") to the class
 * list. Initials, dots and word order don't matter; small spelling slips do,
 * a little.
 */

export function normalizeName(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z\s.]/g, ' ').replace(/\./g, ' ').split(/\s+/).filter(Boolean)
}

/** A name off a script, tidied for a class list: "CHRIS JOHN  A." becomes "Chris John A". */
export function tidyName(written: string): string {
  return written.replace(/[.,]+(?=\s|$)/g, '').replace(/\s+/g, ' ').trim().split(' ')
    .map((w) => (w.length > 2 && (w === w.toUpperCase() || w === w.toLowerCase()) && !w.includes('.') ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w)).join(' ')
}

function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  }
  return d[a.length][b.length]
}

/** 0..1: how alike two names are, judged on their longer words, ignoring order. */
export function nameSimilarity(a: string, b: string): number {
  const wa = normalizeName(a), wb = normalizeName(b)
  if (!wa.length || !wb.length) return 0
  const long = (w: string[]): string[] => (w.some((x) => x.length > 2) ? w.filter((x) => x.length > 2) : w)
  const la = long(wa), lb = long(wb)
  // Each long word on the paper finds its best partner in the list name.
  let score = 0
  for (const x of la) score += Math.max(...lb.map((y) => 1 - lev(x, y) / Math.max(x.length, y.length)))
  let s = score / la.length
  // Initials that agree nudge the score up; this separates "A.R. Arjun" from "S. Arjun".
  const ia = wa.filter((x) => x.length <= 2).join(''), ib = wb.filter((x) => x.length <= 2).join('')
  if (ia && ib) s += ([...ia].every((c) => ib.includes(c)) ? 0.05 : -0.08)
  return Math.max(0, Math.min(1, s))
}

export interface NameMatch { student: Student | null; score: number; runnerUp: number; sure: boolean }

export function matchStudent(written: string | null, students: Student[]): NameMatch {
  if (!written || !students.length) return { student: null, score: 0, runnerUp: 0, sure: false }
  const scored = students
    .map((st) => ({ st, s: Math.max(nameSimilarity(written, st.name), ...st.aliases.map((a) => (a.toLowerCase() === written.toLowerCase() ? 1 : nameSimilarity(written, a)))) }))
    .sort((a, b) => b.s - a.s)
  const best = scored[0], next = scored[1]?.s ?? 0
  const sure = best.s >= 0.86 && best.s - next >= 0.12
  return { student: best.s >= 0.6 ? best.st : null, score: best.s, runnerUp: next, sure }
}
