import { describe, expect, it } from 'vitest'
import { applyAnswer, growStructure, learningNotes, normKey } from '@shared/reading'
import type { ClassRoom, Script, TestStructure } from '@shared/types'
import type { ScriptAnswer } from '@shared/ai'
import { parseRoster } from '../src/renderer/src/lib/roster'

const cls: ClassRoom = {
  id: 'c', yearId: 'y', name: '10 A',
  students: [
    { id: 's1', name: 'Meenakshi M V', aliases: [] },
    { id: 's2', name: 'Arjun A R', aliases: [] },
    { id: 's3', name: 'Anika Ravi', aliases: ['Ani R'] }
  ]
}
const structure: TestStructure = {
  questions: [
    { id: '1', label: 'Q1', max: 4, parts: [{ id: '1a', label: '1a', max: 2 }, { id: '1b', label: '1b', max: 2 }] },
    { id: '2', label: 'Q2', max: 6, parts: [] }
  ],
  total: 10, confirmed: true, source: 'question-paper'
}
const blank = (): Script => ({ id: 'x', testId: 't', batchId: 'b', studentId: null, readName: null, nameConfidence: 'low', pages: [], marks: {}, remarks: {}, overallRemark: '', status: 'reading', issues: [], createdAt: 0 })
const answer = (over: Partial<ScriptAnswer> = {}): ScriptAnswer => ({
  studentName: 'M.V. Meenakshi', nameConfidence: 'high', attempted: ['Q1', 'Q2'],
  marks: [
    { key: 'Q1(a)', value: 1, max: 2, page: 1, box: { x: 100, y: 200, w: 30, h: 30 }, confidence: 'high', note: null },
    { key: 'Q1 b', value: 2, max: 2, page: 1, box: null, confidence: 'high', note: null },
    { key: 'Q1', value: 3, max: 4, page: 1, box: null, confidence: 'high', note: null },
    { key: 'Q2', value: 5, max: 6, page: 2, box: null, confidence: 'high', note: null },
    { key: 'total', value: 8, max: 10, page: 2, box: null, confidence: 'high', note: null }
  ],
  remarks: [{ question: 'Q2', text: 'Thesis is too straightforward', page: 2 }, { question: null, text: 'Good effort', page: 2 }],
  summary: 'Clear answers; Q2 needs a sharper thesis.', problems: [], ...over
})

describe('normKey', () => {
  it('normalises question labels', () => {
    expect(normKey('Q1(a)')).toBe('1a')
    expect(normKey('1 A')).toBe('1a')
    expect(normKey('Question 3')).toBe('3')
    expect(normKey('Total')).toBe('total')
  })
})

describe('applyAnswer', () => {
  it('maps marks, scales boxes to the stored page and points at the right page', () => {
    const s = applyAnswer(blank(), answer(), [0, 3], [2, 2], structure, cls)
    expect(s.marks['1a']).toMatchObject({ value: 1, page: 0, box: { x: 200, y: 400, w: 60, h: 60 } })
    expect(s.marks['2'].page).toBe(3)
    expect(s.studentId).toBe('s1')
    expect(s.remarks['2']).toBe('Thesis is too straightforward')
    expect(s.overallRemark).toContain('Good effort')
    expect(s.status).toBe('ok')
  })
  it('flags an addition that does not add up and an unsure name', () => {
    const a = answer({ studentName: 'Rak', marks: [...answer().marks.filter((m) => m.key !== 'total'), { key: 'total', value: 9, max: 10, page: 2, box: null, confidence: 'high', note: null }] })
    const s = applyAnswer(blank(), a, [0, 1], [1, 1], structure, cls)
    expect(s.status).toBe('check')
    expect(s.issues.map((i) => i.kind)).toEqual(expect.arrayContaining(['name', 'sum']))
  })
  it('keeps marks she typed herself when the script is read again', () => {
    const before = { ...blank(), studentId: 's2', marks: { '2': { value: 6, confidence: 'high' as const, source: 'teacher' as const } } }
    const s = applyAnswer(before, answer({ studentName: null }), [0, 1], [1, 1], structure, cls)
    expect(s.marks['2'].value).toBe(6)
    expect(s.studentId).toBe('s2')
  })
  it('matches a name she taught it', () => {
    expect(applyAnswer(blank(), answer({ studentName: 'Ani R' }), [0], [1], structure, cls).studentId).toBe('s3')
  })
})

