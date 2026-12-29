import { bestStack, duplexCandidates } from '@shared/order'
import { matchStudent } from '@shared/names'
import { filingProblem } from '@shared/filing'
import { applyAnswer, growStructure, learningNotes } from '@shared/reading'
import { landed } from '@shared/checking'
import { missingForMarking, unmarkedMessage } from '@shared/correcting'
import type { ClassRoom, Learning, Script, ScriptPage, Test, TestStructure } from '@shared/types'
import type { ClaudeResult, PageInfo } from '@shared/ai'

export { applyAnswer, growStructure, learningNotes, normKey } from '@shared/reading'
import { correctScript, readyToMark } from './correct'
import { loadPdf } from './document'
import { decode, redInkShare, resized, rotate, toScanImage, type ScanImage } from './imaging'

/**
 * From a scanned batch to marks: works out blank pages and red ink locally,
 * asks Claude to sort the pages into students (and spot upside-down pages
 * and printed page numbers), pairs the two passes of a double-sided scan,
 * files every student's pages, then has Claude read the marks and remarks on
 * each script, or mark it when nobody has.
 */

export interface RawPage { jpeg: Uint8Array; pass: 1 | 2 }
export interface Progress { stage: string; done: number; total: number; message: string }

/** Past sorting: Claude is on the scripts, one student at a time. */
export const onScripts = (p?: Progress): p is Progress => !!p && ['Reading marks', 'Marking scripts', 'Reading the mark scheme'].includes(p.stage)

/** What the pile is at, in one line. */
export const stageText = (p?: Progress): string => !p ? 'Looking at the pages'
  : p.stage === 'Reading the mark scheme' ? 'Reading the mark scheme · once per test, about a minute'
  : p.stage === 'Marking scripts' ? `Marking · student ${Math.min(p.done + 1, p.total)} of ${p.total}`
  : p.stage === 'Reading marks' ? `Reading marks · student ${Math.min(p.done + 1, p.total)} of ${p.total}`
  : p.stage === 'Sorting pages into students' ? 'Sorting the pages into students' : 'Looking at the pages'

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
  patchTest: (patch: Partial<Test>) => Promise<void>
  /** Moves each new script's PDF to Scripts\<Year>\<Class>\<Test>\<Student>.pdf. */
  placePdfs: () => Promise<void>
  /** Writes the corrected copy of a script Claude marked. */
  corrected: (scriptId: string) => Promise<void>
  onProgress: (p: Progress) => void
}

