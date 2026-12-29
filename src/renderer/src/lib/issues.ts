import type { Issue, Script, Test } from '@shared/types'

/** What still needs her on a script, oldest problem first. */
export const openIssues = (sc: Script): Issue[] => sc.issues.filter((i) => !i.resolved)

/** "Q2 b" for part 2b, "Q4" for question 4, "Total" for the paper total. */
export function markLabel(key: string, test: Test): string {
  if (key === 'total') return 'Total'
  const q = test.structure.questions.find((x) => x.id === key)
  if (q) return q.label
  const owner = test.structure.questions.find((x) => x.parts.some((p) => p.id === key))
  if (owner) return `Q${owner.id} ${key.startsWith(owner.id) ? key.slice(owner.id.length) : key}`.trim()
  return key
}

/** The one-line reason a script is in Check, as the lists show it. */
export function reason(sc: Script, test: Test): string {
  const i = openIssues(sc)[0]
  if (sc.status === 'error') return i?.kind === 'unmarked' ? 'Claude couldn’t mark this script' : 'Claude couldn’t read this script'
  if (!i) return 'To check'
  switch (i.kind) {
    case 'filing': return 'Whose pages are these?'
    case 'name': return sc.readName ? 'Name not found in the class list' : 'No name on the script'
    case 'sum': return i.question ? `${markLabel(i.question, test)} doesn’t add up` : 'The total doesn’t add up'
    case 'unreadable': return sc.marks[i.question ?? '']?.source === 'claude' ? `Claude isn’t sure of ${markLabel(i.question ?? '', test)}` : `${markLabel(i.question ?? '', test)} is hard to read`
    case 'unmarked': return 'Not marked yet'
    case 'limit': return 'Claude hasn’t done this one yet'
    case 'review': return 'Marked by Claude'
    default: return `Claude’s note: ${i.message.replace(/^Claude couldn.t read this script: /, '')}`
  }
}

export type Tone = 'g' | 'a' | 'r' | 'n'
export const scriptTone = (sc: Script): Tone => (sc.status === 'error' ? 'r' : sc.status === 'check' ? 'a' : sc.status === 'ok' ? 'g' : 'n')
