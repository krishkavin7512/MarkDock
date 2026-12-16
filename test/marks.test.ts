import { describe, expect, it } from 'vitest'
import { DEFAULT_BOUNDARIES, gradeFor, paperTotal, questionMark, ranks, structureTotal, sumIssues } from '@shared/marks'
import { matchStudent, nameSimilarity } from '@shared/names'
import type { MarkCell, Script, TestStructure } from '@shared/types'

const cell = (value: number | null): MarkCell => ({ value, confidence: 'high', source: 'read' })
const structure: TestStructure = {
  confirmed: true, source: 'manual', total: null,
  questions: [
    { id: '1', label: 'Q1', max: 2, parts: [{ id: '1a', label: '1a', max: 1 }, { id: '1b', label: '1b', max: 1 }] },
    { id: '2', label: 'Q2', max: 10, parts: [] }
  ]
}
const script = (marks: Record<string, MarkCell>): Script => ({
  id: 's', testId: 't', batchId: 'b', studentId: null, readName: null, nameConfidence: 'high', pages: [],
  marks, remarks: {}, overallRemark: '', status: 'ok', issues: [], createdAt: 0
})

describe('marks', () => {
  it('uses the written question total, or adds up the parts', () => {
    expect(questionMark(script({ '1a': cell(1), '1b': cell(1) }), structure.questions[0])).toBe(2)
    expect(questionMark(script({ 1: cell(2) }), structure.questions[0])).toBe(2)
    expect(questionMark(script({ '1a': cell(1) }), structure.questions[0])).toBe(1)
    expect(questionMark(script({}), structure.questions[0])).toBeNull()
  })

  it('handles papers with only totals', () => {
    const s = script({ 1: cell(2), 2: cell(7) })
    expect(paperTotal(s, structure)).toBe(9)
    expect(sumIssues(s, structure)).toEqual([])
  })

  it('catches addition slips', () => {
    const parts = sumIssues(script({ '1a': cell(1), '1b': cell(1), 1: cell(1) }), structure)
    expect(parts[0].message).toContain('add up to 2')
    const total = sumIssues(script({ 1: cell(2), 2: cell(7), total: cell(10) }), structure)
    expect(total[0].message).toContain('total written on the paper is 10')
  })

  it('works out the paper maximum, grades and ranks', () => {
    expect(structureTotal(structure)).toBe(12)
    expect(gradeFor(91, DEFAULT_BOUNDARIES)).toBe('A*')
    expect(gradeFor(55, DEFAULT_BOUNDARIES)).toBe('D')
    expect(ranks([70, 80, 70, null, 90])).toEqual([3, 2, 3, null, 1])
  })
})

describe('names', () => {
  const roster = [
    { id: 'a', name: 'Meenakshi M V', aliases: [] },
    { id: 'b', name: 'Arjun A R', aliases: [] },
    { id: 'c', name: 'Arjun S', aliases: [] },
    { id: 'd', name: 'Lakshmi R', aliases: [] }
  ]
  it('matches handwritten names regardless of initials and order', () => {
    expect(nameSimilarity('M.V. Meenakshi', 'Meenakshi M V')).toBeGreaterThan(0.95)
    expect(matchStudent('M.V. Meenakshi', roster).student?.id).toBe('a')
    expect(matchStudent('R. Laksmi', roster).student?.id).toBe('d')
  })
  it('tells apart two students with the same first name by their initials', () => {
    const m = matchStudent('A.R. Arjun', roster)
    expect(m.student?.id).toBe('b')
  })
  it('is not sure about a name that fits nobody', () => {
    expect(matchStudent('Zainab', roster).sure).toBe(false)
  })
})
