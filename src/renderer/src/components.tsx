import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Info, Loader2, Plus, X } from 'lucide-react'
import type { GradeBoundary, LineFix, ScriptPage, Box } from '@shared/types'

/* Small building blocks for the v0.2 look: see docs/REDESIGN.md section 4. */

export const Spinner = ({ size = 13 }: { size?: number }): React.JSX.Element => <Loader2 size={size} className="spin" />

export type Tone = 'g' | 'a' | 'r' | 'n'
export const Dot = ({ tone }: { tone: Tone }): React.JSX.Element => <span className={`dot ${tone === 'n' ? '' : tone}`} />

/** A 28px icon-only button with a hover label. */
export function IconBtn({ icon, tip, onClick, disabled, sm, left }: { icon: ReactNode; tip: string; onClick?: () => void; disabled?: boolean; sm?: boolean; left?: boolean }): React.JSX.Element {
  return <button type="button" className={`btn icon ghost ${sm ? 'sm' : ''}`} data-tip={tip} data-tip-left={left ? '' : undefined} aria-label={tip} disabled={disabled} onClick={onClick}>{icon}</button>
}

export function Notice({ tone, children, action, icon }: { tone?: 'a' | 'r'; children: ReactNode; action?: ReactNode; icon?: ReactNode }): React.JSX.Element {
  return (
    <div className={`note ${tone ?? ''}`}>
      {icon ?? (tone ? <AlertTriangle size={15} /> : <Info size={15} />)}
      <div>{children}</div>
      {action}
    </div>
  )
}

export function Empty({ icon, title, children, action }: { icon: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode }): React.JSX.Element {
  return <div className="empty"><div>{icon}<h3>{title}</h3>{children && <p>{children}</p>}{action}</div></div>
}

export function Field({ label, children, style }: { label: ReactNode; children: ReactNode; style?: React.CSSProperties }): React.JSX.Element {
  return <label className="field" style={style}><span>{label}</span>{children}</label>
}

