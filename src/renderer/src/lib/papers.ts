import type { Question, StoredFile, TestStructure } from '@shared/types'
import type { ClaudeResult, StructureAnswer } from '@shared/ai'
import { jpegSize, pdfToJpegs } from './pipeline'
import { resized } from './imaging'
import { forgetPageUrls } from '../components'

/** The question paper, mark scheme and insert (reading texts) of a test: pages kept as JPEGs, plus a PDF to open. */
export type PaperKind = 'questionPaper' | 'markScheme' | 'insert'
export const PAPER_NAME: Record<PaperKind, string> = { questionPaper: 'Question paper', markScheme: 'Mark scheme', insert: 'Insert' }
const PREFIX: Record<PaperKind, string> = { questionPaper: 'qp', markScheme: 'ms', insert: 'in' }

export const paperPage = (kind: PaperKind, i: number): string => `papers/${PREFIX[kind]}-${String(i + 1).padStart(2, '0')}.jpg`

/** Files dropped or picked: PDFs and photos. */
export interface InFile { name: string; ext: string; bytes: Uint8Array }

/** Stores the pages of a paper for a test and builds its PDF. Replaces an earlier copy. */
export async function storePaper(testId: string, kind: PaperKind, files: InFile[], old?: StoredFile): Promise<StoredFile & { name: string }> {
  const jpegs: Uint8Array[] = []
  for (const f of files) {
    if (f.ext === '.pdf') jpegs.push(...(await pdfToJpegs(f.bytes)))
    else jpegs.push(f.ext === '.png' ? (await resized(f.bytes, 2480, 0.9)).data : f.bytes) // photos: PNGs become JPEGs for the PDF
  }
  if (!jpegs.length) throw new Error('No pages found in that file.')
  if (old) await window.markdock.removeFiles(testId, Array.from({ length: old.pages }, (_, i) => paperPage(kind, i)))
  forgetPageUrls(testId, `papers/${PREFIX[kind]}-`)
  const pages: { file: string; width: number; height: number }[] = []
  for (let i = 0; i < jpegs.length; i++) {
    const file = paperPage(kind, i)
    await window.markdock.writeFile(testId, file, jpegs[i])
    pages.push({ file, ...(await jpegSize(jpegs[i])) })
  }
  const pdf = `papers/${PAPER_NAME[kind]}.pdf`
  await window.markdock.buildPdf(testId, pdf, pages, 170)
  return { file: pdf, pages: pages.length, addedAt: Date.now(), name: files.length === 1 ? files[0].name : `${files.length} files` }
}

export async function removePaper(testId: string, kind: PaperKind, old: StoredFile): Promise<void> {
  await window.markdock.removeFiles(testId, [...Array.from({ length: old.pages }, (_, i) => paperPage(kind, i)), old.file])
  forgetPageUrls(testId, `papers/${PREFIX[kind]}-`)
}

/** A paper's pages as Claude gets them: sharp enough to read print, and no larger. */
export async function paperImages(testId: string, kind: PaperKind, n: number): Promise<{ name: string; data: Uint8Array }[]> {
  const out: { name: string; data: Uint8Array }[] = []
  for (let i = 0; i < n; i++) out.push({ name: paperPage(kind, i).slice(7), data: (await resized(await window.markdock.readFile(testId, paperPage(kind, i)), 1000, 0.8)).data })
  return out
}

/** Asks Claude for the questions, parts and maximum marks. */
export async function readPapers(testId: string, qpPages: number, msPages: number): Promise<ClaudeResult<StructureAnswer>> {
  return window.markdock.readStructure(await paperImages(testId, 'questionPaper', qpPages), await paperImages(testId, 'markScheme', msPages))
}

export function toStructure(a: StructureAnswer): TestStructure {
  return {
    total: a.total, choiceNote: a.choiceNote ?? undefined, confirmed: false, source: 'question-paper',
    questions: a.questions.map((q): Question => ({ id: q.id, label: q.label || `Q${q.id}`, max: q.max, essay: q.essay, prompt: q.prompt ?? undefined, parts: q.parts.map((p) => ({ id: p.id, label: p.label || p.id, max: p.max })) }))
  }
}

/** Drag-and-drop: files from Explorer, read in the window. */
export async function droppedFiles(list: FileList): Promise<InFile[]> {
  const out: InFile[] = []
  for (const f of Array.from(list)) {
    const ext = (/\.[^.]+$/.exec(f.name)?.[0] ?? '').toLowerCase()
    if (!['.pdf', '.jpg', '.jpeg', '.png'].includes(ext)) continue
    out.push({ name: f.name, ext: ext === '.jpeg' ? '.jpg' : ext, bytes: new Uint8Array(await f.arrayBuffer()) })
  }
  return out
}

/* ------------------------------------------------------------------ the questions table, as text */

/** "1a: 2, 1b: 3" */
export const partsText = (q: Question): string => q.parts.map((p) => `${p.id}${p.max !== null ? `: ${p.max}` : ''}`).join(', ')

export function parseParts(text: string): Question['parts'] {
  return text.split(',').map((x) => x.trim()).filter(Boolean).map((x) => {
    const [id, m] = x.split(':').map((y) => y.trim())
    const n = m ? Number(m) : NaN
    return { id, label: id, max: Number.isFinite(n) ? n : null }
  })
}

/** A question's maximum: its own, or the sum of its parts. */
export function questionMax(q: Question): number | null {
  if (q.max !== null) return q.max
  if (q.parts.length && q.parts.every((p) => p.max !== null)) return q.parts.reduce((a, p) => a + (p.max ?? 0), 0)
  return null
}
