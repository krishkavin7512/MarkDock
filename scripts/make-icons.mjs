// Draws MarkDock's app icon as PNGs with signed-distance shapes (anti-aliased, no image tools needed).
import { mkdirSync, writeFileSync } from 'node:fs'
import { PNG } from 'pngjs'

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

// Shapes in a 0..1 unit square.
const roundRect = (x, y, w, h, r) => (px, py) => {
  const cx = x + w / 2, cy = y + h / 2
  const qx = Math.abs(px - cx) - (w / 2 - r)
  const qy = Math.abs(py - cy) - (h / 2 - r)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}
const circle = (x, y, r) => (px, py) => Math.hypot(px - x, py - y) - r

function render(size, layers) {
  const png = new PNG({ width: size, height: size })
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0, g = 0, b = 0, a = 0
      const px = (i + 0.5) / size, py = (j + 0.5) / size
      for (const L of layers) {
        const d = L.shape(px, py) * size // distance in pixels
        const cov = Math.min(1, Math.max(0, 0.5 - d)) * (L.alpha ?? 1)
        if (cov <= 0) continue
        const [lr, lg, lb] = hex(L.color)
        r = lr * cov + r * (1 - cov)
        g = lg * cov + g * (1 - cov)
        b = lb * cov + b * (1 - cov)
        a = cov + a * (1 - cov)
      }
      const o = (j * size + i) * 4
      // Colours above are premultiplied by coverage; un-premultiply for PNG.
      png.data[o] = a ? Math.round(r / a) : 0
      png.data[o + 1] = a ? Math.round(g / a) : 0
      png.data[o + 2] = a ? Math.round(b / a) : 0
      png.data[o + 3] = Math.round(a * 255)
    }
  }
  return PNG.sync.write(png)
}

// Distance to a line segment, for strokes (a tick, a ring's pen line).
const segment = (ax, ay, bx, by, r) => (px, py) => {
  const dx = bx - ax, dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy)) - r
}
const ring = (x, y, r, w) => (px, py) => Math.abs(Math.hypot(px - x, py - y) - r) - w
const RED = '#e5484d'
// An answer sheet with written lines, a red tick and a circled mark in the margin.
const glyph = () => [
  { shape: roundRect(0.2, 0.13, 0.6, 0.74, 0.045), color: '#f4f4f4' },
  { shape: segment(0.4, 0.13, 0.4, 0.87, 0.006), color: '#d0d0d0' },
  ...[0.25, 0.35, 0.45, 0.55, 0.65, 0.75].map((y, k) => ({ shape: roundRect(0.45, y, k % 2 ? 0.22 : 0.28, 0.028, 0.014), color: '#9a9a9a' })),
  { shape: segment(0.5, 0.47, 0.57, 0.55, 0.03), color: RED },
  { shape: segment(0.57, 0.55, 0.72, 0.35, 0.03), color: RED },
  // a circled 7 in the margin
  { shape: ring(0.305, 0.69, 0.068, 0.014), color: RED },
  { shape: segment(0.28, 0.66, 0.333, 0.66, 0.012), color: RED },
  { shape: segment(0.333, 0.66, 0.298, 0.725, 0.012), color: RED }
]

mkdirSync('build', { recursive: true })
mkdirSync('src/renderer/src/assets', { recursive: true })
// Near-black tile with a thin grey edge, so it still shows on a dark taskbar.
const edge = { shape: roundRect(0.03, 0.03, 0.94, 0.94, 0.22), color: '#3a3a3a' }
const app = [edge, { shape: roundRect(0.037, 0.037, 0.926, 0.926, 0.213), color: '#0a0a0a' }, ...glyph()]
writeFileSync('build/icon.png', render(512, app))
writeFileSync('src/renderer/src/assets/icon.png', render(128, app))

// Windows icon with every size the taskbar, title bar, Start menu and Explorer ask for.
// Each entry is a PNG, which Windows has read inside .ico files since Vista.
const icoSizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]
const pngs = icoSizes.map((s) => render(s, app))
const header = Buffer.alloc(6 + 16 * pngs.length)
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(pngs.length, 4)
let offset = header.length
pngs.forEach((png, i) => {
  const e = 6 + i * 16, s = icoSizes[i]
  header.writeUInt8(s >= 256 ? 0 : s, e); header.writeUInt8(s >= 256 ? 0 : s, e + 1)
  header.writeUInt8(0, e + 2); header.writeUInt8(0, e + 3)
  header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6)
  header.writeUInt32LE(png.length, e + 8); header.writeUInt32LE(offset, e + 12)
  offset += png.length
})
writeFileSync('build/icon.ico', Buffer.concat([header, ...pngs]))

console.log('icons written to build/ and src/renderer/src/assets/')
