import { bestStack, duplexCandidates } from '@shared/order'
import { matchStudent } from '@shared/names'
import { filingProblem } from '@shared/filing'
import { applyAnswer, growStructure, learningNotes } from '@shared/reading'
import type { ClassRoom, Learning, Script, ScriptPage, Test, TestStructure } from '@shared/types'
import type { ClaudeResult, PageInfo } from '@shared/ai'

export { applyAnswer, growStructure, learningNotes, normKey } from '@shared/reading'
import { loadPdf } from './document'
import { decode, redInkShare, resized, rotate, toScanImage, type ScanImage } from './imaging'

/**
 * From a scanned batch to marks: works out blank pages and red ink locally,
 * asks Claude to sort the pages into students (and spot upside-down pages
 * and printed page numbers), pairs the two passes of a double-sided scan,
 * then has Claude read each student's marks and remarks.
 */

export interface RawPage { jpeg: Uint8Array; pass: 1 | 2 }
export interface Progress { stage: string; done: number; total: number; message: string }

const STORE_WIDTH = 1400 // pages kept in the library (about 170 dpi on A4)
const SEND_WIDTH = 1100 // pages sent to Claude to read marks (about 2,200 tokens each)
const THUMB_WIDTH = 420 // thumbnails for sorting pages into students
const RED_MIN = 0.0004 // a page with less red than this has no marking on it
const MAX_SEND = 14

interface Prepared { img: ScanImage; blank: boolean; red: number; pass: 1 | 2; seq: number; info: PageInfo | null }

export class ClaudeStop extends Error {}


function unwrap<T>(r: ClaudeResult<T>): T {
  if (r.ok) return r.data
  throw new ClaudeStop(r.message)
}

/* ------------------------------------------------------------------ preparing pages */

async function prepare(raw: RawPage[], onProgress: (p: Progress) => void): Promise<Prepared[]> {
  const out: Prepared[] = []
  for (let i = 0; i < raw.length; i++) {
    onProgress({ stage: 'Looking at the pages', done: i, total: raw.length, message: `Page ${i + 1} of ${raw.length}` })
    const img = await toScanImage(raw[i].jpeg, 200)
    const blank = img.blank === true
    out.push({ img, blank, red: blank ? 0 : await redInkShare(img), pass: raw[i].pass, seq: i, info: null })
  }
  return out
}

async function classify(pages: Prepared[], onProgress: (p: Progress) => void): Promise<void> {
  const written = pages.filter((p) => !p.blank)
  for (let start = 0; start < written.length; start += 40) {
    const chunk = written.slice(start, start + 40)
    onProgress({ stage: 'Sorting pages into students', done: start, total: written.length, message: `Claude is looking at ${chunk.length} pages` })
    const thumbs = await Promise.all(chunk.map(async (p, i) => ({ name: `page-${String(i + 1).padStart(2, '0')}.jpg`, data: (await resized(p.img.jpeg, THUMB_WIDTH, 0.7)).data })))
    const answer = unwrap(await window.markdock.classifyPages(thumbs))
    for (const info of answer.pages) { const p = chunk[info.index - 1]; if (p) p.info = info }
  }
  for (const p of pages) if (!p.info) p.info = { index: 0, kind: p.blank ? 'blank' : 'answer', studentName: null, upsideDown: false, printedPage: null }
}

/**
 * Puts the pages in reading order. One pass: as scanned, or reversed if the
 * stack went in the other way round. Two passes: every way the fronts and
 * backs can interleave. The printed page numbers and where the name pages
 * fall decide.
 */
function arrange(pages: Prepared[]): Prepared[] {
  const first = pages.filter((p) => p.pass === 1), second = pages.filter((p) => p.pass === 2)
  const candidates = second.length ? duplexCandidates(first, second) : [first, [...first].reverse()]
  return bestStack(candidates, (p) => ({ kind: p.info?.kind ?? 'answer', printedPage: p.info?.printedPage ?? null, blank: p.blank }))
}

/** Splits the arranged pages at each student's first page. */
function split(pages: Prepared[]): Prepared[][] {
  const groups: Prepared[][] = []
  for (const p of pages) {
    if (p.info?.kind === 'first-page' || !groups.length) groups.push([p])
    else groups[groups.length - 1].push(p)
  }
  return groups.filter((g) => g.some((p) => !p.blank))
}

/* ------------------------------------------------------------------ the whole batch */

export interface BatchDeps {
  test: Test
  cls: ClassRoom
  learning: Learning
  updateScripts: (testId: string, fn: (s: Script[]) => Script[]) => Promise<Script[]>
  saveStructure: (s: TestStructure) => Promise<void>
  /** Moves each new script's PDF to Scripts\<Year>\<Class>\<Test>\<Student>.pdf. */
  placePdfs: () => Promise<void>
  onProgress: (p: Progress) => void
}

