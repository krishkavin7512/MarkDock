import { questionMark, sumIssues } from './marks'
import type { ClassRoom, Issue, Script, TestStructure } from './types'

/** What still needs her on a script, and accepting it as it is. */

/** Re-works out what still needs her attention after an edit. */
export function refreshIssues(sc: Script, s: TestStructure, cls: ClassRoom): Script {
  const typed = Object.values(sc.marks).some((c) => c.value !== null)
  const keep = sc.issues.filter((i) => (i.kind === 'other' || i.kind === 'unmarked' || i.kind === 'structure' || i.kind === 'filing' || i.kind === 'limit') && !i.resolved
    // Not marked: settled once she has typed marks. The Claude note comes last, below.
    && !(i.kind === 'unmarked' && typed)
    // "Claude gave it no mark" is settled once there is one.
    && !(i.kind === 'other' && i.question && s.questions.some((q) => q.id === i.question && questionMark(sc, q) !== null)))
  const issues: Issue[] = [...keep]
  if (!sc.studentId && !keep.some((i) => i.kind === 'filing')) issues.push({ kind: 'name', message: sc.readName ? `Check the name: it reads "${sc.readName}".` : 'No name could be read on this script.' })
  issues.push(...sumIssues(sc, s))
  for (const [k, c] of Object.entries(sc.marks)) if (c.source === 'read' && c.confidence === 'low') issues.push({ kind: 'unreadable', question: k, message: `${k === 'total' ? 'Total' : k}: the mark${c.value !== null ? ` (${c.value}?)` : ''} is hard to read.` })
    else if (c.source === 'claude' && c.confidence === 'low') issues.push({ kind: 'unreadable', question: k, message: `${k}: Claude isn’t sure of this mark (${c.value}).${c.note ? ` ${c.note}` : ''}` })
  issues.push(...sc.issues.filter((i) => i.kind === 'review' && !i.resolved))
  void cls
  return { ...sc, issues, status: sc.status === 'reading' || sc.status === 'queued' ? sc.status : issues.length ? 'check' : 'ok' }
}

/** Claude's result for a script, with what happened to it meanwhile: she may have said whose it is, and its PDFs may have moved. */
export function landed(now: Script, before: Script, done: Script, s: TestStructure, cls: ClassRoom): Script {
  const out = { ...done, pdf: now.pdf, correctedPdf: now.correctedPdf }
  if (now.studentId === before.studentId) return out
  const named = { ...out, studentId: now.studentId }
  return named.status === 'error' ? named : refreshIssues(named, s, cls)
}

/** "Looks right": everything still flagged is accepted as it is. */
export function approve(sc: Script): Script {
  const marks = Object.fromEntries(Object.entries(sc.marks).map(([k, c]) => [k, c.source === 'read' || c.source === 'claude' ? { ...c, confidence: 'high' as const } : c]))
  return { ...sc, marks, issues: sc.issues.map((i) => ({ ...i, resolved: true })), status: 'ok', reviewed: sc.byClaude ? true : undefined }
}
