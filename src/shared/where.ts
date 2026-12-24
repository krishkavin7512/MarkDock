import type { Box, Issue, Script, TestStructure } from './types'

/** A place on a script's pages. Without a box, only the page is known. */
export interface Spot { page: number; box?: Box; key?: string }

/** Where a mark was written, or, if it has no place of its own, where its parts were. */
function markSpots(sc: Script, key: string, s: TestStructure): Spot[] {
  const at = (k: string): Spot[] => {
    const c = sc.marks[k]
    return c?.page !== undefined && sc.pages[c.page] ? [{ page: c.page, box: c.box, key: k }] : []
  }
  const own = at(key)
  return own.length ? own : (s.questions.find((q) => q.id === key)?.parts ?? []).flatMap((p) => at(p.id))
}

/** Question and part ids named in a note: "Q1", "Question 2(a)", "part 1r". Only ids the test has. */
function keysIn(text: string, s: TestStructure): string[] {
  const parts = new Set(s.questions.flatMap((q) => q.parts.map((p) => p.id))), questions = new Set(s.questions.map((q) => q.id))
  const out: string[] = []
  for (const m of text.matchAll(/\bq(?:uestion)?\.?\s*(\d+)(?:\s?\(?([a-z]{1,3})\b\)?)?|\b(\d+)([a-z]{1,3})\b/gi)) {
    const q = m[1] ?? m[3]!, part = q + (m[2] ?? m[4] ?? '').toLowerCase()
    const key = parts.has(part) ? part : m[1] && questions.has(q) ? q : null
    if (key && !out.includes(key)) out.push(key)
  }
  return out
}

const pagesIn = (text: string, count: number): number[] =>
  [...new Set([...text.matchAll(/\bpages?\s+(\d+)/gi)].map((m) => Number(m[1]) - 1))].filter((p) => p >= 0 && p < count)

/** Where to look for a problem, best place first. Empty when it isn't about any one place. */
export function whereIs(sc: Script, issue: Issue, s: TestStructure): Spot[] {
  switch (issue.kind) {
    case 'name': return sc.pages.length ? [sc.nameAt && sc.pages[sc.nameAt.page] ? sc.nameAt : { page: 0 }] : []
    case 'unreadable': return markSpots(sc, issue.question ?? '', s)
    case 'sum': {
      if (!issue.question) return [...markSpots(sc, 'total', s), ...s.questions.flatMap((q) => markSpots(sc, q.id, s))]
      const q = s.questions.find((x) => x.id === issue.question)
      const own = markSpots(sc, issue.question, s)
      return [...own, ...(q?.parts ?? []).flatMap((p) => markSpots(sc, p.id, s)).filter((x) => !own.some((o) => o.key === x.key))]
    }
    case 'other': {
      const marks = keysIn(issue.message, s).flatMap((k) => markSpots(sc, k, s))
      if (issue.page !== undefined && sc.pages[issue.page]) return [{ page: issue.page, box: issue.box ?? marks.find((m) => m.page === issue.page)?.box }]
      const pages = pagesIn(issue.message, sc.pages.length)
      if (!pages.length) return marks
      return pages.flatMap((p) => { const here = marks.filter((m) => m.page === p); return here.length ? here : [{ page: p }] })
    }
    default: return []
  }
}