export async function processBatch(raw: RawPage[], d: BatchDeps, batchId: string = crypto.randomUUID(), keepRaw = true): Promise<{ students: number; toCheck: number }> {
  // Keep the raw scan first: if anything below fails, nothing has to be scanned again.
  if (keepRaw) for (let i = 0; i < raw.length; i++) await window.markdock.writeFile(d.test.id, `batches/${batchId}/raw-${raw[i].pass}-${String(i + 1).padStart(3, '0')}.jpg`, raw[i].jpeg)

  const pages = await prepare(raw, d.onProgress)
  await classify(pages, d.onProgress)
  for (const p of pages) if (p.info?.upsideDown) p.img = await rotate(p.img, 2)
  const groups = split(arrange(pages))

  let structure = d.test.structure
  let toCheck = 0
  const notes = learningNotes(d.learning)
  for (let g = 0; g < groups.length; g++) {
    const group = groups[g]
    const id = crypto.randomUUID()
    d.onProgress({ stage: 'Reading marks', done: g, total: groups.length, message: `Student ${g + 1} of ${groups.length}` })
    const stored: ScriptPage[] = []
    for (let i = 0; i < group.length; i++) {
      const r = await resized(group[i].img.jpeg, STORE_WIDTH, 0.8)
      const file = `pages/${id}-${String(i + 1).padStart(2, '0')}.jpg`
      await window.markdock.writeFile(d.test.id, file, r.data)
      stored.push({ file, width: r.width, height: r.height, blank: group[i].blank, redInk: group[i].red })
    }
    let script: Script = {
      id, testId: d.test.id, batchId, studentId: null, readName: group[0].info?.studentName ?? null, nameConfidence: 'low',
      pages: stored, marks: {}, remarks: {}, overallRemark: '', status: 'reading', issues: [], createdAt: Date.now()
    }
    await d.updateScripts(d.test.id, (s) => [...s, script])

    const sendIdx = stored.map((p, i) => i).filter((i) => !stored[i].blank && (i === 0 || stored[i].redInk >= RED_MIN)).slice(0, MAX_SEND)
    const marked = sendIdx.some((i) => stored[i].redInk >= RED_MIN)
    const filing = filingProblem(group.map((p) => ({ kind: p.info?.kind ?? 'answer', printedPage: p.info?.printedPage ?? null, blank: p.blank, studentName: p.info?.studentName ?? null })))
    if (filing) {
      // Not sure whose pages these are: she says first, then each student is read (saves her Claude plan too).
      const named = group.find((p) => p.info?.studentName)?.info?.studentName ?? null
      script = { ...script, readName: named, status: 'check', issues: [{ kind: 'filing', message: filing.message, page: filing.page }] }
    } else if (!marked) {
      const m = matchStudent(script.readName, d.cls.students)
      script = { ...script, studentId: m.sure ? m.student!.id : null, status: 'check', issues: [{ kind: 'unmarked', message: 'No marking found on this script. It may not be marked yet.' }] }
    } else {
      const images = await Promise.all(sendIdx.map(async (i, k) => {
        const r = await resized(group[i].img.jpeg, SEND_WIDTH, 0.82)
        return { name: `page-${String(k + 1).padStart(2, '0')}.jpg`, data: r.data, width: r.width, height: r.height }
      }))
      const res = await window.markdock.readScript(images.map(({ name, data }) => ({ name, data })), images.map(({ width, height }) => ({ width, height })), structure, notes, { total: stored.length, sent: sendIdx.map((i) => i + 1) })
      if (res.ok) {
        const grown = growStructure(structure, res.data)
        if (grown !== structure) { structure = grown; await d.saveStructure(structure) }
        script = applyAnswer(script, res.data, sendIdx, STORE_WIDTH / SEND_WIDTH, structure, d.cls)
      } else {
        // One student failing doesn't stop the batch: the pages are kept, and Read again retries.
        script = { ...script, status: 'error', issues: [{ kind: 'other', message: `Claude couldn't read this script: ${res.message} Press Read again on the Scripts tab.` }] }
      }
    }
    script.pdf = `scripts/${id}.pdf`
    await window.markdock.buildPdf(d.test.id, script.pdf, stored, 170)
    if (script.status !== 'ok') toCheck++
    const done = script
    await d.updateScripts(d.test.id, (s) => s.map((x) => (x.id === id ? done : x)))
    await d.placePdfs()
  }
  d.onProgress({ stage: 'Done', done: groups.length, total: groups.length, message: `${groups.length} student${groups.length === 1 ? '' : 's'} read` })
  return { students: groups.length, toCheck }
}

/* ------------------------------------------------------------------ PDFs in */

/** Renders every page of a PDF (scans or question papers) to JPEG at about 170 dpi. */
export async function pdfToJpegs(bytes: Uint8Array): Promise<Uint8Array[]> {
  const doc = await loadPdf(bytes, 'import.pdf', '')
  const out: Uint8Array[] = []
  try {
    for (const page of doc.pages) {
      const url = await page.thumbnail(1980)
      out.push(new Uint8Array(await (await fetch(url)).arrayBuffer()))
    }
  } finally { doc.close() }
  return out
}

/** Width and height of a JPEG. */
export async function jpegSize(jpeg: Uint8Array): Promise<{ width: number; height: number }> {
  const b = await decode(jpeg)
  const s = { width: b.width, height: b.height }
  b.close()
  return s
}
