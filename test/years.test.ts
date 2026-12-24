import { describe, expect, it } from 'vitest'
import { blankText } from '@shared/marks'
import { tidyName } from '@shared/names'
import type { Library, MarkCell, Script, TestStructure } from '@shared/types'
import { addYearAndClasses, findYear, yearKey } from '@shared/years'

let n = 0
const uid = (): string => `id${++n}`
const st = (name: string): { id: string; name: string; aliases: string[] } => ({ id: uid(), name, aliases: [] })
const lib: Library = {
  version: 1, years: [{ id: 'y', name: '2026-27' }], tests: [],
  classes: [{ id: 'c', yearId: 'y', name: 'Grade 10', students: [{ id: 's', name: 'Asha R', aliases: ['Asha'] }] }]
}

describe('running setup again', () => {
  it('knows the ways to write one school year', () => {
    for (const y of ['2026-27', '2026–27', '2026/27', ' 2026 - 2027 ']) expect(yearKey(y)).toBe('2026-27')
    expect(yearKey('2027-28')).not.toBe('2026-27')
    expect(findYear(lib.years, '2026–27')?.id).toBe('y')
    expect(findYear(lib.years, 'Summer')).toBeUndefined()
  })
  it('adds to the year and class that are there', () => {
    const r = addYearAndClasses(lib, '2026–27', [{ name: 'grade 10', students: [st('ASHA R'), st('Meera P')] }, { name: 'Grade 9', students: [] }], uid)
    expect(r.yearId).toBe('y')
    expect(r.firstClassId).toBe('c')
    expect(r.library.years).toHaveLength(1)
    expect(r.library.classes.map((c) => c.name)).toEqual(['Grade 10', 'Grade 9'])
    expect(r.library.classes[0].students.map((s) => s.name)).toEqual(['Asha R', 'Meera P'])
    expect(lib.classes[0].students).toHaveLength(1)
  })
  it('makes a new year when it is new', () => {
    const r = addYearAndClasses(lib, '2027–28', [{ name: 'Grade 10', students: [] }], uid)
    expect(r.library.years.map((y) => y.name)).toEqual(['2026-27', '2027–28'])
    expect(r.library.classes).toHaveLength(2)
    expect(r.library.classes[1].yearId).toBe(r.yearId)
  })
})

describe('names for the class list', () => {
  it('tidies capitals and dots', () => {
    expect(tidyName('ASHA  PILLAI R.')).toBe('Asha Pillai R')
    expect(tidyName('Asha McRae')).toBe('Asha McRae')
    expect(tidyName('M.V. MEERA')).toBe('M.V Meera')
  })
})

describe('cells without a mark', () => {
  const q = (id: string): TestStructure['questions'][number] => ({ id, label: `Q${id}`, max: 40, parts: [{ id: `${id}a`, label: 'A', max: 40 }] })
  const s: TestStructure = { total: 80, confirmed: true, source: 'question-paper', questions: ['1', '2', '3'].map(q) }
  const cell = (value: number): MarkCell => ({ value, confidence: 'high', source: 'read' })
  const sc = (attempted: string[] | undefined, marks: Record<string, MarkCell>): Script => ({ id: 'x', testId: 't', batchId: 'b', studentId: null, readName: null, nameConfidence: 'low', pages: [], marks, remarks: {}, overallRemark: '', status: 'ok', issues: [], createdAt: 0, attempted })
  it('says a question was not chosen when the paper is complete without it', () => {
    expect(blankText(sc(['1', '3'], { 1: cell(30), 3: cell(30) }), s.questions[1], s)).toBe('Not chosen')
  })
  it('says not answered when the student did too few', () => {
    expect(blankText(sc(['1'], { 1: cell(30) }), s.questions[1], s)).toBe('Not answered')
  })
  it('says no mark for an answered question without one', () => {
    expect(blankText(sc(['1', '3'], { 1: cell(30) }), s.questions[2], s)).toBe('No mark')
  })
  it('uses a dash for parts, and nothing for a script not read yet', () => {
    expect(blankText(sc(['1', '3'], {}), s.questions[0], s, true)).toBe('–')
    expect(blankText(sc(undefined, {}), s.questions[0], s)).toBe('')
  })
})
