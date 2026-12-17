/** File names for the readable Scripts folder: Scripts\<Year>\<Class>\<Test>\<Student>.pdf. */

/** A name Windows accepts as a file or folder name: no <>:"/\|?*, no trailing dots or spaces. */
export function safeName(s: string): string {
  return s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/[. ]+$/, '').trim() || '-'
}

/** "<base>.pdf", or "<base> (2).pdf", "<base> (3).pdf"… when taken (compared without case). Adds the result to taken. */
export function uniquePdf(base: string, taken: Set<string>): string {
  let name = `${base}.pdf`
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} (${n}).pdf`
  taken.add(name.toLowerCase())
  return name
}

/** Whether a file name is this base's PDF ("Asha R.pdf" or "Asha R (2).pdf"). */
export function isPdfOf(file: string, base: string): boolean {
  const esc = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${esc}( \\(\\d+\\))?\\.pdf$`, 'i').test(file)
}
