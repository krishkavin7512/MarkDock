import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CheckCircle2, Download, FileText, FolderOpen, Loader2, Plus, RefreshCw, ScanLine, Trash2, Upload, X } from 'lucide-react'
import { paperTotal, structureTotal } from '@shared/marks'
import type { Question, Script, StoredFile, Test, TestStructure } from '@shared/types'
import { cleanError, useApp } from '../state'
import { Empty, Field, Modal, Toggle } from '../components'
import { MarksSheet, type CellRef } from '../MarksSheet'
import { PageView } from '../PageView'
import { Viewer, type ViewerItem } from '../Viewer'
import { pdfToJpegs, jpegSize } from '../lib/pipeline'
import { resized } from '../lib/imaging'
import { refreshIssues, rereadScript } from '../lib/review'

type Tab = 'marks' | 'scripts' | 'paper'

export function TestPage({ testId }: { testId: string }): React.JSX.Element {
  const { library, updateLibrary, scripts, loadScripts, updateScripts, updateLearning, learning, settings, go, toast } = useApp()
  const test = library.tests.find((t) => t.id === testId)
  const cls = library.classes.find((c) => c.id === test?.classId)
  const [tab, setTab] = useState<Tab>('marks')
  const [selected, setSelected] = useState<CellRef | null>(null)
  const [editText, setEditText] = useState<{ ref: CellRef; value: string } | null>(null)
  const [viewing, setViewing] = useState<{ items: ViewerItem[]; start: number } | null>(null)
  const [exporting, setExporting] = useState(false)
  useEffect(() => { void loadScripts(testId) }, [testId])
  const list = scripts[testId] ?? []

  if (!test || !cls || !settings) return <div className="page"><p className="muted">Test not found.</p></div>

  const saveStructure = async (s: TestStructure): Promise<void> => { await updateLibrary((l) => ({ ...l, tests: l.tests.map((t) => (t.id === testId ? { ...t, structure: s } : t)) })) }
  const patchScript = (id: string, fn: (s: Script) => Script): Promise<Script[]> => updateScripts(testId, (all) => all.map((s) => (s.id === id ? refreshIssues(fn(s), test.structure, cls) : s)))

  const editMark = (scriptId: string, key: string, value: number | null): void => {
    const sc = list.find((s) => s.id === scriptId)
    const prev = sc?.marks[key]
    if (prev && prev.value === value) return
    if (prev?.source === 'read' && prev.value !== value) void updateLearning((l) => ({ ...l, corrections: [...l.corrections, { at: Date.now(), testId, field: `mark:${key}`, read: String(prev.value), correct: String(value) }].slice(-500) }))
    void patchScript(scriptId, (s) => ({ ...s, marks: { ...s.marks, [key]: { ...(prev ?? {}), value, confidence: 'high', source: 'teacher' } } }))
  }
  const saveText = (): void => {
    if (!editText) return
    const { ref, value } = editText
    void patchScript(ref.scriptId, (s) => (ref.kind === 'overall' ? { ...s, overallRemark: value } : { ...s, remarks: { ...s.remarks, [ref.key]: value } }))
    setEditText(null)
  }

  const viewPages = (sc: Script, start = 0): void => {
    setViewing({ start, items: sc.pages.map((p, i) => ({ key: `${sc.id}-${i}`, label: `Page ${i + 1}`, load: async () => URL.createObjectURL(new Blob([(await window.markdock.readFile(testId, p.file)).slice()], { type: 'image/jpeg' })) })) })
  }

  const selScript = selected ? list.find((s) => s.id === selected.scriptId) : undefined
  const selCell = selected && selScript && selected.kind === 'mark' ? selScript.marks[selected.key] : undefined

  return (
    <div className="page" style={{ maxWidth: 1600 }}>
      <div className="page-head">
        <div>
          <button className="btn ghost" style={{ paddingLeft: 0 }} onClick={() => go({ page: 'library' })}><ArrowLeft size={15} />{cls.name}</button>
          <h1>{test.name}</h1>
          <p>{list.length} script{list.length === 1 ? '' : 's'}{list.some((s) => s.status === 'check') ? ` · ${list.filter((s) => s.status === 'check').length} to check` : ''}{test.structure.questions.length ? ` · out of ${structureTotal(test.structure) ?? '?'}` : ''}</p>
        </div>
        <div className="row">
          <button className="btn" disabled={!list.length || exporting} onClick={async () => { setExporting(true); try { const p = await window.markdock.exportExcel(testId); if (p) toast('Exported to Excel', 'ok') } catch (e) { toast(cleanError(e), 'crit') } finally { setExporting(false) } }}>{exporting ? <Loader2 size={16} className="spin" /> : <Download size={16} />}Export to Excel</button>
          <button className="btn primary" onClick={() => go({ page: 'scan', testId })}><ScanLine size={16} />Scan scripts</button>
        </div>
      </div>

      {!test.questionPaper && !test.structure.questions.length && (
        <div className="banner"><FileText size={18} /><div className="grow">Add the question paper and mark scheme first: MarkDock reads the questions and maximum marks from them, which makes reading the scripts more accurate.</div><button className="btn" onClick={() => setTab('paper')}>Add question paper</button></div>
      )}

      <div className="tabs">
        <button className={tab === 'marks' ? 'on' : ''} onClick={() => setTab('marks')}>Marks sheet</button>
        <button className={tab === 'scripts' ? 'on' : ''} onClick={() => setTab('scripts')}>Scripts ({list.length})</button>
        <button className={tab === 'paper' ? 'on' : ''} onClick={() => setTab('paper')}>Question paper{test.structure.questions.length && !test.structure.confirmed ? ' (confirm)' : ''}</button>
      </div>

      {tab === 'marks' && (list.length === 0
        ? <div className="card"><Empty icon={<ScanLine size={30} />} title="No scripts yet">Scan the marked scripts and the marks appear here as each one is read.</Empty></div>
        : <MarksSheet test={test} cls={cls} scripts={list} settings={settings} selected={selected} onSelect={setSelected} onEditMark={editMark}
            onEditText={(ref) => { const sc = list.find((s) => s.id === ref.scriptId); setEditText({ ref, value: ref.kind === 'overall' ? sc?.overallRemark ?? '' : sc?.remarks[ref.key] ?? '' }) }} />)}
      {tab === 'marks' && list.length > 0 && <p className="muted small" style={{ margin: 0 }}>Click a mark to see where it was read on the paper. Double-click any cell, or start typing, to change it. Amber marks were hard to read; teal ones are yours.</p>}

      {tab === 'scripts' && <ScriptsTab />}
      {tab === 'paper' && <PaperTab test={test} saveStructure={saveStructure} />}

      {selected && selScript && (
        <aside className="drawer">
          <div className="head">
            <b>{cls.students.find((s) => s.id === selScript.studentId)?.name ?? selScript.readName ?? 'Unknown student'}: {selected.kind === 'mark' ? (selected.key === 'total' ? 'total' : selected.key) : selected.kind === 'overall' ? 'overall remarks' : `remarks for Q${selected.key}`}</b>
            <button className="btn ghost icon" onClick={() => setSelected(null)}><X size={16} /></button>
          </div>
          <div className="body">
            {selected.kind === 'mark' && (
              <>
                <div className="row"><span className="pill accent">{selCell?.value ?? 'no mark'}</span>{selCell?.source === 'teacher' && <span className="pill">typed by you</span>}{selCell?.source === 'read' && <span className={`pill ${selCell.confidence === 'high' ? 'ok' : 'warn'}`}>{selCell.confidence} confidence</span>}</div>
                {selCell?.note && <div className="notice small">{selCell.note}</div>}
                {selCell?.page !== undefined && selScript.pages[selCell.page]
                  ? <PageView testId={testId} page={selScript.pages[selCell.page]} box={selCell.box} onOpen={() => viewPages(selScript, selCell.page)} />
                  : <p className="muted small">{selected.key === selected.key && /^\d+$/.test(selected.key) && !selCell ? 'Worked out from the part marks.' : 'No place on the paper is recorded for this mark.'}</p>}
              </>
            )}
            {selected.kind !== 'mark' && (
              <>
                <p style={{ margin: 0 }}>{selected.kind === 'overall' ? selScript.overallRemark || 'No overall remark.' : selScript.remarks[selected.key] || 'No remarks for this question.'}</p>
                <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => setEditText({ ref: selected, value: selected.kind === 'overall' ? selScript.overallRemark : selScript.remarks[selected.key] ?? '' })}>Edit</button>
              </>
            )}
            <button className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => viewPages(selScript)}>See the whole script ({selScript.pages.length} pages)</button>
          </div>
        </aside>
      )}

      {editText && (
        <Modal title={editText.ref.kind === 'overall' ? 'Overall remarks' : `Remarks for Q${editText.ref.key}`} onClose={() => setEditText(null)}>
          <textarea className="input" rows={6} autoFocus value={editText.value} onChange={(e) => setEditText({ ...editText, value: e.target.value })} />
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={() => setEditText(null)}>Cancel</button><button className="btn primary" onClick={saveText}>Save</button></div>
        </Modal>
      )}
      {viewing && <Viewer items={viewing.items} start={viewing.start} onClose={() => setViewing(null)} />}
    </div>
  )

  function ScriptsTab(): React.JSX.Element {
    const [busy, setBusy] = useState<string | null>(null)
    if (!list.length) return <div className="card"><Empty icon={<ScanLine size={30} />} title="No scripts yet">Scan the marked scripts, or import a scanned PDF from the Scan page.</Empty></div>
    return (
      <div className="card">
        <table className="table">
          <thead><tr><th>Student</th><th>Read as</th><th>Pages</th><th>Total</th><th>Status</th><th /></tr></thead>
          <tbody>
            {list.map((sc) => (
              <tr key={sc.id}>
                <td>
                  <select className="select" style={{ minWidth: 190 }} value={sc.studentId ?? ''} onChange={(e) => {
                    const id = e.target.value || null
                    if (id && sc.readName) void updateLibrary((l) => ({ ...l, classes: l.classes.map((c) => (c.id === cls!.id ? { ...c, students: c.students.map((st) => (st.id === id && !st.aliases.includes(sc.readName!) && st.name !== sc.readName ? { ...st, aliases: [...st.aliases, sc.readName!] } : st)) } : c)) }))
                    void patchScript(sc.id, (s) => ({ ...s, studentId: id }))
                  }}>
                    <option value="">Not matched</option>
                    {cls!.students.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                  </select>
                </td>
                <td className="muted">{sc.readName ?? '–'}</td>
                <td>{sc.pages.length}</td>
                <td>{paperTotal(sc, test!.structure) ?? '–'}</td>
                <td><span className={`pill ${sc.status === 'ok' ? 'ok' : sc.status === 'check' ? 'warn' : sc.status === 'error' ? 'crit' : ''}`}>{sc.status === 'ok' ? 'Done' : sc.status === 'check' ? 'To check' : sc.status === 'reading' ? 'Reading…' : sc.status === 'error' ? 'Failed' : 'Waiting'}</span></td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <button className="btn ghost" onClick={() => viewPages(sc)}>Pages</button>
                  {sc.pdf && <button className="btn ghost icon" title="Open the PDF" onClick={() => void window.markdock.openFile(testId, sc.pdf!)}><FolderOpen size={15} /></button>}
                  <button className="btn ghost icon" title="Read again with Claude" disabled={busy === sc.id} onClick={async () => {
                    setBusy(sc.id)
                    try { const next = await rereadScript(sc, test!, cls!, learning, saveStructure); await updateScripts(testId, (all) => all.map((s) => (s.id === sc.id ? next : s))); toast('Read again', 'ok') } catch (e) { toast(cleanError(e), 'crit') } finally { setBusy(null) }
                  }}>{busy === sc.id ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}</button>
                  <button className="btn ghost icon" title="Delete this script" onClick={() => { if (confirm('Delete this script and its marks?')) void updateScripts(testId, (all) => all.filter((s) => s.id !== sc.id)).then(() => window.markdock.removeFiles(testId, [...sc.pages.map((p) => p.file), ...(sc.pdf ? [sc.pdf] : [])])) }}><Trash2 size={15} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
}

/* ------------------------------------------------------------------ question paper and structure */

function PaperTab({ test, saveStructure }: { test: Test; saveStructure: (s: TestStructure) => Promise<void> }): React.JSX.Element {
  const { updateLibrary, toast } = useApp()
  const [busy, setBusy] = useState<string | null>(null)
  const [draft, setDraft] = useState<TestStructure>(test.structure)
  useEffect(() => setDraft(test.structure), [test.structure])
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(test.structure), [draft, test.structure])

  const addPaper = async (kind: 'questionPaper' | 'markScheme'): Promise<void> => {
    const files = await window.markdock.pickFiles('papers')
    if (!files.length) return
    setBusy(kind)
    try {
      const prefix = kind === 'questionPaper' ? 'qp' : 'ms'
      const jpegs: Uint8Array[] = []
      for (const f of files) jpegs.push(...(f.ext === '.pdf' ? await pdfToJpegs(f.bytes) : [f.bytes]))
      const pages: { file: string; width: number; height: number }[] = []
      for (let i = 0; i < jpegs.length; i++) {
        const file = `papers/${prefix}-${String(i + 1).padStart(2, '0')}.jpg`
        await window.markdock.writeFile(test.id, file, jpegs[i])
        pages.push({ file, ...(await jpegSize(jpegs[i])) })
      }
      const pdf = `papers/${kind === 'questionPaper' ? 'Question paper' : 'Mark scheme'}.pdf`
      await window.markdock.buildPdf(test.id, pdf, pages, 170)
      const stored: StoredFile = { file: pdf, pages: pages.length, addedAt: Date.now() }
      await updateLibrary((l) => ({ ...l, tests: l.tests.map((t) => (t.id === test.id ? { ...t, [kind]: stored } : t)) }))
      toast(`${kind === 'questionPaper' ? 'Question paper' : 'Mark scheme'} added (${pages.length} pages)`, 'ok')
    } catch (e) { toast(cleanError(e), 'crit') } finally { setBusy(null) }
  }

  const readStructure = async (): Promise<void> => {
    setBusy('read')
    try {
      const load = async (prefix: string, n: number): Promise<{ name: string; data: Uint8Array }[]> => {
        const out: { name: string; data: Uint8Array }[] = []
        for (let i = 0; i < n; i++) out.push({ name: `${prefix}-${String(i + 1).padStart(2, '0')}.jpg`, data: (await resized(await window.markdock.readFile(test.id, `papers/${prefix}-${String(i + 1).padStart(2, '0')}.jpg`), 1000, 0.8)).data })
        return out
      }
      const r = await window.markdock.readStructure(await load('qp', test.questionPaper?.pages ?? 0), await load('ms', test.markScheme?.pages ?? 0))
      if (!r.ok) throw new Error(r.message)
      const a = r.data
      const s: TestStructure = {
        total: a.total, choiceNote: a.choiceNote ?? undefined, confirmed: false, source: 'question-paper',
        questions: a.questions.map((q): Question => ({ id: q.id, label: q.label || `Q${q.id}`, max: q.max, essay: q.essay, prompt: q.prompt ?? undefined, parts: q.parts.map((p) => ({ id: p.id, label: p.label || p.id, max: p.max })) }))
      }
      await saveStructure(s)
      if (a.paperCode && !test.paperCode) await updateLibrary((l) => ({ ...l, tests: l.tests.map((t) => (t.id === test.id ? { ...t, paperCode: a.paperCode ?? undefined } : t)) }))
      toast(`Found ${s.questions.length} questions. Check them below, then confirm.`, 'ok')
    } catch (e) { toast(cleanError(e), 'crit') } finally { setBusy(null) }
  }

  const setQ = (i: number, patch: Partial<Question>): void => setDraft((d) => ({ ...d, questions: d.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) }))
  const num = (v: string): number | null => (v.trim() === '' ? null : Number(v))

  return (
    <div className="grid cols-2" style={{ alignItems: 'start' }}>
      <section className="card stack">
        <h2>Papers</h2>
        {(['questionPaper', 'markScheme'] as const).map((k) => (
          <div key={k} className="check-row">
            <FileText size={18} />
            <div className="grow"><b>{k === 'questionPaper' ? 'Question paper' : 'Mark scheme'}</b><div className="small muted">{test[k] ? `${test[k]!.pages} pages` : 'Not added'}</div></div>
            {test[k] && <button className="btn ghost" onClick={() => void window.markdock.openFile(test.id, test[k]!.file)}>Open</button>}
            <button className="btn" disabled={!!busy} onClick={() => void addPaper(k)}>{busy === k ? <Loader2 size={15} className="spin" /> : <Upload size={15} />}{test[k] ? 'Replace' : 'Add'}</button>
          </div>
        ))}
        <button className="btn primary" disabled={!test.questionPaper || !!busy} onClick={() => void readStructure()}>{busy === 'read' ? <Loader2 size={16} className="spin" /> : null}Read the questions and marks with Claude</button>
        <p className="muted small" style={{ margin: 0 }}>Add the question paper as a PDF, photos or a scan. MarkDock works out every question, its parts and their maximum marks. Without a question paper it learns them from the first scripts.</p>
      </section>

      <section className="card stack">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <h2>Questions and marks</h2>
          {draft.confirmed && !dirty ? <span className="pill ok"><CheckCircle2 size={13} />Confirmed</span> : draft.questions.length ? <span className="pill warn">Not confirmed</span> : null}
        </div>
        {draft.choiceNote && <div className="notice small">{draft.choiceNote}</div>}
        {draft.questions.length === 0 ? <p className="muted small">No questions yet.</p> : (
          <table className="table">
            <thead><tr><th style={{ width: 70 }}>Question</th><th style={{ width: 80 }}>Max</th><th>Parts (id: max)</th><th style={{ width: 70 }}>Essay</th><th /></tr></thead>
            <tbody>
              {draft.questions.map((q, i) => (
                <tr key={i}>
                  <td><input className="input" value={q.id} onChange={(e) => setQ(i, { id: e.target.value, label: `Q${e.target.value}` })} /></td>
                  <td><input className="input" value={q.max ?? ''} onChange={(e) => setQ(i, { max: num(e.target.value) })} /></td>
                  <td><input className="input" placeholder="e.g. 1a: 2, 1b: 3" value={q.parts.map((p) => `${p.id}${p.max !== null ? `: ${p.max}` : ''}`).join(', ')}
                    onChange={(e) => setQ(i, { parts: e.target.value.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [id, m] = x.split(':').map((y) => y.trim()); return { id, label: id, max: m ? Number(m) : null } }) })} /></td>
                  <td><Toggle on={!!q.essay} onChange={(v) => setQ(i, { essay: v })} label="" /></td>
                  <td><button className="btn ghost icon" onClick={() => setDraft((d) => ({ ...d, questions: d.questions.filter((_, j) => j !== i) }))}><Trash2 size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="row">
          <button className="btn" onClick={() => setDraft((d) => ({ ...d, questions: [...d.questions, { id: String(d.questions.length + 1), label: `Q${d.questions.length + 1}`, max: null, parts: [] }] }))}><Plus size={15} />Add question</button>
          <Field label="Paper total"><input className="input" style={{ width: 100 }} value={draft.total ?? ''} onChange={(e) => setDraft((d) => ({ ...d, total: num(e.target.value) }))} /></Field>
        </div>
        <div className="row">
          <button className="btn primary" disabled={!draft.questions.length} onClick={() => void saveStructure({ ...draft, confirmed: true, source: draft.source === 'none' ? 'manual' : draft.source }).then(() => toast('Questions confirmed', 'ok'))}>Confirm questions and marks</button>
          {dirty && <button className="btn" onClick={() => setDraft(test.structure)}>Undo changes</button>}
        </div>
      </section>
    </div>
  )
}