export async function processBatch(raw: RawPage[], d: BatchDeps, batchId: string = crypto.randomUUID(), keepRaw = true): Promise<{ students: number; toCheck: number }> {
  // Keep the raw scan first: if anything below fails, nothing has to be scanned again.
  if (keepRaw) for (let i = 0; i < raw.length; i++) await window.markdock.writeFile(d.test.id, `batches/${batchId}/raw-${raw[i].pass}-${String(i + 1).padStart(3, '0')}.jpg`, raw[i].jpeg)

  const pages = await prepare(raw, d.onProgress)
  await classify(pages, d.onProgress)
  for (const p of pages) if (p.info?.upsideDown) p.img = await rotate(p.img, 2)
  const groups = split(arrange(pages))

  // File every student's pages first. Reading or marking a pile takes a while; if MarkDock is closed meanwhile, no page is lost.
  const filed: { script: Script; group: Prepared[] }[] = []
  for (const group of groups) {
    const id = crypto.randomUUID()
    const stored: ScriptPage[] = []
    for (let i = 0; i < group.length; i++) {
      const r = await resized(group[i].img.jpeg, STORE_WIDTH, 0.8)
      const file = `pages/${id}-${String(i + 1).padStart(2, '0')}.jpg`
      await window.markdock.writeFile(d.test.id, file, r.data)
      stored.push({ file, width: r.width, height: r.height, blank: group[i].blank, redInk: group[i].red, written: group[i].info?.handwriting })
    }
    const readName = group.find((p) => p.info?.studentName)?.info?.studentName ?? null
    const m = matchStudent(readName, d.cls.students)
    const script: Script = {
      id, testId: d.test.id, batchId, studentId: null, readName, nameConfidence: 'low',
      pages: stored, marks: {}, remarks: {}, overallRemark: '', status: 'queued', issues: [], createdAt: Date.now(), pdf: `scripts/${id}.pdf`
    }
    const filing = filingProblem(group.map((p) => ({ kind: p.info?.kind ?? 'answer', printedPage: p.info?.printedPage ?? null, blank: p.blank, studentName: p.info?.studentName ?? null })))
    // Not sure whose pages these are: she says first, then each student is read (saves her Claude plan too).
    if (filing) Object.assign(script, { status: 'check', issues: [{ kind: 'filing', message: filing.message, page: filing.page }] })
    else if (m.sure) script.studentId = m.student!.id
    await window.markdock.buildPdf(d.test.id, script.pdf!, stored, 170)
    filed.push({ script, group })
    await d.updateScripts(d.test.id, (s) => [...s, script])
  }
  await d.placePdfs()

  let structure = d.test.structure
  let toCheck = 0
  const notes = learningNotes(d.learning)
  // Worked out once, when the first unmarked script turns up. If it fails, no other script in the pile tries again.
  let ready: ReturnType<typeof readyToMark> | null = null
  const mark = async (sc: Script, n: number): Promise<Script> => {
    // The papers may have been added since the pile was scanned.
    const now = (await window.markdock.library()).tests.find((t) => t.id === d.test.id) ?? d.test
    if (missingForMarking(now).length) return { ...sc, status: 'check', issues: [{ kind: 'unmarked', message: unmarkedMessage(now) }] }
    try {
      if (!ready) d.onProgress({ stage: 'Reading the mark scheme', done: n, total: groups.length, message: '' })
      ready ??= readyToMark(d.test.id, d.patchTest)
      const { test, guide } = await ready
      structure = test.structure
      d.onProgress({ stage: 'Marking scripts', done: n, total: groups.length, message: `Student ${n + 1} of ${groups.length}` })
      return await correctScript(sc, test, d.cls, guide)
    } catch (e) {
      return { ...sc, status: 'error', issues: [{ kind: 'unmarked', message: `${e instanceof Error ? e.message : String(e)}` }] }
    }
  }

  for (let g = 0; g < filed.length; g++) {
    const { group } = filed[g]
    let { script } = filed[g]
    const id = script.id, stored = script.pages
    if (script.status === 'check') { toCheck++; continue }
    const sendIdx = stored.map((p, i) => i).filter((i) => !stored[i].blank && (i === 0 || stored[i].redInk >= RED_MIN)).slice(0, MAX_SEND)
    const marked = sendIdx.some((i) => stored[i].redInk >= RED_MIN)
    if (marked) d.onProgress({ stage: 'Reading marks', done: g, total: groups.length, message: `Student ${g + 1} of ${groups.length}` })
    const list = await d.updateScripts(d.test.id, (s) => s.map((x) => (x.id === id ? { ...x, status: 'reading' } : x)))
    if (!list.some((x) => x.id === id)) continue // she deleted it while it waited
    if (!marked) script = await mark(script, g)
    else {
      const images = await Promise.all(sendIdx.map(async (i, k) => {
        const r = await resized(group[i].img.jpeg, SEND_WIDTH, 0.82)
        return { name: `page-${String(k + 1).padStart(2, '0')}.jpg`, data: r.data, width: r.width, height: r.height }
      }))
      const res = await window.markdock.readScript(images.map(({ name, data }) => ({ name, data })), images.map(({ width, height }) => ({ width, height })), structure, notes, { total: stored.length, sent: sendIdx.map((i) => i + 1) })
      if (!res.ok) {
        // One student failing doesn't stop the batch: the pages are kept, and Read again retries.
        script = { ...script, status: 'error', issues: [{ kind: 'other', message: `Claude couldn't read this script: ${res.message} Press Read again on the Scripts tab.` }] }
      } else if (!res.data.marks.length && !res.data.remarks.length) {
        // Red on the page, but no marks or comments: the student's own red pen, or a stain. Nobody has marked it.
        script = await mark(script, g)
      } else {
        const grown = growStructure(structure, res.data)
        if (grown !== structure) { structure = grown; await d.saveStructure(structure) }
        script = applyAnswer(script, res.data, sendIdx, sendIdx.map((i, k) => stored[i].width / images[k].width), structure, d.cls)
      }
    }
    if (script.status !== 'ok') toCheck++
    const done = script
    await d.updateScripts(d.test.id, (s) => s.map((x) => (x.id === id ? landed(x, filed[g].script, done, structure, d.cls) : x)))
    await d.placePdfs()
    if (script.byClaude) await d.corrected(id)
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
