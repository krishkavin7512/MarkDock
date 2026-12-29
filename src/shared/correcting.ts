import { matchStudent } from './names'
import { normKey, questionOf } from './reading'
import { questionMark, sumIssues } from './marks'
import type { Box, ClassRoom, Issue, LineFix, MarkCell, Script, ScriptPage, Test, TestStructure } from './types'
import type { CorrectionAnswer } from './ai'

/** Marking scripts nobody has marked: what's needed first, which pages to send, and Claude's answer → a marked script. */

/** Changes whenever a paper or the questions change, so a marking guide made from the old ones isn't used. */
export const guideKey = (t: Test): string => JSON.stringify([
  t.questionPaper?.addedAt ?? 0, t.markScheme?.addedAt ?? 0, t.insert?.addedAt ?? 0,
  t.structure.questions.map((q) => [q.id, q.max, q.parts.map((p) => [p.id, p.max])]), t.structure.total
])

/** The papers that must be there before a script can be marked. Empty when it can start. */
export const missingForMarking = (t: Test): string[] => [...(t.questionPaper ? [] : ['question paper']), ...(t.markScheme ? [] : ['mark scheme'])]

export function unmarkedMessage(t: Test): string {
  const m = missingForMarking(t)
  return m.length ? `To have Claude mark it, add the ${m.join(' and the ')} on the Paper tab.` : 'Press Mark it and Claude marks it from the mark scheme.'
}

/** Scripts Claude still has to do: nobody has marked them, or MarkDock was closed before their turn. */
export const waitingForClaude = (sc: Script): boolean => sc.status !== 'reading' && sc.status !== 'queued' && sc.issues.some((i) => !i.resolved && (i.kind === 'unmarked' || i.kind === 'limit'))

/**
 * Scripts as they come off the disk when MarkDock starts. One left at "reading"
 * was cut off by closing the app: it goes back to what it was, or waits to be done.
 */
export const afterRestart = (list: Script[]): Script[] => list.map((s) => {
  if (s.status !== 'reading' && s.status !== 'queued') return s
  if (s.readAt) return { ...s, status: s.issues.some((i) => !i.resolved) ? 'check' : 'ok' }
  return { ...s, status: 'check', issues: [{ kind: 'limit', message: 'MarkDock was closed before Claude got to this script. The pages are all here.' }] }
})

/** The pages to send: the first (for the name) and every page with handwriting. */
export const pagesToMark = (pages: ScriptPage[]): number[] => pages.map((_, i) => i).filter((i) => i === 0 || (!pages[i].blank && pages[i].written !== false))

