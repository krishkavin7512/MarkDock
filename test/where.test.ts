import { describe, expect, it } from 'vitest'
import type { Issue, Script, TestStructure } from '@shared/types'
import { whereIs } from '@shared/where'

const box = (x: number): { x: number; y: number; w: number; h: number } => ({ x, y: 1, w: 5, h: 5 })
const s = { total: 80, confirmed: true, source: 'question-paper', questions: [
  { id: '1', label: 'Q1', max: 40, parts: [{ id: '1r', label: 'Reading', max: 15 }, { id: '1w', label: 'Writing', max: 25 }] },
  { id: '5', label: 'Q5', max: 40, parts: [] }
] } as unknown as TestStructure
const cell = (page: number, x: number): object => ({ value: 20, confidence: 'high', source: 'read', page, box: box(x) })
const sc = { pages: Array(12).fill({}), marks: { 1: cell(2, 10), 5: cell(8, 50), total: cell(0, 90) } } as unknown as Script
const note = (message: string, more: Partial<Issue> = {}): ReturnType<typeof whereIs> => whereIs(sc, { kind: 'other', message, ...more }, s)
const q1 = { page: 2, box: box(10), key: '1' }, q5 = { page: 8, box: box(50), key: '5' }, total = { page: 0, box: box(90), key: 'total' }

describe('where a problem is', () => {
  it('finds a mark by its question, or by its parts', () => {
    expect(whereIs(sc, { kind: 'unreadable', question: '1', message: '' }, s)).toEqual([q1])
    const parts = { ...sc, marks: { '1r': cell(3, 1), '1w': cell(4, 2) } } as unknown as Script
    expect(whereIs(parts, { kind: 'sum', question: '1', message: '' }, s).map((x) => x.key)).toEqual(['1r', '1w'])
  })
  it('shows the total, then each question, when the total is wrong', () => {
    expect(whereIs(sc, { kind: 'sum', message: '' }, s)).toEqual([total, q1, q5])
  })
  it('works out the place from a note in words', () => {
    expect(note('The Question 1 mark on script page 3 looks overwritten.')).toEqual([q1])
    expect(note('There is a red note in the margin of script page 4.')).toEqual([{ page: 3 }])
    expect(note('Only question totals were written for Q1 and Q5.')).toEqual([q1, q5])
    expect(note('Q1 is fine, but see page 40.')).toEqual([q1])
    expect(note('The handwriting is faint.')).toEqual([])
  })
  it('uses the place Claude pointed to', () => {
    expect(note('Q1 looks overwritten.', { page: 4, box: box(7) })).toEqual([{ page: 4, box: box(7) }])
    expect(note('Q1 looks overwritten.', { page: 2 })).toEqual([{ page: 2, box: box(10) }])
  })
  it('shows the first page for a name', () => {
    expect(whereIs(sc, { kind: 'name', message: '' }, s)).toEqual([{ page: 0 }])
    expect(whereIs({ ...sc, nameAt: { page: 1, box: box(3) } }, { kind: 'name', message: '' }, s)).toEqual([{ page: 1, box: box(3) }])
  })
})
