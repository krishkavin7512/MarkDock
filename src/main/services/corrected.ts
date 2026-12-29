import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib'
import { pagesToMark } from '@shared/correcting'
import { paperTotal, questionMark, structureTotal } from '@shared/marks'
import type { LineFix, Script, Test } from '@shared/types'

/**
 * The corrected copy of a script: each page as scanned with the corrections
 * written on it in red, the numbered reasons beside it, the marks where each
 * answer ends, and a last page with the marks and remarks.
 */

const DPI = 170
const PT = 72 / DPI
const PANEL = 236
const RED = rgb(0.82, 0.07, 0.07), AMBER = rgb(0.7, 0.33, 0.02), INK = rgb(0.1, 0.1, 0.1), GREY = rgb(0.42, 0.42, 0.42), WHITE = rgb(1, 1, 1), LINE = rgb(0.85, 0.85, 0.85)
const colour = (f: LineFix): RGB => (f.kind === 'error' ? RED : AMBER)

/** The PDF's built-in fonts only have the Windows-1252 characters; anything else would stop the PDF being made. */
const EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ')
export const ansi = (s: string): string => [...s.replace(/\s+/g, ' ').replace(/→/g, '>').replace(/[−‐‑]/g, '-')]
  .map((c) => { const n = c.codePointAt(0)!; return (n >= 32 && n < 127) || (n >= 160 && n < 256) || EXTRA.has(c) ? c : '?' }).join('')

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of ansi(text).split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (line && font.widthOfTextAtSize(next, size) > width) { out.push(line); line = word } else line = next
  }
  return line ? [...out, line] : out
}

interface Fonts { plain: PDFFont; bold: PDFFont; slant: PDFFont }
interface Row { text: string; font: PDFFont; colour: RGB; indent: number }

/** One correction as it reads in the list: what they wrote, what it should be, why. */
function rowsFor(f: LineFix, fonts: Fonts, size: number, width: number): Row[] {
  const indent = size * 2.1
  const head = wrap(`“${f.wrote}” > ${f.better || '(leave it out)'}`, fonts.bold, size, width - indent).map((text) => ({ text, font: fonts.bold, colour: colour(f), indent }))
  return [...head, ...wrap(f.why, fonts.plain, size, width - indent).map((text) => ({ text, font: fonts.plain, colour: INK, indent }))]
}

const circled = (page: PDFPage, n: number, x: number, y: number, r: number, c: RGB, font: PDFFont): void => {
  const t = String(n), size = r * 1.25
  page.drawCircle({ x, y, size: r, color: c })
  page.drawText(t, { x: x - font.widthOfTextAtSize(t, size) / 2, y: y - size * 0.35, size, font, color: WHITE })
}

/** A mark in a ring, the way a teacher writes it, with its parts underneath. */
function ringed(page: PDFPage, mark: string, parts: string[], cx: number, cy: number, fonts: Fonts): void {
  const size = 13, w = fonts.bold.widthOfTextAtSize(mark, size)
  page.drawEllipse({ x: cx, y: cy, xScale: w / 2 + 8, yScale: 14, borderColor: RED, borderWidth: 1.4, color: WHITE, opacity: 0.85 })
  page.drawText(mark, { x: cx - w / 2, y: cy - size * 0.35, size, font: fonts.bold, color: RED })
  parts.forEach((p, i) => page.drawText(p, { x: cx - fonts.bold.widthOfTextAtSize(p, 7) / 2, y: cy - 24 - i * 9, size: 7, font: fonts.bold, color: RED }))
}

