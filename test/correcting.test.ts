import { describe, expect, it } from 'vitest'
import { afterRestart, applyCorrection, guideKey, missingForMarking, pagesToMark, waitingForClaude } from '../src/shared/correcting'
import { approve, landed, refreshIssues } from '../src/shared/checking'
import { paperTotal, questionMark } from '../src/shared/marks'
import type { CorrectionAnswer } from '../src/shared/ai'
import type { ClassRoom, Script, ScriptPage, Test, TestStructure } from '../src/shared/types'

const structure: TestStructure = {
  total: 80, confirmed: true, source: 'question-paper', choiceNote: 'Answer Q1 and one of Q2 or Q3',
  questions: [
    { id: '1', label: 'Q1', max: 40, parts: [{ id: '1r', label: 'Reading', max: 15 }, { id: '1w', label: 'Writing', max: 25 }] },
    { id: '2', label: 'Q2', max: 40, parts: [{ id: '2c', label: 'Content', max: 16 }, { id: '2s', label: 'Style', max: 24 }] },
    { id: '3', label: 'Q3', max: 40, parts: [{ id: '3c', label: 'Content', max: 16 }, { id: '3s', label: 'Style', max: 24 }] }
  ]
}
const cls: ClassRoom = { id: 'c', yearId: 'y', name: '10 A', students: [{ id: 's1', name: 'Aditi Sen', aliases: [] }, { id: 's2', name: 'Neel Shah', aliases: [] }] }
const page = (more: Partial<ScriptPage> = {}): ScriptPage => ({ file: 'p.jpg', width: 1400, height: 1980, blank: false, redInk: 0, ...more })
const script = (more: Partial<Script> = {}): Script => ({
  id: 'x', testId: 't', batchId: 'b', studentId: null, readName: null, nameConfidence: 'low', pages: [page(), page(), page()],
  marks: {}, remarks: {}, overallRemark: '', status: 'reading', issues: [], createdAt: 1, ...more
})
const answer = (more: Partial<CorrectionAnswer> = {}): CorrectionAnswer => ({
  studentName: 'Aditi Sen', nameConfidence: 'high', nameAt: { page: 1, box: { x: 10, y: 10, w: 100, h: 20 } }, attempted: ['1', '2'],
  fixes: [], overall: 'You write clearly.', problems: [],
  marks: [
    { key: '1r', reason: 'Level 4', mark: 9, confidence: 'high' }, { key: '1w', reason: 'Level 4', mark: 15, confidence: 'high' },
    { key: '2c', reason: 'Level 3', mark: 8, confidence: 'high' }, { key: '2s', reason: 'Level 3', mark: 12, confidence: 'high' }
  ],
  remarks: [{ question: '1', text: 'You use the texts well.', endPage: 2, endY: 900 }, { question: 'Q2', text: 'You set the scene.', endPage: 3, endY: 5000 }],
  ...more
})
const run = (a: CorrectionAnswer, sc = script(), sent = [0, 1, 2]): Script => applyCorrection(sc, a, sent, sent.map(() => 1400 / 1100), structure, cls)

describe('Claude marking a script', () => {
  it('fills in parts, totals, remarks and the student, and waits for Looks right', () => {
    const sc = run(answer())
    expect(sc.marks['1r']).toMatchObject({ value: 9, source: 'claude', note: 'Level 4' })
    expect(questionMark(sc, structure.questions[0])).toBe(24)
    expect(questionMark(sc, structure.questions[2])).toBeNull()
    expect(paperTotal(sc, structure)).toBe(44)
    expect(sc.remarks).toEqual({ 1: 'You use the texts well.', 2: 'You set the scene.' })
    expect(sc.studentId).toBe('s1')
    expect(sc.issues.map((i) => i.kind)).toEqual(['review'])
    expect(sc.status).toBe('check')
    const ok = approve(sc)
    expect(ok).toMatchObject({ status: 'ok', reviewed: true, byClaude: true })
    expect(refreshIssues(ok, structure, cls).status).toBe('ok')
  })

  it('never goes over a maximum, and flags the mark', () => {
    const sc = run(answer({ marks: [{ key: '1r', reason: '', mark: 19, confidence: 'high' }] }))
    expect(sc.marks['1r']).toMatchObject({ value: 15, confidence: 'low' })
    expect(sc.issues.some((i) => i.kind === 'unreadable' && i.question === '1r')).toBe(true)
  })

  it('keeps the marks she typed when a script is marked again', () => {
    const sc = run(answer(), script({ marks: { '1w': { value: 20, confidence: 'high', source: 'teacher' }, '3c': { value: 4, confidence: 'high', source: 'claude' } } }))
    expect(sc.marks['1w']).toMatchObject({ value: 20, source: 'teacher' })
    expect(sc.marks['3c']).toBeUndefined()
  })

  it('ignores a question total given next to its parts', () => {
    const sc = run(answer({ marks: [...answer().marks, { key: '1', reason: '', mark: 30, confidence: 'high' }] }))
    expect(sc.marks['1']).toBeUndefined()
    expect(questionMark(sc, structure.questions[0])).toBe(24)
  })

  it('flags an answered question without a mark, and settles it once she types one', () => {
    const sc = run(answer({ marks: answer().marks.slice(0, 2) }))
    const flag = (s: Script): boolean => s.issues.some((i) => i.question === '2' && i.kind === 'other')
    expect(flag(sc)).toBe(true)
    const typed = refreshIssues({ ...sc, marks: { ...sc.marks, '2c': { value: 8, confidence: 'high', source: 'teacher' }, '2s': { value: 9, confidence: 'high', source: 'teacher' } } }, structure, cls)
    expect(flag(typed)).toBe(false)
    expect(typed.issues.at(-1)?.kind).toBe('review')
  })

  it('flags more answers than the paper asks for', () => {
    const sc = run(answer({ attempted: ['1', '2', '3'], marks: [...answer().marks, { key: '3c', reason: '', mark: 5, confidence: 'high' }] }))
    expect(sc.issues.some((i) => /more questions than/.test(i.message))).toBe(true)
  })
})