/** Claude sometimes leaves a backslash before a quotation mark. */
const clean = (t: string): string => t.replace(/\\(?=["'“”])/g, '').trim()

const clamp = (n: number, lo: number, hi: number): number => Math.min(Math.max(n, lo), hi)

/** `sent` are the pages Claude saw, in order; `scales` how much larger each one is in the library. */
export function applyCorrection(script: Script, a: CorrectionAnswer, sent: number[], scales: number[], structure: TestStructure, cls: ClassRoom): Script {
  const pageOf = (n: number | null | undefined): number | undefined => (n ? sent[n - 1] : undefined)
  const scaleOf = (page: number): number => scales[sent.indexOf(page)] ?? 1
  const place = (page: number, x: number, y: number, w: number, h: number): Box => {
    const p = script.pages[page], scale = scaleOf(page)
    const left = clamp(x * scale, 0, p.width - 4), top = clamp(y * scale, 0, p.height - 4)
    return { x: Math.round(left), y: Math.round(top), w: Math.round(clamp(w * scale, 4, p.width - left)), h: Math.round(clamp(h * scale, 4, p.height - top)) }
  }
  const known = new Map<string, number | null>(structure.questions.flatMap((q) => [[q.id, q.max] as const, ...q.parts.map((p) => [p.id, p.max] as const)]))
  const issues: Issue[] = []

  const marks: Record<string, MarkCell> = {}
  for (const m of a.marks) {
    const key = normKey(m.key)
    if (!known.has(key)) continue
    const max = known.get(key) ?? null
    const value = clamp(m.mark, 0, max ?? Infinity)
    marks[key] = { value, confidence: value === m.mark ? m.confidence : 'low', source: 'claude', note: clean(m.reason) || undefined }
  }
  // A question marked in parts is their sum: a total Claude gave as well could disagree.
  for (const q of structure.questions) if (q.parts.some((p) => marks[p.id])) delete marks[q.id]
  // Marks she typed herself stay, even when the script is marked again.
  for (const [k, c] of Object.entries(script.marks)) if (c.source === 'teacher') marks[k] = c

  const fixes: LineFix[] = a.fixes
    .flatMap((f) => {
      const page = pageOf(f.page)
      if (page === undefined || f.box.length !== 4 || !f.wrote.trim() || f.wrote.trim() === f.better.trim()) return []
      return [{ n: 0, question: questionOf(normKey(f.question)) || undefined, page, box: place(page, f.box[0], f.box[1], f.box[2], f.box[3]), wrote: clean(f.wrote), better: clean(f.better), why: clean(f.why), kind: f.kind }]
    })
    // Reading order: down the page, and along a line when two are on the same one.
    .sort((p, q) => p.page - q.page || (Math.abs(p.box.y - q.box.y) > 18 * scaleOf(p.page) ? p.box.y - q.box.y : p.box.x - q.box.x))
    .map((f, i) => ({ ...f, n: i + 1 }))

  const remarks: Record<string, string> = {}
  const ends: NonNullable<Script['ends']> = {}
  for (const r of a.remarks) {
    const q = questionOf(normKey(r.question)), page = pageOf(r.endPage)
    if (r.text.trim()) remarks[q] = clean(r.text)
    if (page !== undefined) ends[q] = { page, y: Math.round(clamp(r.endY * scaleOf(page), 0, script.pages[page].height)) }
  }

  const match = matchStudent(a.studentName, cls.students)
  const namePage = pageOf(a.nameAt?.page)
  const next: Script = {
    ...script, marks, remarks, fixes, ends, overallRemark: clean(a.overall), byClaude: true, reviewed: false,
    readName: a.studentName ?? script.readName, nameConfidence: a.nameConfidence,
    nameAt: a.nameAt && namePage !== undefined ? { page: namePage, box: place(namePage, a.nameAt.box.x, a.nameAt.box.y, a.nameAt.box.w, a.nameAt.box.h) } : script.nameAt,
    studentId: script.studentId ?? (match.sure ? match.student!.id : null),
    attempted: [...new Set(a.attempted.map((q) => questionOf(normKey(q))))], readAt: Date.now()
  }
  if (!next.studentId) {
    issues.push({ kind: 'name', message: next.readName
      ? `Check the name: it reads "${next.readName}"${match.student ? `; the closest on the class list is ${match.student.name}` : ''}.`
      : 'No name could be read on this script.' })
  }
  issues.push(...sumIssues(next, structure))
  const answered = structure.questions.filter((q) => next.attempted!.includes(q.id))
  for (const q of answered) if (questionMark(next, q) === null) issues.push({ kind: 'other', question: q.id, message: `Question ${q.id} was answered, but Claude gave it no mark.` })
  if (structure.total !== null && answered.reduce((n, q) => n + (q.max ?? 0), 0) > structure.total) issues.push({ kind: 'other', message: `The student answered more questions than the paper asks for (${answered.map((q) => q.id).join(', ')}). Clear the mark of the one that doesn’t count.` })
  for (const [k, c] of Object.entries(marks)) if (c.source === 'claude' && c.confidence === 'low') issues.push({ kind: 'unreadable', question: k, message: `${k}: Claude isn’t sure of this mark (${c.value})${c.note ? `. ${c.note}` : '.'}` })
  for (const p of a.problems) {
    const page = pageOf(p.page)
    issues.push({ kind: 'other', message: clean(p.text), page, box: page !== undefined && p.box ? place(page, p.box.x, p.box.y, p.box.w, p.box.h) : undefined })
  }
  issues.push(REVIEW)
  return { ...next, issues, status: 'check' }
}

/** Claude's marking waits for her Looks right. */
export const REVIEW: Issue = { kind: 'review', message: 'Marked by Claude. Look through the marks and corrections, then press Looks right.' }
