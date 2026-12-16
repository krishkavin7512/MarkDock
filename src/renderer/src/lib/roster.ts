import type { Student } from '@shared/types'

/**
 * Class lists pasted from anywhere: one student per line, with or without a
 * roll number before or after the name ("12 Anika R", "Anika R, 12",
 * "12<TAB>Anika R" from Excel). Header lines like "Name" or "Roll" are skipped.
 */
export function parseRoster(text: string): { name: string; roll?: string }[] {
  const out: { name: string; roll?: string }[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || /^(s\.?\s*no|sl|roll|name|student|adm)/i.test(line) && !/\d/.test(line.replace(/^(s\.?\s*no|sl)/i, ''))) continue
    const cells = line.split(/\t|\s{2,}|,|;|\s-\s|\|/).map((c) => c.trim()).filter(Boolean)
    let roll: string | undefined
    let nameParts = cells
    const isNum = (c: string): boolean => /^[A-Z]{0,3}\d[\w/-]*\.?$/i.test(c) && /\d/.test(c)
    if (cells.length > 1) {
      if (isNum(cells[0])) { roll = cells[0].replace(/\.$/, ''); nameParts = cells.slice(1) }
      else if (isNum(cells[cells.length - 1])) { roll = cells[cells.length - 1].replace(/\.$/, ''); nameParts = cells.slice(0, -1) }
    } else {
      const m = /^(\d+)[.)]?\s+(.+)$/.exec(line) ?? /^(.+?)\s+(\d+)$/.exec(line)
      if (m) { const [a, b] = /^\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]]; roll = a; nameParts = [b] }
    }
    const name = nameParts.filter((c) => !isNum(c)).join(' ').replace(/\s+/g, ' ').trim()
    if (name && /[a-z]/i.test(name)) out.push(roll ? { name, roll } : { name })
  }
  return out
}

export const toStudents = (rows: { name: string; roll?: string | null }[]): Student[] =>
  rows.map((r) => ({ id: crypto.randomUUID(), name: r.name, roll: r.roll ?? undefined, aliases: [] }))
