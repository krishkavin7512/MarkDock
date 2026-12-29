import type { ClassRoom, Learning, Script, Test, TestStructure } from '@shared/types'
import { applyAnswer, growStructure, learningNotes } from './pipeline'
import { resized } from './imaging'

export { approve, landed, refreshIssues } from '@shared/checking'

const SEND_WIDTH = 1100
const RED_MIN = 0.0004

/** Nobody has marked it: no red ink, or Claude marked it. Read again then means marking it. */
export const forClaudeToMark = (sc: Script): boolean => !!sc.byClaude || sc.issues.some((i) => i.kind === 'unmarked') || !sc.pages.some((p) => p.redInk >= RED_MIN)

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
  return applyAnswer(sc, res.data, idx, idx.map((i, k) => sc.pages[i].width / images[k].width), grown, cls)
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
      status: 'queued', issues: [], readAt: undefined, pdf: k === 0 ? sc.pdf : undefined,
      byClaude: undefined, reviewed: undefined, fixes: undefined, ends: undefined, correctedPdf: undefined
    } satisfies Script
  }).filter((x) => x.pages.length)
}
