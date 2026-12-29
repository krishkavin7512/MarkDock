import { REVIEW } from '@shared/correcting'
import type { Box, ClassRoom, LineFix, MarkCell, Script, ScriptPage, StoredFile, Test, TestStructure, Year } from '@shared/types'
import { setPageUrl } from '../components'
import { paperPage } from '../lib/papers'

/* The made-up class the tutorial shows. Its pages are drawn here, so nothing is read from the library. */

export const YEAR: Year = { id: 'sample-year', name: '2026–27' }
const names = ['Aarav Menon', 'Aditi Sen', 'Anika Ravi', 'Arjun Nair', 'Diya Kapoor', 'Ishaan Rao', 'Kavya Iyer']
export const CLASS: ClassRoom = { id: 'sample-class', yearId: YEAR.id, name: 'Grade 10 A', students: names.map((name, i) => ({ id: `sample-s${i}`, name, roll: String(i + 1), aliases: [] })) }

const essay = (id: string): TestStructure['questions'][number] => ({ id, label: `Question ${id}`, max: 40, essay: true, parts: [{ id: `${id}c`, label: 'Content', max: 16 }, { id: `${id}s`, label: 'Style', max: 24 }] })
export const STRUCTURE: TestStructure = {
  questions: [{ id: '1', label: 'Question 1', max: 40, essay: true, parts: [{ id: '1r', label: 'Reading', max: 15 }, { id: '1w', label: 'Writing', max: 25 }] }, essay('2'), essay('3')],
  total: 80, choiceNote: 'Everyone answers Question 1, then either Question 2 or Question 3.', confirmed: true, source: 'question-paper'
}

const at = Date.parse('2026-11-27T11:05:00')
const file = (name: string, pages: number): StoredFile & { name: string } => ({ file: `papers/${name}`, name, pages, addedAt: at })
export const PAPERS = { questionPaper: file('Question paper.pdf', 4), markScheme: file('Mark scheme.pdf', 6), insert: file('Insert.pdf', 2) }
export const TEST: Test = {
  id: 'sample-test', classId: CLASS.id, name: 'November mock · Paper 2', date: '2026-11-27', paperCode: '0500/22',
  questionPaper: PAPERS.questionPaper, markScheme: PAPERS.markScheme, insert: PAPERS.insert, structure: STRUCTURE, createdAt: at
}
export const NEW_ID = 'sample-new'

/* ------------------------------------------------------------------ the pages */

const W = 1000, H = 1414
const HAND = "26px 'Segoe Print', 'Ink Free', cursive"
const LINE = 56, LEFT = 110, TOP = 260

/** What a student wrote. [[words]] are corrected: the corrections follow in the same order. */
interface Sheet { name?: string; question?: string; lines: string[]; fixes?: Pick<LineFix, 'better' | 'why' | 'kind'>[] }

const LETTER: Sheet = {
  question: '1',
  lines: [
    'Dear Principal,',
    'I am writing to ask for a garden behind our school.',
    'Many [[student]] eat lunch indoors because there is',
    'no shade outside. A garden would give us a calm',
    'place [[were]] we can sit, read and talk. Last year',
    'our class [[grow]] tomatoes in pots and everyone was',
    '[[very happy]] when we shared them.',
    'Some people [[says]] gardens cost too much. I think',
    'the cost is small, because parents can give seeds',
    'and old tools. We would look after it at lunch.',
    'It would also make the school [[look nice]].',
    'Yours faithfully,',
    'a student of Grade 10'
  ],
  fixes: [
    { better: 'students', why: 'more than one student, so it needs an s', kind: 'error' },
    { better: 'where', why: '“where” is for a place; “were” is a verb', kind: 'error' },
    { better: 'grew', why: 'last year, so use the past tense', kind: 'error' },
    { better: 'proud', why: 'a more exact word for this feeling', kind: 'improve' },
    { better: 'say', why: '“people” is plural', kind: 'error' },
    { better: 'feel welcoming', why: 'says what kind of nice', kind: 'improve' }
  ]
}
const MARKET: Sheet = {
  question: '2',
  lines: [
    'The market wakes before the sun. Lamps swing over',
    'the fruit, and the first buses sigh to a stop.',
    'A man shouts the price of [[mangoes, his]] voice is',
    'as rough as sand. The smell of wet earth and',
    'spices [[hang]] in the air. I walk slowly, because',
    'every stall is telling a [[diffrent]] story.',
    'By noon the lanes are [[very loud]]. An old woman',
    'counts her coins twice, then smiles at nobody.'
  ],
  fixes: [
    { better: 'mangoes. His', why: 'two sentences joined by a comma', kind: 'error' },
    { better: 'hangs', why: 'the smell hangs: one smell', kind: 'error' },
    { better: 'different', why: 'spelling', kind: 'error' },
    { better: 'roaring', why: 'one strong word beats “very”', kind: 'improve' }
  ]
}

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')!
  g.fillStyle = '#fbfbf7'
  g.fillRect(0, 0, W, H)
  return [c, g]
}

