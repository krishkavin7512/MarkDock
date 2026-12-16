import { matchStudent } from './names'
import { sumIssues } from './marks'
import type { ClassRoom, Issue, Learning, MarkCell, Question, Script, TestStructure } from './types'
import type { ScriptAnswer } from './ai'

/** Turning Claude's reading of a script into marks, remarks and things to check. */

/** Normalises "Q1(a)", "1 a", "1A" to "1a". */
export const normKey = (k: string): string => k.toLowerCase().replace(/^q(uestion)?\s*/, '').replace(/[\s().:]/g, '')
export const questionOf = (key: string): string => /^\d+/.exec(key)?.[0] ?? key

/** Notes for Claude from the teacher's corrections (the misreadings she fixed most often) and her own notes. */
export function learningNotes(l: Learning): string[] {
  const counts = new Map<string, number>()
  for (const c of l.corrections) if (c.field.startsWith('mark:') && c.read !== c.correct && c.read !== 'null' && c.correct !== 'null') counts.set(`${c.read}→${c.correct}`, (counts.get(`${c.read}→${c.correct}`) ?? 0) + 1)
  const misreads = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([k, n]) => { const [read, correct] = k.split('→'); return `A mark first read as ${read} was really ${correct} (${n} time${n === 1 ? '' : 's'}): look closely at her ${correct}s.` })
  return [...misreads, ...l.notes].slice(0, 14)
}

/** Adds questions and parts that the scripts show but the structure doesn't have yet. */
export function growStructure(s: TestStructure, a: ScriptAnswer): TestStructure {
  if (s.confirmed) return s
  const questions = s.questions.map((q) => ({ ...q, parts: [...q.parts] }))
  for (const m of a.marks) {
    const key = normKey(m.key)
    if (key === 'total') continue
    const qid = questionOf(key)
    let q = questions.find((x) => x.id === qid)
    if (!q) { q = { id: qid, label: `Q${qid}`, max: null, parts: [] } as Question; questions.push(q) }
    if (key === qid) { if (q.max === null && m.max !== null) q.max = m.max }
    else if (!q.parts.some((p) => p.id === key)) q.parts.push({ id: key, label: key, max: m.max })
  }
  questions.sort((a, b) => Number(a.id) - Number(b.id) || a.id.localeCompare(b.id))
  for (const q of questions) q.parts.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
  const total = a.marks.find((m) => normKey(m.key) === 'total')?.max ?? s.total
  const next: TestStructure = { ...s, questions, total, source: s.source === 'none' ? 'answer-scripts' : s.source }
  return JSON.stringify(next) === JSON.stringify(s) ? s : next
}

export function applyAnswer(script: Script, a: ScriptAnswer, sent: number[], scale: number, structure: TestStructure, cls: ClassRoom): Script {
  const marks: Record<string, MarkCell> = {}
  const rank = { high: 3, medium: 2, low: 1 }
  for (const m of a.marks) {
    const key = normKey(m.key)
    const cell: MarkCell = {
      value: m.value, confidence: m.confidence, source: 'read', note: m.note ?? undefined,
      page: sent[m.page - 1] ?? undefined,
      box: m.box ? { x: m.box.x * scale, y: m.box.y * scale, w: m.box.w * scale, h: m.box.h * scale } : undefined
    }
    if (!marks[key] || rank[cell.confidence] > rank[marks[key].confidence]) marks[key] = cell
  }
  // Marks she typed herself stay, even when the script is read again.
  for (const [k, c] of Object.entries(script.marks)) if (c.source === 'teacher') marks[k] = c
  const remarks: Record<string, string> = {}
  const general: string[] = []
  for (const r of a.remarks) {
    if (!r.text.trim()) continue
    if (r.question) { const q = questionOf(normKey(r.question)); remarks[q] = remarks[q] ? `${remarks[q]} · ${r.text}` : r.text } else general.push(r.text)
  }
  const match = matchStudent(a.studentName, cls.students)
  const next: Script = {
    ...script, marks, remarks, readName: a.studentName, nameConfidence: a.nameConfidence,
    studentId: match.sure ? match.student!.id : script.studentId, attempted: a.attempted.map((q) => questionOf(normKey(q))),
    overallRemark: [a.summary, general.length ? `Teacher: "${general.join('; ')}"` : ''].filter(Boolean).join(' '),
    readAt: Date.now()
  }
  const issues: Issue[] = []
  if (!next.studentId) {
    issues.push({ kind: 'name', message: a.studentName
      ? `Check the name: it reads "${a.studentName}"${match.student ? `; the closest on the class list is ${match.student.name}` : ''}.`
      : 'No name could be read on this script.' })
  }
  issues.push(...sumIssues(next, structure))
  for (const [k, c] of Object.entries(marks)) if (c.source === 'read' && c.confidence === 'low') issues.push({ kind: 'unreadable', question: questionOf(k), message: `${k === 'total' ? 'Total' : k}: the mark${c.value !== null ? ` (${c.value}?)` : ''} is hard to read${c.note ? `: ${c.note}` : ''}.` })
  for (const p of a.problems) issues.push({ kind: 'other', message: p })
  return { ...next, issues, status: issues.length ? 'check' : 'ok' }
}
