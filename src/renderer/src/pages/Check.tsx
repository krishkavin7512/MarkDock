import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, Loader2, RefreshCw } from 'lucide-react'
import { paperTotal, questionMark, structureTotal } from '@shared/marks'
import type { Box, MarkCell, Script } from '@shared/types'
import { cleanError, useApp } from '../state'
import { Empty } from '../components'
import { PageView } from '../PageView'
import { approve, refreshIssues, rereadScript } from '../lib/review'

/**
 * The scripts MarkDock wasn't sure about, one at a time: the pages on the left
 * (the doubtful mark outlined), what's doubtful and the marks on the right.
 * Every fix she makes teaches the next read.
 */
export function CheckPage(): React.JSX.Element {
  const { library, scripts, loadScripts, updateScripts, updateLibrary, updateLearning, learning, go, toast } = useApp()
  useEffect(() => { for (const t of library.tests) void loadScripts(t.id) }, [library.tests.length])
  const queue = useMemo(() => library.tests.flatMap((t) => (scripts[t.id] ?? []).filter((s) => s.status === 'check' || s.status === 'error').map((s) => ({ test: t, script: s }))), [library.tests, scripts])
  const [pos, setPos] = useState(0)
  const [focus, setFocus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const cur = queue[Math.min(pos, queue.length - 1)]
  useEffect(() => setFocus(null), [cur?.script.id])

  if (!cur) {
    return (
      <div className="page">
        <div className="page-head"><div><h1>To check</h1></div></div>
        <div className="card"><Empty icon={<ClipboardCheck size={30} />} title="Nothing to check">Every script that has been read is clear.</Empty></div>
      </div>
    )
  }

  const { test, script } = cur
  const cls = library.classes.find((c) => c.id === test.classId)!
  const s = test.structure
  const save = (fn: (sc: Script) => Script): Promise<unknown> => updateScripts(test.id, (all) => all.map((x) => (x.id === script.id ? refreshIssues(fn(x), test.structure, cls) : x)))

  const setMark = (key: string, raw: string): void => {
    const value = raw.trim() === '' ? null : Number(raw.replace(',', '.'))
    if (raw.trim() !== '' && !Number.isFinite(value)) return
    const prev = script.marks[key]
    if (prev?.value === value) return
    if (prev?.source === 'read') void updateLearning((l) => ({ ...l, corrections: [...l.corrections, { at: Date.now(), testId: test.id, field: `mark:${key}`, read: String(prev.value), correct: String(value) }].slice(-500) }))
    void save((sc) => ({ ...sc, marks: { ...sc.marks, [key]: { ...(prev ?? {}), value, confidence: 'high', source: 'teacher' } as MarkCell } }))
  }
  const setStudent = (id: string): void => {
    if (id && script.readName) {
      void updateLibrary((l) => ({ ...l, classes: l.classes.map((c) => (c.id === cls.id ? { ...c, students: c.students.map((st) => (st.id === id && st.name !== script.readName && !st.aliases.includes(script.readName!) ? { ...st, aliases: [...st.aliases, script.readName!] } : st)) } : c)) }))
    }
    void save((sc) => ({ ...sc, studentId: id || null }))
  }
  const accept = async (): Promise<void> => {
    await updateScripts(test.id, (all) => all.map((x) => (x.id === script.id ? approve(x) : x)))
    toast('Marked as checked', 'ok')
  }
  const reread = async (): Promise<void> => {
    setBusy(true)
    try {
      const next = await rereadScript(script, test, cls, learning, async (st) => { await updateLibrary((l) => ({ ...l, tests: l.tests.map((t) => (t.id === test.id ? { ...t, structure: st } : t)) })) })
      await updateScripts(test.id, (all) => all.map((x) => (x.id === script.id ? next : x)))
    } catch (e) { toast(cleanError(e), 'crit') } finally { setBusy(false) }
  }

  // Which page and box to outline: the mark she's looking at, else the first doubtful one.
  const doubtful = Object.entries(script.marks).find(([, c]) => c.source === 'read' && c.confidence !== 'high')?.[0]
  const focusKey = focus ?? doubtful ?? null
  const focusCell = focusKey ? script.marks[focusKey] : undefined
  const boxFor = (page: number): Box | undefined => (focusCell?.page === page ? focusCell.box : undefined)
  const keys = s.questions.flatMap((q) => [...q.parts.map((p) => ({ key: p.id, label: p.label, max: p.max })), { key: q.id, label: q.label, max: q.max }])
  const extra = Object.keys(script.marks).filter((k) => k !== 'total' && !keys.some((x) => x.key === k)).map((k) => ({ key: k, label: k, max: null as number | null }))
  const total = paperTotal(script, s)
  const order = [...script.pages.keys()].sort((a, b) => (focusCell?.page === b ? 1 : 0) - (focusCell?.page === a ? 1 : 0))

  return (
    <div className="page" style={{ maxWidth: 1500 }}>
      <div className="page-head">
        <div><h1>To check</h1><p>{queue.length} script{queue.length === 1 ? '' : 's'} · {test.name}, {cls.name}</p></div>
        <div className="row">
          <button className="btn icon" disabled={pos === 0} onClick={() => setPos((p) => p - 1)}><ChevronLeft size={16} /></button>
          <span className="small muted">{Math.min(pos, queue.length - 1) + 1} of {queue.length}</span>
          <button className="btn icon" disabled={pos >= queue.length - 1} onClick={() => setPos((p) => p + 1)}><ChevronRight size={16} /></button>
        </div>
      </div>

      <div className="check">
        <div className="pagestrip">
          {order.map((i) => script.pages[i].blank ? null : (
            <div key={i} className="stack" style={{ gap: 4 }}>
              <span className="small muted">Page {i + 1}{script.pages[i].redInk < 0.0004 ? ' · no marking' : ''}</span>
              <PageView testId={test.id} page={script.pages[i]} box={boxFor(i)} />
            </div>
          ))}
        </div>

        <div className="stack">
          <section className="card stack">
            {script.issues.filter((i) => !i.resolved).map((i, k) => (
              <div key={k} className="issue" style={{ cursor: i.question ? 'pointer' : undefined }} onClick={() => i.question && setFocus(Object.keys(script.marks).find((m) => m === i.question || m.startsWith(i.question!)) ?? null)}>
                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />{i.message}
              </div>
            ))}
            <label className="field">
              <span className="field-label">Student{script.readName ? <span className="muted"> · written as "{script.readName}"</span> : null}</span>
              <select className="select" value={script.studentId ?? ''} onChange={(e) => setStudent(e.target.value)}>
                <option value="">Choose the student…</option>
                {cls.students.map((st) => <option key={st.id} value={st.id}>{st.roll ? `${st.roll}. ` : ''}{st.name}</option>)}
              </select>
            </label>
          </section>

          <section className="card stack">
            <div className="card-head" style={{ marginBottom: 0 }}><h2>Marks</h2><span className="pill accent">Total {total ?? '–'}{structureTotal(s) !== null ? ` / ${structureTotal(s)}` : ''}</span></div>
            <div className="marks-edit">
              {[...keys, ...extra].map(({ key, label, max }) => {
                const cell = script.marks[key]
                const q = s.questions.find((x) => x.id === key)
                const shown = q && !cell ? questionMark(script, q) : cell?.value ?? null
                return (
                  <label key={key} onFocus={() => setFocus(key)}>
                    {label}{max !== null ? ` /${max}` : ''}
                    <input key={`${script.id}-${key}-${shown}`} className={cell?.source === 'read' && cell.confidence !== 'high' ? 'low' : ''} defaultValue={shown ?? ''} placeholder={q && !cell ? 'sum' : ''} onBlur={(e) => setMark(key, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
                  </label>
                )
              })}
              <label onFocus={() => setFocus('total')}>
                Written total
                <input key={`${script.id}-total-${script.marks.total?.value}`} className={script.marks.total?.source === 'read' && script.marks.total.confidence !== 'high' ? 'low' : ''} defaultValue={script.marks.total?.value ?? ''} onBlur={(e) => setMark('total', e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
              </label>
            </div>
            {script.overallRemark && <p className="small" style={{ margin: 0 }}><b>Overall:</b> {script.overallRemark}</p>}
          </section>

          <div className="row">
            <button className="btn primary" onClick={() => void accept()}><CheckCircle2 size={16} />Looks right</button>
            <button className="btn" disabled={busy} onClick={() => void reread()}>{busy ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}Read again</button>
            <button className="btn ghost" onClick={() => go({ page: 'test', testId: test.id })}>Open marks sheet</button>
          </div>
          <p className="muted small" style={{ margin: 0 }}>Fix a mark by typing over it. Amber boxes are the ones MarkDock wasn't sure about; the outlined spot on the page is where it read the mark you're on.</p>
        </div>
      </div>
    </div>
  )
}