export async function buildCorrected(sc: Script, test: Test, student: string, read: (file: string) => Promise<Uint8Array>): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(ansi(`${student} - ${test.name} (corrected)`))
  doc.setProducer('MarkDock')
  doc.setCreator('MarkDock')
  const fonts: Fonts = { plain: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold), slant: await doc.embedFont(StandardFonts.HelveticaBoldOblique) }
  const s = test.structure, fixes = sc.fixes ?? []
  const total = paperTotal(sc, s), max = structureTotal(s)
  const shown = [...new Set([...pagesToMark(sc.pages), ...fixes.map((f) => f.page)])].sort((a, b) => a - b)

  for (const i of shown) {
    const src = sc.pages[i], w = src.width * PT, h = src.height * PT
    const here = fixes.filter((f) => f.page === i)
    const page = doc.addPage([here.length ? w + PANEL : w, h])
    page.drawImage(await doc.embedJpg(await read(src.file)), { x: 0, y: 0, width: w, height: h })

    /* On the page: the words underlined, the correction written above them, and its number. */
    for (const f of here) {
      const x = f.box.x * PT, top = h - f.box.y * PT, bw = f.box.w * PT, bottom = top - f.box.h * PT, c = colour(f)
      page.drawLine({ start: { x, y: bottom - 0.5 }, end: { x: x + bw, y: bottom - 0.5 }, thickness: 1.1, color: c, dashArray: f.kind === 'improve' ? [3, 2] : undefined })
      circled(page, f.n, x - 1, top + 2, 4.6, c, fonts.bold)
      // Room for the words: up to the next correction on this line, or the edge of the paper.
      const right = Math.min(w - 8, ...here.filter((o) => o !== f && Math.abs(o.box.y - f.box.y) < src.height * 0.012 && o.box.x > f.box.x).map((o) => o.box.x * PT - 8))
      const text = ansi(f.better), size = 7.5
      if (text && f.better.length <= 40 && x + 6 + fonts.slant.widthOfTextAtSize(text, size) <= right) {
        page.drawText(text, { x: x + 6, y: top + 0.5, size, font: fonts.slant, color: c })
      }
    }

    /* The marks, where each answer ends. */
    for (const q of s.questions) {
      const end = sc.ends?.[q.id], m = questionMark(sc, q)
      if (!end || end.page !== i || m === null) continue
      const parts = q.parts.filter((p) => sc.marks[p.id]?.value != null).map((p) => ansi(`${p.label.split(' ')[0]} ${sc.marks[p.id].value}${p.max !== null ? `/${p.max}` : ''}`))
      ringed(page, `${m}${q.max !== null ? `/${q.max}` : ''}`, parts, 38, Math.max(30 + parts.length * 9, h - end.y * PT - 6), fonts)
    }
    if (i === shown[0] && total !== null) ringed(page, `${total}${max !== null ? `/${max}` : ''}`, ['TOTAL'], w - 60, h - 40, fonts)

    /* Beside the page: every correction with its reason. */
    if (!here.length) continue
    page.drawLine({ start: { x: w, y: 0 }, end: { x: w, y: h }, thickness: 0.7, color: LINE })
    const height = (size: number): number => here.reduce((n, f) => n + rowsFor(f, fonts, size, PANEL - 24).length * size * 1.22 + size * 0.6, 0)
    const size = [8.5, 8, 7.5, 7, 6.5].find((z) => height(z) <= h - 48) ?? 6.5
    let on = page, left = w + 12, y = h - 26
    for (const f of here) {
      const rows = rowsFor(f, fonts, size, PANEL - 24), need = rows.length * size * 1.22
      if (y - need < 20) { on = doc.addPage([w + PANEL, h]); left = 24; y = h - 40; on.drawText(ansi(`Corrections for page ${i + 1}, continued`), { x: 24, y, size: 9, font: fonts.bold, color: GREY }); y -= 18 }
      circled(on, f.n, left + size * 0.6, y + size * 0.32, size * 0.68, colour(f), fonts.bold)
      for (const r of rows) { on.drawText(r.text, { x: left + r.indent, y, size, font: r.font, color: r.colour }); y -= size * 1.22 }
      y -= size * 0.6
    }
  }

  /* Last page: the marks with their reasons, and the remarks. */
  const W = 595.28, H = 841.89, M = 48
  let page = doc.addPage([W, H]), y = H - M - 8
  const room = (n: number): void => { if (y - n < M) { page = doc.addPage([W, H]); y = H - M - 8 } }
  const write = (text: string, font: PDFFont, size: number, c: RGB, x = M, width = W - 2 * M): void => {
    for (const l of wrap(text, font, size, width)) { room(size); page.drawText(l, { x, y, size, font, color: c }); y -= size * 1.4 }
  }
  write(student, fonts.bold, 17, INK)
  write([test.name, test.paperCode, test.date].filter(Boolean).join('  ·  '), fonts.plain, 10, GREY)
  y -= 8
  if (total !== null) { write(`Total: ${total}${max !== null ? ` out of ${max}` : ''}`, fonts.bold, 14, RED); y -= 6 }
  for (const q of s.questions) {
    const m = questionMark(sc, q), remark = sc.remarks[q.id]
    if (m === null && !remark) continue
    room(60)
    page.drawLine({ start: { x: M, y: y + 6 }, end: { x: W - M, y: y + 6 }, thickness: 0.7, color: LINE })
    y -= 10
    write(`${q.label}${m !== null ? `: ${m}${q.max !== null ? `/${q.max}` : ''}` : ''}`, fonts.bold, 11.5, INK)
    for (const p of q.parts.length ? q.parts : [q]) {
      const c = sc.marks[p.id]
      if (c?.value == null) continue
      if (q.parts.length) write(`${p.label}: ${c.value}${p.max !== null ? `/${p.max}` : ''}`, fonts.bold, 10, RED, M + 10, W - 2 * M - 10)
      if (c.note && c.source === 'claude') write(c.note, fonts.plain, 9.5, GREY, M + 10, W - 2 * M - 10)
      y -= 3
    }
    if (remark) { y -= 4; write(remark, fonts.plain, 10.5, INK) }
    y -= 8
  }
  if (sc.overallRemark) {
    room(60)
    page.drawLine({ start: { x: M, y: y + 6 }, end: { x: W - M, y: y + 6 }, thickness: 0.7, color: LINE })
    y -= 10
    write('Overall', fonts.bold, 11.5, INK)
    write(sc.overallRemark, fonts.plain, 10.5, INK)
  }
  if (sc.byClaude && !sc.reviewed) { y -= 12; write('Marked by Claude. Not checked by the teacher yet.', fonts.plain, 9, GREY) }
  return doc.save()
}