/** Draws a handwritten page and gives the place of each [[…]] on it. */
function drawSheet(s: Sheet, n: number): { url: string; spots: { wrote: string; box: Box }[] } {
  const [c, g] = canvas()
  const spots: { wrote: string; box: Box }[] = []
  g.fillStyle = '#444'
  g.font = '600 17px Arial'
  g.fillText('First Language English · Paper 2', 60, 60)
  g.font = '16px Arial'
  g.fillText(String(n), W / 2, H - 40)
  g.strokeStyle = '#c9d6e6'
  for (let y = TOP + 12; y < H - 90; y += LINE) { g.beginPath(); g.moveTo(60, y); g.lineTo(W - 60, y); g.stroke() }
  if (s.name) {
    g.fillText('Candidate name', 60, 120)
    g.strokeStyle = '#888'
    g.strokeRect(200, 92, 520, 48)
  }
  g.fillStyle = '#1d2a66'
  g.font = HAND
  if (s.name) g.fillText(s.name, 220, 126)
  if (s.question) g.fillText(s.question, 66, TOP)
  s.lines.forEach((line, i) => {
    const y = TOP + i * LINE
    let x = LEFT
    line.split(/\[\[|\]\]/).forEach((bit, k) => {
      const w = g.measureText(bit).width
      if (k % 2) spots.push({ wrote: bit, box: { x: Math.round(x), y: y - 28, w: Math.round(w), h: 38 } })
      g.fillText(bit, x, y)
      x += w
    })
  })
  return { url: c.toDataURL('image/jpeg', 0.85), spots }
}

/** A printed page of a paper: a heading and grey lines, enough to know it by. */
function drawPrinted(title: string, n: number): string {
  const [c, g] = canvas()
  g.fillStyle = '#222'
  g.font = '600 44px Arial'
  g.fillText(n === 1 ? title : `${title} · ${n}`, 90, 150)
  g.fillStyle = '#c4c4c0'
  for (let i = 0; i < 17; i++) g.fillRect(90, 230 + i * 62, i % 5 === 4 ? 420 : 820 - ((i * 37) % 120), 16)
  return c.toDataURL('image/jpeg', 0.8)
}

const page = (name: string, blank = false): ScriptPage => ({ file: name, width: W, height: H, blank, redInk: 0, written: !blank })
let fixesOfAditi: LineFix[] | null = null

/** Draws the sample pages, once, and hands them to the page viewer. */
function pages(): LineFix[] {
  if (fixesOfAditi) return fixesOfAditi
  const put = (name: string, s: Sheet, n: number): ReturnType<typeof drawSheet> => { const d = drawSheet(s, n); setPageUrl(TEST.id, name, d.url); return d }
  names.forEach((name, i) => put(`name-${i}`, { ...LETTER, name }, 1))
  put('name-short', { ...LETTER, name: 'D. Kapur' }, 1)
  const one = put('name-1', { ...LETTER, name: 'Aditi Sen' }, 1), two = put('second', MARKET, 2)
  put('blank', { lines: [] }, 3)
  fixesOfAditi = [
    ...one.spots.map((s, i) => ({ n: i + 1, question: '1', page: 0, ...s, ...LETTER.fixes![i] })),
    ...two.spots.map((s, i) => ({ n: one.spots.length + i + 1, question: '2', page: 1, ...s, ...MARKET.fixes![i] }))
  ]
  for (const [kind, f] of Object.entries(PAPERS) as [keyof typeof PAPERS, StoredFile][]) {
    for (let i = 0; i < f.pages; i++) setPageUrl(NEW_ID, paperPage(kind, i), drawPrinted(f.file.slice(7, -4), i + 1))
  }
  return fixesOfAditi
}

