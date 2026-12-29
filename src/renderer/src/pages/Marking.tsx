import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, FileText, RefreshCw, X } from 'lucide-react'
import { missingForMarking, waitingForClaude } from '@shared/correcting'
import { paperTotal, questionMark, structureTotal } from '@shared/marks'
import type { LineFix, Script } from '@shared/types'
import { useApp } from '../state'
import { IconBtn, plural } from '../components'
import type { TestOps } from '../testOps'

/** A mark she can correct in place; saved when she leaves the box or presses Enter. */
export function MarkInput({ ops, sc, k, wide, onFocus }: { ops: TestOps; sc: Script; k: string; wide?: boolean; onFocus?: () => void }): React.JSX.Element {
  const c = sc.marks[k]
  const shown = c?.value ?? null
  const [v, setV] = useState(shown === null ? '' : String(shown))
  useEffect(() => setV(shown === null ? '' : String(shown)), [shown])
  const save = (): void => {
    const t = v.trim()
    const n = t === '' ? null : Number(t.replace(',', '.'))
    if (t !== '' && !Number.isFinite(n)) return
    if (n !== shown) ops.editMark(sc.id, k, n)
  }
  const unsure = (c?.source === 'read' && c.confidence !== 'high') || (c?.source === 'claude' && c.confidence === 'low')
  return <input className={`inp mono ${unsure ? 'bad' : ''}`} style={wide ? { width: 90, textAlign: 'right' } : undefined} aria-label={k} value={v} onFocus={onFocus} onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save() }} />
}

/** A remark she can change where it stands; saved when she leaves it. */
function RemarkBox({ label, value, onSave }: { label: string; value: string; onSave: (v: string) => void }): React.JSX.Element {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return <textarea className="inp remark" rows={1} aria-label={label} placeholder="Write a remark" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => { if (v.trim() !== value) onSave(v.trim()) }} />
}

/** Claude's marking of a script: each mark with its reason, the remarks, and the corrections, numbered as on the page. */
export function Marking({ ops, sc, fix, onFix }: { ops: TestOps; sc: Script; fix: number | null; onFix: (f: LineFix) => void }): React.JSX.Element {
  const s = ops.test.structure, fixes = sc.fixes ?? []
  const total = paperTotal(sc, s), max = structureTotal(s)
  const on = useRef<HTMLDivElement>(null)
  // At once, not smoothly: the page beside it is scrolling too, and one smooth scroll stops the other.
  useEffect(() => { on.current?.scrollIntoView({ block: 'nearest' }) }, [fix])
  const pages = [...new Set(fixes.map((f) => f.page))]
  const answered = s.questions.filter((q) => questionMark(sc, q) !== null || sc.remarks[q.id] || sc.attempted?.includes(q.id))
  const drop = (n: number): void => { void ops.patchScriptRaw(sc.id, (x) => ({ ...x, fixes: x.fixes?.filter((f) => f.n !== n).map((f, i) => ({ ...f, n: i + 1 })) })) }

  return (
    <>
      <div className="mk-t"><span>Total</span><b className="num">{total ?? '–'}</b>{max !== null && <span className="faint">/ {max}</span>}</div>
      {answered.map((q) => (
        <section key={q.id} className="mk-q">
          <div className="mk-h"><b>{q.label}</b><span className="num">{questionMark(sc, q) ?? '–'}{q.max !== null && <span className="faint"> / {q.max}</span>}</span></div>
          {(q.parts.length ? q.parts : [q]).map((p) => {
            const c = sc.marks[p.id]
            return (
              <div key={p.id} className="mk-p">
                <span>{q.parts.length ? p.label : 'Mark'}</span><MarkInput ops={ops} sc={sc} k={p.id} /><span className="faint">{p.max !== null ? `/ ${p.max}` : ''}</span>
                <small>{c?.source === 'teacher' ? 'You gave this mark.' : c?.note ?? ''}</small>
              </div>
            )
          })}
          <RemarkBox label={`Remark for ${q.label}`} value={sc.remarks[q.id] ?? ''} onSave={(v) => void ops.patchScript(sc.id, (x) => ({ ...x, remarks: { ...x.remarks, [q.id]: v } }))} />
        </section>
      ))}
      <section className="mk-q">
        <div className="mk-h"><b>Overall</b></div>
        <RemarkBox label="Overall remark" value={sc.overallRemark} onSave={(v) => void ops.patchScript(sc.id, (x) => ({ ...x, overallRemark: v }))} />
      </section>
      <section className="mk-q">
        <div className="mk-h"><b>Corrections</b><span className="num">{fixes.length}</span></div>
        <p className="hint"><span className="red">Red</span>: a mistake. <span className="amb">Amber</span>: could be better. Click one to see it on the page.</p>
        {pages.map((p) => (
          <div key={p}>
            <div className="cx-g">Page {p + 1}</div>
            {fixes.filter((f) => f.page === p).map((f) => (
              <div key={f.n} ref={fix === f.n ? on : undefined} className={`cx ${fix === f.n ? 'on' : ''}`} onClick={() => onFix(f)}>
                <i className={f.kind === 'error' ? 'r' : 'a'}>{f.n}</i>
                <div><p><s>{f.wrote}</s> → <b>{f.better || 'leave it out'}</b></p><small>{f.why}</small></div>
                <span onClick={(e) => e.stopPropagation()}><IconBtn sm left icon={<X size={13} />} tip="Remove this correction" onClick={() => drop(f.n)} /></span>
              </div>
            ))}
          </div>
        ))}
      </section>
    </>
  )
}

/** Scripts nobody has marked, or that were cut off: what's missing, or one button that sees to them all. */
export function Waiting({ ops, onPaper }: { ops: TestOps; onPaper?: boolean }): React.JSX.Element | null {
  const { go } = useApp()
  const { test, list } = ops
  const waiting = list.filter(waitingForClaude)
  if (!waiting.length) return null
  const missing = missingForMarking(test)
  const n = plural(waiting.length, 'script')
  const cutOff = waiting.every((s) => s.issues.some((i) => i.kind === 'limit' && !i.resolved))
  if (missing.length && !cutOff) {
    return (
      <div className="note a"><AlertTriangle size={15} /><div><b>{n} not marked yet.</b> Add the {missing.join(' and the ')} and Claude can mark {waiting.length === 1 ? 'it' : 'them'}.</div>
        {!onPaper && <button type="button" className="btn sm" onClick={() => go({ kind: 'test', id: test.id, tab: 'paper' })}><FileText size={13} />Open Paper</button>}</div>
    )
  }
  return (
    <div className="note a"><AlertTriangle size={15} /><div><b>{n} waiting for Claude.</b> About a minute each. You can carry on working meanwhile.</div>
      <button type="button" className="btn sm" onClick={() => void ops.markAll(waiting)}><RefreshCw size={13} />{cutOff ? 'Carry on' : waiting.length === 1 ? 'Mark it' : 'Mark them all'}</button></div>
  )
}

/** Said before and after marking: without the insert, Claude can't check what a student took from the texts. */
export function InsertNote({ ops }: { ops: TestOps }): React.JSX.Element | null {
  const { test } = ops
  if (test.insert || !test.needsInsert?.length) return null
  const qs = test.needsInsert.map((q) => `Q${q}`).join(', ')
  return <div className="note a"><AlertTriangle size={15} /><div><b>{qs} {test.needsInsert.length === 1 ? 'uses' : 'use'} reading texts from the insert.</b> Add the insert so Claude can check what students took from them. Without it, reading marks are less reliable.</div></div>
}
