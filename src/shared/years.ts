import type { ClassRoom, Library, Student, Year } from './types'

/** "2026-27", "2026–27", "2026/2027" and "2026 - 27" are all the same school year. */
export function yearKey(name: string): string {
  const t = name.trim().toLowerCase().replace(/\s+/g, ' ')
  const m = /^(\d{4})\s*[-‐‑‒–—−/]\s*(\d{4}|\d{2})$/.exec(t)
  return m ? `${m[1]}-${m[2].slice(-2)}` : t
}

export const findYear = (years: Year[], name: string): Year | undefined => years.find((y) => yearKey(y.name) === yearKey(name))

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * What setup adds to the library: the year and its classes. Setup can be run
 * again on a library that has them already, so a year or class that is there
 * is used as it is, and only students missing from a class are added.
 */
export function addYearAndClasses(l: Library, yearName: string, rooms: { name: string; students: Student[] }[], uid: () => string): { library: Library; yearId: string; firstClassId?: string } {
  const old = findYear(l.years, yearName)
  const yearId = old?.id ?? uid()
  const classes: ClassRoom[] = [...l.classes]
  let firstClassId: string | undefined
  for (const r of rooms) {
    const i = classes.findIndex((c) => c.yearId === yearId && same(c.name, r.name))
    if (i < 0) classes.push({ id: uid(), yearId, name: r.name.trim(), students: r.students })
    else classes[i] = { ...classes[i], students: [...classes[i].students, ...r.students.filter((s) => !classes[i].students.some((x) => same(x.name, s.name)))] }
    firstClassId ??= classes[i < 0 ? classes.length - 1 : i].id
  }
  return { library: { ...l, years: old ? l.years : [...l.years, { id: yearId, name: yearName.trim() }], classes }, yearId, firstClassId }
}
