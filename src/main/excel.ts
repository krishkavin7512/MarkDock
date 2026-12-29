import ExcelJS from 'exceljs'
import { blankText, gradeFor, paperTotal, percentage, questionMark, ranks, stats, structureTotal } from '@shared/marks'
import type { ClassRoom, Script, Settings, Test } from '@shared/types'

/**
 * Exports a test's marks sheet: one row per student with every part, each
 * question's mark and remarks, the total, %, grade, rank and overall remark,
 * then a summary block. Cells read with low confidence are shaded amber.
 */
export async function exportTest(path: string, test: Test, cls: ClassRoom, scripts: Script[], settings: Settings): Promise<void> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'MarkDock'
  const ws = wb.addWorksheet(test.name.slice(0, 31) || 'Marks', { views: [{ state: 'frozen', xSplit: 2, ySplit: 2 }] })
  const s = test.structure
  const max = structureTotal(s)

  type Col = { header: string; sub: string; width: number; get: (sc: Script) => string | number | null; key?: string; wrap?: boolean }
  const cols: Col[] = [
    { header: 'Roll', sub: '', width: 8, get: (sc) => cls.students.find((st) => st.id === sc.studentId)?.roll ?? null },
    { header: 'Student', sub: '', width: 26, get: (sc) => cls.students.find((st) => st.id === sc.studentId)?.name ?? sc.readName ?? '(unknown)' }
  ]
  for (const q of s.questions) {
    for (const p of q.parts) cols.push({ header: q.label, sub: `${p.label}${p.max !== null ? ` /${p.max}` : ''}`, width: 7, key: p.id, get: (sc) => sc.marks[p.id]?.value ?? (blankText(sc, q, s, true) || null) })
    cols.push({ header: q.label, sub: `Total${q.max !== null ? ` /${q.max}` : ''}`, width: 13, key: q.id, get: (sc) => questionMark(sc, q) ?? (blankText(sc, q, s) || null) })
    cols.push({ header: q.label, sub: 'Remarks', width: 34, wrap: true, get: (sc) => sc.remarks[q.id] ?? null })
  }
  const totals = scripts.map((sc) => paperTotal(sc, s))
  const rk = ranks(totals)
  cols.push(
    { header: 'Total', sub: max !== null ? `/${max}` : '', width: 9, key: 'total', get: (sc) => paperTotal(sc, s) },
    { header: '%', sub: '', width: 7, get: (sc) => percentage(paperTotal(sc, s), max) },
    { header: 'Grade', sub: '', width: 7, get: (sc) => gradeFor(percentage(paperTotal(sc, s), max), test.gradeBoundaries ?? settings.gradeBoundaries) },
    { header: 'Rank', sub: '', width: 6, get: (sc) => rk[scripts.indexOf(sc)] },
    { header: 'Overall remarks', sub: '', width: 50, wrap: true, get: (sc) => sc.overallRemark || null }
  )

  if (scripts.some((sc) => sc.byClaude)) cols.push({ header: 'Marked by', sub: '', width: 24, get: (sc) => (!sc.byClaude ? 'Teacher' : sc.reviewed ? 'Claude, checked' : 'Claude, not checked yet') })

  ws.columns = cols.map((c) => ({ width: c.width }))
  const h1 = ws.addRow(cols.map((c) => c.header))
  const h2 = ws.addRow(cols.map((c) => c.sub))
  // Merge repeated question headers across their columns.
  let start = 1
  for (let i = 1; i <= cols.length; i++) {
    if (i === cols.length || cols[i].header !== cols[start - 1].header) {
      if (i > start) ws.mergeCells(1, start, 1, i)
      start = i + 1
    }
  }
  for (const r of [h1, h2]) r.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF262626' } }
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  })

  const sorted = [...scripts].sort((a, b) => {
    const na = cls.students.findIndex((st) => st.id === a.studentId), nb = cls.students.findIndex((st) => st.id === b.studentId)
    return (na < 0 ? 1e6 : na) - (nb < 0 ? 1e6 : nb)
  })
  for (const sc of sorted) {
    const row = ws.addRow(cols.map((c) => c.get(sc)))
    cols.forEach((c, i) => {
      const cell = row.getCell(i + 1)
      cell.alignment = { vertical: 'top', wrapText: !!c.wrap, horizontal: c.wrap || i < 2 ? 'left' : 'center' }
      const m = c.key ? sc.marks[c.key] : undefined
      if (m && ((m.confidence !== 'high' && m.source === 'read') || (m.confidence === 'low' && m.source === 'claude'))) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFE8B0' } }
    })
  }

  ws.addRow([])
  const st = stats(totals)
  const summary: [string, string | number | null][] = [
    ['Students', st.count], ['Average', st.average], ['Highest', st.highest], ['Lowest', st.lowest], ['Out of', max]
  ]
  for (const [k, v] of summary) { const r = ws.addRow(['', k, v]); r.getCell(2).font = { bold: true } }

  await wb.xlsx.writeFile(path)
}
