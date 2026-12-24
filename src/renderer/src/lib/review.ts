import { sumIssues } from '@shared/marks'
import type { ClassRoom, Issue, Learning, Script, Test, TestStructure } from '@shared/types'
import { applyAnswer, growStructure, learningNotes } from './pipeline'
import { resized } from './imaging'

const SEND_WIDTH = 1100
const RED_MIN = 0.0004

/** Re-works out what still needs her attention after an edit. */
export function refreshIssues(sc: Script, s: TestStructure, cls: ClassRoom): Script {
  const keep = sc.issues.filter((i) => (i.kind === 'other' || i.kind === 'unmarked' || i.kind === 'structure' || i.kind === 'filing') && !i.resolved)
  const issues: Issue[] = [...keep]
  if (!sc.studentId && !keep.some((i) => i.kind === 'filing')) issues.push({ kind: 'name', message: sc.readName ? `Check the name: it reads "${sc.readName}".` : 'No name could be read on this script.' })
  issues.push(...sumIssues(sc, s))
  for (const [k, c] of Object.entries(sc.marks)) if (c.source === 'read' && c.confidence === 'low') issues.push({ kind: 'unreadable', question: k, message: `${k === 'total' ? 'Total' : k}: the mark${c.value !== null ? ` (${c.value}?)` : ''} is hard to read.` })
  void cls
  return { ...sc, issues, status: sc.status === 'reading' ? 'reading' : issues.length ? 'check' : 'ok' }
}

/** "Looks right": everything still flagged is accepted as it is. */
export function approve(sc: Script): Script {
  const marks = Object.fromEntries(Object.entries(sc.marks).map(([k, c]) => [k, c.source === 'read' ? { ...c, confidence: 'high' as const } : c]))
  return { ...sc, marks, issues: sc.issues.map((i) => ({ ...i, resolved: true })), status: 'ok' }
}

/** Sends a script's stored pages to Claude again (after a failure or a changed question structure). */
export async function rereadScript(sc: Script, test: Test, cls: ClassRoom, learning: Learning, saveStructure: (s: TestStructure) => Promise<void>): Promise<Script> {
  const idx = sc.pages.map((_, i) => i).filter((i) => !sc.pages[i].blank && (i === 0 || sc.pages[i].redInk >= RED_MIN)).slice(0, 14)
  const images = await Promise.all(idx.map(async (i, k) => {
    const r = await resized(await window.markdock.readFile(test.id, sc.pages[i].file), SEND_WIDTH, 0.82)
    return { name: `page-${String(k + 1).padStart(2, '0')}.jpg`, data: r.data, width: r.width, height: r.height }
  }))
  const res = await window.markdock.readScript(images.map(({ name, data }) => ({ name, data })), images.map(({ width, height }) => ({ width, height })), test.structure, learningNotes(learning), { total: sc.pages.length, sent: idx.map((i) => i + 1) })
  if (!res.ok) throw new Error(res.message)
  const grown = growStructure(test.structure, res.data)
  if (grown !== test.structure) await saveStructure(grown)
  const scale = (sc.pages[idx[0]]?.width ?? SEND_WIDTH) / (images[0]?.width ?? SEND_WIDTH)
  return applyAnswer(sc, res.data, idx, scale, grown, cls)
}

/**
 * "Whose pages are these?": files a script's pages under one student, or splits
 * them where a second student starts. Each part keeps its pages and loses the
 * marks read so far (they were read across the wrong pages); the first part
 * keeps the script's id. Read each part again afterwards.
 */
export function splitScript(sc: Script, parts: { studentId: string | null; fromPage: number }[]): Script[] {
  const sorted = [...parts].sort((a, b) => a.fromPage - b.fromPage)
  return sorted.map((p, k) => {
    const end = sorted[k + 1]?.fromPage ?? sc.pages.length
    return {
      ...sc,
      id: k === 0 ? sc.id : crypto.randomUUID(),
      studentId: p.studentId, readName: k === 0 ? sc.readName : null, nameConfidence: 'high', nameAt: undefined,
      pages: sc.pages.slice(p.fromPage, end), marks: {}, remarks: {}, overallRemark: '', attempted: undefined,
      status: 'queued', issues: [], readAt: undefined, pdf: k === 0 ? sc.pdf : undefined
    } satisfies Script
  }).filter((x) => x.pages.length)
}