describe('corrections on the page', () => {
  const fix = (p: number, box: number[], wrote: string, better = 'x'): CorrectionAnswer['fixes'][number] => ({ question: '1', page: p, box, wrote, better, why: 'w', kind: 'error' })

  it('numbers them in reading order on the right script pages', () => {
    const sc = run(answer({ fixes: [fix(2, [500, 304, 60, 20], 'second'), fix(2, [100, 300, 60, 20], 'first'), fix(1, [100, 900, 60, 20], 'zero')] }), script({ pages: [page(), page(), page(), page()] }), [0, 3])
    expect(sc.fixes!.map((f) => [f.n, f.wrote, f.page])).toEqual([[1, 'zero', 0], [2, 'first', 3], [3, 'second', 3]])
    expect(sc.fixes![1].box).toEqual({ x: 127, y: 382, w: 76, h: 25 })
  })

  it('drops the ones that say nothing or point nowhere, and keeps boxes on the page', () => {
    const sc = run(answer({ fixes: [fix(9, [1, 1, 1, 1], 'a'), fix(1, [1, 1], 'b'), fix(1, [1, 1, 5, 5], 'same', 'same'), fix(1, [1080, 1550, 300, 90], 'edge')] }))
    expect(sc.fixes).toHaveLength(1)
    const { x, y, w, h } = sc.fixes![0].box
    expect(x + w).toBeLessThanOrEqual(1400)
    expect(y + h).toBeLessThanOrEqual(1980)
  })

  it('remembers where each answer ends, inside the page', () => {
    expect(run(answer()).ends).toEqual({ 1: { page: 1, y: 1145 }, 2: { page: 2, y: 1980 } })
  })
})

describe('before marking', () => {
  const test = (more: Partial<Test> = {}): Test => ({ id: 't', classId: 'c', name: 'Mock', structure, createdAt: 1, ...more })
  const paper = (addedAt: number): Test['markScheme'] => ({ file: 'f', pages: 2, addedAt })

  it('needs the question paper and the mark scheme, not the insert', () => {
    expect(missingForMarking(test())).toEqual(['question paper', 'mark scheme'])
    expect(missingForMarking(test({ questionPaper: paper(1), markScheme: paper(2) }))).toEqual([])
  })

  it('makes a new guide when a paper or a maximum changes', () => {
    const t = test({ questionPaper: paper(1), markScheme: paper(2) })
    expect(guideKey({ ...t, name: 'Other', structure: { ...structure, confirmed: false } })).toBe(guideKey(t))
    expect(guideKey({ ...t, insert: paper(3) })).not.toBe(guideKey(t))
    expect(guideKey({ ...t, structure: { ...structure, questions: structure.questions.map((q) => ({ ...q, max: 30 })) } })).not.toBe(guideKey(t))
  })

  it('sends the first page and every page with handwriting', () => {
    expect(pagesToMark([page({ written: false }), page({ written: true }), page({ written: false }), page({ blank: true }), page()])).toEqual([0, 1, 4])
  })
})

describe('closing MarkDock halfway', () => {
  it('keeps the pages waiting, and puts back a script that was being marked again', () => {
    const [cut, again, done] = afterRestart([script({ status: 'queued' }), { ...run(answer()), status: 'reading' }, script({ status: 'ok' })])
    expect(waitingForClaude(cut)).toBe(true)
    expect(cut.status).toBe('check')
    expect(again.status).toBe('check')
    expect(waitingForClaude(again)).toBe(false)
    expect(done.status).toBe('ok')
  })
})

describe('while Claude is on a script', () => {
  it('scales each page by its own size', () => {
    const a = answer({ fixes: [1, 2].map((n) => ({ question: '1', page: n, box: [100, 200, 50, 20], wrote: `teh${n}`, better: 'the', why: 'spelling', kind: 'error' as const })) })
    const sc = applyCorrection(script({ pages: [page(), page({ width: 1100, height: 1500 })] }), a, [0, 1], [1400 / 1100, 1], structure, cls)
    expect(sc.fixes!.map((f) => [f.page, f.box.x, f.box.y])).toEqual([[0, 127, 255], [1, 100, 200]])
  })
  it('keeps a waiting script waiting when she says whose it is', () => {
    expect(refreshIssues(script({ status: 'queued', studentId: 's2' }), structure, cls).status).toBe('queued')
  })
  it('keeps the student she chose meanwhile, and drops the note about the name', () => {
    const before = script(), done = run(answer({ studentName: 'A. Unknown' }))
    expect(done.issues.map((i) => i.kind)).toContain('name')
    const sc = landed({ ...before, studentId: 's2', pdf: 'moved.pdf' }, before, done, structure, cls)
    expect(sc).toMatchObject({ studentId: 's2', pdf: 'moved.pdf', status: 'check' })
    expect(sc.issues.map((i) => i.kind)).toEqual(['review'])
  })
  it('takes the student Claude found when she chose nobody', () => {
    const before = script()
    expect(landed(before, before, run(answer()), structure, cls).studentId).toBe('s1')
  })
})