describe('growStructure', () => {
  it('learns questions and parts from a script when there is no question paper', () => {
    const empty: TestStructure = { questions: [], total: null, confirmed: false, source: 'none' }
    const g = growStructure(empty, answer())
    expect(g.questions.map((q) => q.id)).toEqual(['1', '2'])
    expect(g.questions[0].parts.map((p) => p.id)).toEqual(['1a', '1b'])
    expect(g.total).toBe(10)
    expect(g.source).toBe('answer-scripts')
    expect(growStructure(g, answer())).toBe(g)
  })
  it('leaves a confirmed structure alone', () => {
    expect(growStructure(structure, answer())).toBe(structure)
  })
})

describe('learningNotes', () => {
  it('turns repeated corrections into reading hints', () => {
    const at = 0, testId = 't'
    const notes = learningNotes({ corrections: [{ at, testId, field: 'mark:2', read: '9', correct: '4' }, { at, testId, field: 'mark:3', read: '9', correct: '4' }, { at, testId, field: 'mark:1', read: 'null', correct: '3' }], notes: ['I circle question totals'] })
    expect(notes[0]).toContain('read as 9 was really 4 (2 times)')
    expect(notes).toContain('I circle question totals')
    expect(notes).toHaveLength(2)
  })
})

describe('parseRoster', () => {
  it('reads pasted class lists in the usual shapes', () => {
    expect(parseRoster('Roll\tName\n1\tAnika Ravi\n2\tArjun A R')).toEqual([{ name: 'Anika Ravi', roll: '1' }, { name: 'Arjun A R', roll: '2' }])
    expect(parseRoster('1. Meenakshi M V\nRavi Kumar, 12\n\nMeera')).toEqual([{ name: 'Meenakshi M V', roll: '1' }, { name: 'Ravi Kumar', roll: '12' }, { name: 'Meera' }])
  })
})

describe('stack order', () => {
  it('turns round a stack that was fed in reverse (name pages last)', async () => {
    const { bestStack } = await import('@shared/order')
    // As scanned from the 48-page sample: each student's pages came out 5, 4, 7, 6 with the name on 6.
    const fed = [
      { id: 'a5', kind: 'answer', printedPage: 5 }, { id: 'a4', kind: 'answer', printedPage: 4 }, { id: 'a7', kind: 'answer', printedPage: 7 }, { id: 'a6', kind: 'first-page', printedPage: 6 },
      { id: 'b5', kind: 'answer', printedPage: 5 }, { id: 'b4', kind: 'answer', printedPage: 4 }, { id: 'b7', kind: 'answer', printedPage: 7 }, { id: 'b6', kind: 'first-page', printedPage: 6 }
    ]
    const best = bestStack([fed, [...fed].reverse()], (p) => p)
    expect(best[0].id).toBe('b6')
  })
  it('keeps a stack that is already in order', async () => {
    const { bestStack } = await import('@shared/order')
    const fed = [
      { id: 'a1', kind: 'first-page', printedPage: 1 }, { id: 'a2', kind: 'answer', printedPage: 2 }, { id: 'a3', kind: 'answer', printedPage: null },
      { id: 'b1', kind: 'first-page', printedPage: 1 }, { id: 'b2', kind: 'answer', printedPage: 2 }
    ]
    expect(bestStack([fed, [...fed].reverse()], (p) => p)[0].id).toBe('a1')
  })
  it('keeps the scan order when nothing tells them apart', async () => {
    const { bestStack } = await import('@shared/order')
    const fed = [{ id: 'x', kind: 'answer', printedPage: null }, { id: 'y', kind: 'answer', printedPage: null }]
    expect(bestStack([fed, [...fed].reverse()], (p) => p)[0].id).toBe('x')
  })
})
