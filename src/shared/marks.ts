import type { GradeBoundary, Issue, MarkCell, Question, Script, TestStructure } from './types'

/** Rounds away floating-point dust (2.5 + 0.1 ...). */
const tidy = (n: number): number => Math.round(n * 100) / 100

const val = (c: MarkCell | undefined): number | null => (c && typeof c.value === 'number' && Number.isFinite(c.value) ? c.value : null)

/**
 * A question's mark: the total the teacher wrote for it if there is one,
 * otherwise the sum of its parts when every marked part has a value.
 */
export function questionMark(script: Script, q: Question): number | null {
  const written = val(script.marks[q.id])
  if (written !== null) return written
  if (!q.parts.length) return null
  const parts = q.parts.map((p) => val(script.marks[p.id]))
  if (parts.every((p) => p === null)) return null
  return tidy(parts.reduce<number>((s, p) => s + (p ?? 0), 0))
}

/** The paper total: the teacher's written total, else the sum of the question marks. */
export function paperTotal(script: Script, s: TestStructure): number | null {
  const written = val(script.marks.total)
  if (written !== null) return written
  const qs = s.questions.map((q) => questionMark(script, q))
  if (qs.every((q) => q === null)) return null
  return tidy(qs.reduce<number>((a, b) => a + (b ?? 0), 0))
}

/**
 * What a cell without a mark says, so the sheet never leaves her guessing.
 * A question the student skipped is "Not chosen" when the questions they did
 * answer already make up the whole paper (answer one of 2 to 5), otherwise
 * "Not answered". An answered question with no mark is "No mark". A part is a
 * dash. Empty when the script hasn't been read.
 */
export function blankText(script: Script, q: Question, s: TestStructure, part = false): string {
  if (!script.attempted?.length) return ''
  const did = (x: Question): boolean => script.attempted!.includes(x.id) || questionMark(script, x) !== null
  if (part) return '–'
  if (did(q)) return 'No mark'
  const answered = s.questions.filter(did).reduce((n, x) => n + (x.max ?? 0), 0)
  return s.total !== null && answered >= s.total ? 'Not chosen' : 'Not answered'
}

/** Addition checks: parts against the question total, questions against the paper total. */
export function sumIssues(script: Script, s: TestStructure): Issue[] {
  const out: Issue[] = []
  for (const q of s.questions) {
    const written = val(script.marks[q.id])
    const parts = q.parts.map((p) => val(script.marks[p.id]))
    if (written !== null && parts.length && parts.every((p) => p !== null)) {
      const sum = tidy(parts.reduce<number>((a, b) => a + (b ?? 0), 0))
      if (Math.abs(sum - written) > 0.001) out.push({ kind: 'sum', question: q.id, message: `${q.label}: the parts add up to ${sum}, but ${written} is written for the question.` })
    }
    if (written !== null && q.max !== null && written > q.max) out.push({ kind: 'sum', question: q.id, message: `${q.label}: ${written} is more than the maximum of ${q.max}.` })
  }
  const total = val(script.marks.total)
  const qs = s.questions.map((q) => questionMark(script, q))
  if (total !== null && qs.some((q) => q !== null)) {
    const sum = tidy(qs.reduce<number>((a, b) => a + (b ?? 0), 0))
    if (Math.abs(sum - total) > 0.001) out.push({ kind: 'sum', message: `The question marks add up to ${sum}, but the total written on the paper is ${total}.` })
  }
  return out
}

export function percentage(total: number | null, max: number | null): number | null {
  if (total === null || !max) return null
  return tidy((total / max) * 100)
}

/** A test's own grade boundaries, or the defaults from Settings. */
export function boundariesFor(test: { gradeBoundaries?: GradeBoundary[] }, defaults: GradeBoundary[]): GradeBoundary[] {
  return test.gradeBoundaries?.length ? test.gradeBoundaries : defaults
}

export function gradeFor(pct: number | null, boundaries: GradeBoundary[]): string {
  if (pct === null) return ''
  const sorted = [...boundaries].sort((a, b) => b.min - a.min)
  return sorted.find((b) => pct >= b.min)?.grade ?? (sorted.at(-1)?.grade ?? '')
}

/** Competition ranking: equal totals share a rank, the next rank skips (1, 2, 2, 4). */
export function ranks(totals: (number | null)[]): (number | null)[] {
  return totals.map((t) => (t === null ? null : 1 + totals.filter((o) => o !== null && o > t).length))
}

export interface Stats { count: number; average: number | null; highest: number | null; lowest: number | null }

export function stats(values: (number | null)[]): Stats {
  const v = values.filter((x): x is number => x !== null)
  if (!v.length) return { count: 0, average: null, highest: null, lowest: null }
  return { count: v.length, average: tidy(v.reduce((a, b) => a + b, 0) / v.length), highest: Math.max(...v), lowest: Math.min(...v) }
}

/** Sum of the question maxima, or of the parts' maxima where a question has none. */
export function structureTotal(s: TestStructure): number | null {
  if (s.total) return s.total
  const per = s.questions.map((q) => q.max ?? (q.parts.length && q.parts.every((p) => p.max !== null) ? q.parts.reduce((a, p) => a + (p.max ?? 0), 0) : null))
  return per.every((x) => x !== null) ? tidy(per.reduce<number>((a, b) => a + (b ?? 0), 0)) : null
}

export const DEFAULT_BOUNDARIES: GradeBoundary[] = [
  { grade: 'A*', min: 90 }, { grade: 'A', min: 80 }, { grade: 'B', min: 70 }, { grade: 'C', min: 60 },
  { grade: 'D', min: 50 }, { grade: 'E', min: 40 }, { grade: 'U', min: 0 }
]