export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }): React.JSX.Element {
  return (
    <div className="seg" role="radiogroup">
      {options.map((o) => <button type="button" key={String(o.value)} role="radio" aria-checked={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  )
}

/** Pop-up: Esc or the × closes it; clicks outside don't, so nothing typed is lost by accident. */
export function Modal({ title, onClose, children, footer, size }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'wide' | 'full' }): React.JSX.Element {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const k = (e: KeyboardEvent): void => { if (e.key === 'Escape') close.current() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  const node = (
    <div className="ov">
      <div className={`modal ${size ?? ''}`} role="dialog" aria-modal="true">
        <div className="mh"><span>{title}</span><IconBtn icon={<X size={15} />} tip="Close" onClick={onClose} /></div>
        {children}
        {footer && <div className="mf">{footer}</div>}
      </div>
    </div>
  )
  // Opened from the side panel, a full one still covers the whole page.
  return size === 'full' ? createPortal(node, document.querySelector('.main') ?? document.body) : node
}

export interface MenuItem { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean; checked?: boolean; divider?: boolean }

/** A button that opens a small menu (⋯, the year switcher). */
export function Menu({ button, items, left }: { button: (open: () => void) => ReactNode; items: MenuItem[]; left?: boolean }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent): void => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('mousedown', down)
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('mousedown', down); window.removeEventListener('keydown', key) }
  }, [open])
  return (
    <div className="menu-wrap" ref={ref} style={left ? { display: 'block' } : undefined}>
      {button(() => setOpen((o) => !o))}
      {open && (
        <div className={`menu ${left ? 'left' : ''}`} role="menu">
          {items.map((it, i) => (
            <div key={i}>
              {it.divider && <hr />}
              <button type="button" role="menuitem" className={it.danger ? 'dang' : ''} onClick={() => { setOpen(false); it.onClick() }}>
                {it.icon}{it.label}{it.checked && <span className="ck">✓</span>}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ page images */

const urls = new Map<string, Promise<string>>()
/** Object URL for a stored page image, loaded once and kept for the session. */
export function pageUrl(testId: string, file: string): Promise<string> {
  const k = `${testId}/${file}`
  let p = urls.get(k)
  if (!p) {
    p = window.markdock.readFile(testId, file).then((b) => URL.createObjectURL(new Blob([b.slice()], { type: 'image/jpeg' })))
    p.catch(() => urls.delete(k))
    urls.set(k, p)
  }
  return p
}

/** Page images made on the spot, for the tutorial's sample pages. */
export const setPageUrl = (testId: string, file: string, url: string): void => { urls.set(`${testId}/${file}`, Promise.resolve(url)) }

/** Drops cached images after their files are replaced (a new question paper keeps the same page names). */
export function forgetPageUrls(testId: string, prefix: string): void {
  for (const k of [...urls.keys()]) if (k.startsWith(`${testId}/${prefix}`)) { void urls.get(k)?.then((u) => URL.revokeObjectURL(u), () => undefined); urls.delete(k) }
}

/** A URL of its own, for the full-screen viewer (which frees its URLs when it closes). */
export const ownPageUrl = async (testId: string, file: string): Promise<string> =>
  URL.createObjectURL(new Blob([(await window.markdock.readFile(testId, file)).slice()], { type: 'image/jpeg' }))

function usePageUrl(testId: string, file: string): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    setUrl(null)
    void pageUrl(testId, file).then((u) => { if (live) setUrl(u) }, () => undefined)
    return () => { live = false }
  }, [testId, file])
  return url
}

/** A page thumbnail: 62px in strips, 40px in batch rows. Blank backs are faint. */
export function Thumb({ testId, page, n, on, sm, onClick, style }: { testId: string; page: ScriptPage; n?: number; on?: boolean; sm?: boolean; onClick?: () => void; style?: React.CSSProperties }): React.JSX.Element {
  const url = usePageUrl(testId, page.file)
  return (
    <button type="button" className={`thumb ${sm ? 'sm' : ''} ${on ? 'on' : ''} ${page.blank ? 'skip' : ''}`} style={style} onClick={onClick} title={page.blank ? 'Blank page' : n ? `Page ${n}` : undefined}>
      {url && <img src={url} alt="" loading="lazy" draggable={false} />}
      {n !== undefined && <span className="pn">{n}</span>}
    </button>
  )
}

/** One page, with a box round the place in question, brought into view. A new `nudge` points to it again. `fixes` are Claude's numbered corrections. */
export function PageView({ testId, page, box, nudge, onOpen, fixes, fix, onFix }: { testId: string; page: ScriptPage; box?: Box; nudge?: number; onOpen?: () => void; fixes?: LineFix[]; fix?: number | null; onFix?: (f: LineFix) => void }): React.JSX.Element {
  const url = usePageUrl(testId, page.file)
  const mark = useRef<HTMLSpanElement>(null)
  const at = box ? `${page.file} ${box.x} ${box.y}` : ''
  useEffect(() => { if (url && at) mark.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, [url, at, nudge])
  if (!url) return <div className="pageload"><Spinner size={18} /></div>
  const pad = 6 * (page.width / 600)
  return (
    <div className="pageview" onClick={onOpen} style={{ cursor: onOpen ? 'zoom-in' : undefined, aspectRatio: `${page.width} / ${page.height}` }}>
      <img src={url} alt="" draggable={false} />
      {fixes?.map((f) => (
        <button key={f.n} type="button" className={`fx ${f.kind === 'error' ? 'r' : 'a'} ${fix === f.n ? 'on' : ''}`} title={`${f.wrote} → ${f.better || 'leave it out'}`} aria-label={`Correction ${f.n}`}
          onClick={(e) => { e.stopPropagation(); onFix?.(f) }}
          style={{ left: `${(f.box.x / page.width) * 100}%`, top: `${(f.box.y / page.height) * 100}%`, width: `${(f.box.w / page.width) * 100}%`, height: `${(f.box.h / page.height) * 100}%` }}><i>{f.n}</i></button>
      ))}
      {box && (
        <span key={`${at} ${nudge ?? 0}`} ref={mark} className="hl" style={{
          left: `${((box.x - pad) / page.width) * 100}%`, top: `${((box.y - pad) / page.height) * 100}%`,
          width: `${((box.w + pad * 2) / page.width) * 100}%`, height: `${((box.h + pad * 2) / page.height) * 100}%`
        }} />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ grade boundaries */

/** A row of grade / minimum % boxes. The lowest grade reads "below n%". */
export function Boundaries({ value, onChange }: { value: GradeBoundary[]; onChange: (v: GradeBoundary[]) => void }): React.JSX.Element {
  const sorted = value.map((b, i) => ({ b, i })).sort((x, y) => y.b.min - x.b.min)
  const set = (i: number, patch: Partial<GradeBoundary>): void => onChange(value.map((b, j) => (j === i ? { ...b, ...patch } : b)))
  return (
    <div className="gb">
      {sorted.map(({ b, i }, k) => {
        const last = k === sorted.length - 1 && b.min === 0
        return (
          <label key={i}>
            <input className="g" value={b.grade} aria-label="Grade" onChange={(e) => set(i, { grade: e.target.value })} />
            {last
              ? <em>below {sorted[k - 1]?.b.min ?? 0}%</em>
              : <><input className="inp num" value={b.min} aria-label={`${b.grade} from`} onChange={(e) => { const n = Number(e.target.value); if (e.target.value === '' || Number.isFinite(n)) set(i, { min: e.target.value === '' ? 0 : n }) }} /><i>%</i></>}
            {value.length > 2 && <button type="button" className="btn sm icon ghost" aria-label={`Remove ${b.grade}`} data-tip="Remove" onClick={() => onChange(value.filter((_, j) => j !== i))}><X size={12} /></button>}
          </label>
        )
      })}
      <IconBtn icon={<Plus size={15} />} tip="Add a grade" onClick={() => onChange([...value, { grade: '', min: 1 }])} />
    </div>
  )
}

/* ------------------------------------------------------------------ dates and times */

export function timeAgo(t: number | null | undefined): string {
  if (!t) return ''
  const s = Math.round((Date.now() - t) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} minute${Math.round(s / 60) === 1 ? '' : 's'} ago`
  if (s < 86400) return `${Math.round(s / 3600)} hour${Math.round(s / 3600) === 1 ? '' : 's'} ago`
  return fmtDate(new Date(t).toISOString().slice(0, 10))
}

/** "2026-12-02" → "2 Dec 2026". */
export function fmtDate(iso: string | undefined): string {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const clock = (t: number): string => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** Today as YYYY-MM-DD in local time. */
export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const plural = (n: number, word: string, many = `${word}s`): string => `${n} ${n === 1 ? word : many}`
