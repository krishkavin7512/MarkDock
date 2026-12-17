import { describe, expect, it } from 'vitest'
import { isPdfOf, safeName, uniquePdf } from '../src/shared/files'
import { filingProblem, type FilingPage } from '../src/shared/filing'
import { boundariesFor, DEFAULT_BOUNDARIES, gradeFor } from '../src/shared/marks'

describe('readable PDF names', () => {
  it('makes names Windows accepts', () => {
    expect(safeName('Grade 10/A: "Mock"?')).toBe('Grade 10-A- -Mock--')
    expect(safeName('Unit test 3.  ')).toBe('Unit test 3')
    expect(safeName('   ')).toBe('-')
  })
  it('numbers a second script of the same student', () => {
    const taken = new Set<string>()
    expect(uniquePdf('Asha R', taken)).toBe('Asha R.pdf')
    expect(uniquePdf('asha r', taken)).toBe('asha r (2).pdf')
    expect(uniquePdf('Asha R', taken)).toBe('Asha R (3).pdf')
  })
  it('knows a student’s own files', () => {
    expect(isPdfOf('Asha R.pdf', 'Asha R')).toBe(true)
    expect(isPdfOf('Asha R (2).pdf', 'Asha R')).toBe(true)
    expect(isPdfOf('Asha Rao.pdf', 'Asha R')).toBe(false)
    expect(isPdfOf('Unknown student (ab12).pdf', 'Unknown student (ab12)')).toBe(true)
  })
})

const page = (kind: FilingPage['kind'], printedPage: number | null, studentName: string | null = null, blank = false): FilingPage => ({ kind, printedPage, studentName, blank })

describe('filing a pile under students', () => {
  it('accepts one student’s pages in order', () => {
    expect(filingProblem([page('first-page', 1, 'Asha R'), page('answer', 2), page('blank', null, null, true), page('answer', 3)])).toBeNull()
  })
  it('flags pages with no name page in front', () => {
    const p = filingProblem([page('answer', 3), page('answer', 4)])
    expect(p?.message).toBe('These 2 pages came with no name on the first page.')
    expect(p?.page).toBeUndefined()
  })
  it('finds where the page numbers start again', () => {
    const p = filingProblem([page('answer', 1), page('answer', 2), page('answer', 3), page('answer', 1), page('answer', 2), page('answer', 3)])
    expect(p?.page).toBe(3)
    expect(p?.message).toBe('These 6 pages came with no name on the first page, and the page numbers start again at page 4.')
  })
  it('finds a second name inside a student’s pages', () => {
    const p = filingProblem([page('first-page', 1, 'Asha R'), page('answer', 2, 'Asha'), page('answer', null, 'Meera Pillai'), page('answer', 2)])
    expect(p?.page).toBe(2)
    expect(p?.message).toContain('may be two students’ pages')
  })
  it('ignores a misread number that does not restart', () => {
    expect(filingProblem([page('first-page', 1, 'Asha R'), page('answer', 2), page('answer', 7), page('answer', 4)])).toBeNull()
  })
})

describe('grade boundaries per test', () => {
  const own = [{ grade: 'A', min: 70 }, { grade: 'B', min: 50 }, { grade: 'U', min: 0 }]
  it('uses the test’s own boundaries when it has them', () => {
    expect(gradeFor(72, boundariesFor({ gradeBoundaries: own }, DEFAULT_BOUNDARIES))).toBe('A')
    expect(gradeFor(72, boundariesFor({}, DEFAULT_BOUNDARIES))).toBe('B')
    expect(gradeFor(72, boundariesFor({ gradeBoundaries: [] }, DEFAULT_BOUNDARIES))).toBe('B')
  })
})
