import type { PageInfo } from './ai'
import { nameSimilarity } from './names'

/**
 * After a scanned pile is split into students at each name page, a group can
 * still be wrong: pages with no name page in front of them, or two students'
 * pages run together (the printed page numbers start again, or a later page
 * carries another name). Those go to Check as "Whose pages are these?".
 */
export interface FilingPage { kind: PageInfo['kind']; printedPage: number | null; blank: boolean; studentName: string | null }
export interface FilingProblem { message: string; /** 0-based page where a second student seems to start */ page?: number }

export function filingProblem(pages: FilingPage[]): FilingProblem | null {
  const written = pages.map((_, i) => i).filter((i) => !pages[i].blank)
  if (!written.length) return null
  const first = pages[written[0]]
  const noName = first.kind !== 'first-page'
  let cut: number | undefined
  let why = ''
  // Page numbers starting again: 1, 2, 3, 4, 1, 2…
  let last: number | null = null
  for (const i of written) {
    const n = pages[i].printedPage
    if (n === null) continue
    if (last !== null && n < last && n <= 2 && i > written[0]) { cut = i; why = `the page numbers start again at page ${i + 1}`; break }
    last = n
  }
  // Another student's name on a later page.
  if (cut === undefined && first.studentName) {
    for (const i of written.slice(1)) {
      const other = pages[i].studentName
      if (other && nameSimilarity(other, first.studentName) < 0.5) { cut = i; why = `page ${i + 1} has another name on it, “${other}”`; break }
    }
  }
  if (!noName && cut === undefined) return null
  const count = `These ${pages.length} page${pages.length === 1 ? '' : 's'}`
  const message = noName
    ? `${count} came with no name on the first page${why ? `, and ${why}` : ''}.`
    : `${count} may be two students’ pages: ${why}.`
  return cut === undefined ? { message } : { message, page: cut }
}