/* ------------------------------------------------------------------ the scripts */

const REASONS: Record<string, string> = {
  '1r': 'Level 4: takes the main ideas from both texts and answers the point about cost, but doesn’t weigh one side against the other.',
  '1w': 'Level 4: clear, polite and well ordered. Verb endings slip in several places.',
  '2c': 'Level 4: strong details of sound and smell, with a clear picture of the place.',
  '2s': 'Level 4: some precise words (“sigh”, “rough as sand”). One comma joins two sentences.'
}
const marks = (v: Record<string, number>, reasons = false): Record<string, MarkCell> =>
  Object.fromEntries(Object.entries(v).map(([k, value]) => [k, { value, confidence: 'high', source: 'claude', note: reasons ? REASONS[k] : 'Matches this level of the mark scheme.' }]))

export const ADITI = 'sample-aditi', DIYA = 'sample-diya', TWO = 'sample-two'

function script(id: string, student: number | null, k: number, more: Partial<Script>): Script {
  return {
    id, testId: TEST.id, batchId: 'sample-batch', studentId: student === null ? null : CLASS.students[student].id, readName: student === null ? null : names[student], nameConfidence: 'high',
    pages: [page(`name-${student ?? 'short'}`), page('second'), page('blank', true)], marks: {}, remarks: {}, overallRemark: '', status: 'ok', issues: [], createdAt: at + k, readAt: at, byClaude: true, reviewed: true, attempted: ['1', '2'], fixes: [], ...more
  }
}

/** The scripts once Claude has been through them: some done, three that need her. */
export function doneScripts(): Script[] {
  const fixes = pages()
  const good = { '1': 'You make your case clearly. Use a detail from each text to support it.', '2': 'You help the reader hear and smell the place. Watch where sentences end.' }
  return [
    script('sample-aarav', 0, 1, { marks: marks({ '1r': 12, '1w': 19, '2c': 13, '2s': 19 }), remarks: good, overallRemark: 'You write with confidence. Plan your ending before you begin.' }),
    script(ADITI, 1, 2, {
      marks: marks({ '1r': 10, '1w': 16, '2c': 12, '2s': 16 }, true), remarks: good, fixes, status: 'check', issues: [REVIEW], reviewed: false,
      overallRemark: 'You write with care and your ideas are easy to follow. Check your verb endings before you finish.'
    }),
    script('sample-anika', 2, 3, { marks: { ...marks({ '1r': 11, '1w': 17, '3c': 11, '3s': 16 }), '1w': { value: 18, confidence: 'high', source: 'teacher' } }, attempted: ['1', '3'], remarks: { '1': good['1'], '3': 'You build the story well. Slow down at the turning point.' }, overallRemark: 'You tell a story people want to finish.' }),
    script('sample-arjun', 3, 4, { marks: marks({ '1r': 8, '1w': 13, '2c': 9, '2s': 12 }), remarks: good, overallRemark: 'You have good ideas. Give each one its own paragraph.' }),
    script(DIYA, null, 5, {
      readName: 'D. Kapur', nameAt: { page: 0, box: { x: 206, y: 96, w: 160, h: 40 } }, marks: marks({ '1r': 9, '1w': 15, '2c': 10, '2s': 15 }, true), remarks: good, fixes, status: 'check', reviewed: false,
      issues: [{ kind: 'name', message: 'Check the name: it reads "D. Kapur".' }, REVIEW], overallRemark: 'You describe places well. Check your verb endings before you finish.'
    }),
    script(TWO, null, 6, {
      readName: 'Ishaan Rao', pages: [page('name-5'), page('second'), page('name-6'), page('second')], byClaude: undefined, reviewed: undefined, readAt: undefined, attempted: undefined, fixes: undefined, status: 'check',
      issues: [{ kind: 'filing', message: 'There are two names in this group of pages.', page: 2 }]
    })
  ]
}

/** The same pile while Claude is still on it. */
export function halfScripts(): Script[] {
  const [a, b, c, d] = doneScripts()
  const wait = (s: Script, status: Script['status']): Script => ({ ...s, status, marks: {}, remarks: {}, fixes: [], issues: [], overallRemark: '', readAt: undefined, byClaude: undefined, reviewed: undefined })
  return [a, b, wait(c, 'reading'), wait(d, 'queued')]
}
