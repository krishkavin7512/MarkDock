import { useEffect, useState } from 'react'
import { AlertTriangle, ChevronRight, Download, ExternalLink, FileCheck2, FileText, ListChecks, MoreHorizontal, Pencil, RefreshCw, ScanLine, Table2, Trash2, X } from 'lucide-react'
import { blankText, paperTotal, percentage, questionMark, stats, structureTotal } from '@shared/marks'
import { resumeClock } from '@shared/limits'
import type { TestTab } from '@shared/types'
import { cleanError, needsCheck, useApp } from '../state'
import { useScan } from '../scan'
import { Dot, Empty, Field, fmtDate, IconBtn, Menu, Modal, ownPageUrl, PageView, plural, Spinner, Thumb } from '../components'
import { MarksSheet, type CellRef } from '../MarksSheet'
import { Viewer, type ViewerItem } from '../Viewer'
import { useTestOps, type TestOps } from '../testOps'
import { markLabel, scriptTone } from '../lib/issues'
import { onScripts, stageText } from '../lib/pipeline'
import { ScanTab } from './ScanTab'
import { CheckTab, ScriptView } from './CheckTab'
import { PaperTab } from './PaperTab'

/** A test is a workspace: Marks · Scan · Check · Paper. */
export function TestPage({ testId }: { testId: string }): React.JSX.Element {
  const { view, go, scripts, loadScripts, syncPdfs, ask, deleteTest, toast } = useApp()
  const ops = useTestOps(testId)
  const [details, setDetails] = useState<{ name: string; date: string; paperCode: string } | null>(null)
  const [exporting, setExporting] = useState(false)
  // Files the PDFs of older scripts under the readable Scripts folder too.
  useEffect(() => { void loadScripts(testId).then(() => syncPdfs(testId)) }, [testId])

  if (!ops) return <Empty icon={<FileText size={28} />} title="This test is no longer here" />
  const { test, cls, list } = ops
  const loaded = scripts[testId] !== undefined
  const v = view.kind === 'test' ? view : null
  const tab: TestTab = v?.tab ?? (list.length ? 'marks' : 'scan')
  const setTab = (t: TestTab): void => go({ kind: 'test', id: testId, tab: t })
  const toCheck = list.filter(needsCheck).length
  const under = list.filter((s) => s.status === 'reading' || s.status === 'queued').length
  const max = structureTotal(test.structure)
  const avg = stats(list.map((s) => percentage(paperTotal(s, test.structure), max))).average
  const unconfirmed = test.structure.questions.length > 0 && !test.structure.confirmed

  const exportExcel = async (): Promise<void> => {
    setExporting(true)
    try {
      const path = await window.markdock.exportExcel(testId)
      if (path) toast('Exported to Excel', 'ok', { sub: path, action: { label: 'Open', run: () => void window.markdock.openExport() } })
    } catch (e) { toast('Couldn’t export.', 'crit', { sub: cleanError(e) }) } finally { setExporting(false) }
  }
  const saveDetails = async (): Promise<void> => {
    if (!details?.name.trim()) return
    const renamed = details.name.trim() !== test.name
    await ops.patchTest({ name: details.name.trim(), date: details.date || undefined, paperCode: details.paperCode.trim() || undefined })
    setDetails(null)
    if (renamed) await syncPdfs(testId)
  }
  const remove = async (): Promise<void> => {
    const ok = await ask({
      title: `Delete ${test.name}?`, confirm: 'Delete test', danger: true,
      body: <p>{list.length
        ? <>Its <b style={{ color: 'var(--ink)' }}>{plural(list.length, 'script')}</b>, their marks and PDFs{test.questionPaper || test.markScheme ? ', and its papers' : ''} are deleted.</>
        : test.questionPaper || test.markScheme ? 'Its papers are deleted.' : 'It has no scripts yet.'} This can’t be undone.</p>
    })
    if (!ok) return
    try { await deleteTest(testId); toast(`${test.name} deleted`, 'ok') } catch (e) { toast(cleanError(e), 'crit') }
  }

  const meta = [fmtDate(test.date), list.length ? plural(list.length, 'script') : 'no scripts yet', list.length && toCheck ? `${toCheck} to check` : null, under ? `${under} still with Claude` : list.length && !toCheck ? 'all done' : null, avg !== null ? `class average ${Math.round(avg)}%` : null].filter(Boolean).join(' · ')

  return (
    <>
      <header className="ph">
        <div className="crumb"><a onClick={() => go({ kind: 'class', id: cls.id })}>{cls.name}</a><ChevronRight size={12} /></div>
        <div className="ph-row">
          <div>
            <h1>{test.name}</h1>
            <p className="meta">{meta}</p>
          </div>
          <div className="acts">
            <button type="button" className="btn" disabled={!list.length || exporting} onClick={() => void exportExcel()}>{exporting ? <Spinner /> : <Download size={15} />}Export to Excel</button>
            <Menu button={(t) => <IconBtn icon={<MoreHorizontal size={15} />} tip="More" left onClick={t} />} items={[
              { label: 'Edit details', icon: <Pencil size={15} />, onClick: () => setDetails({ name: test.name, date: test.date ?? '', paperCode: test.paperCode ?? '' }) },
              { label: 'Grade boundaries', icon: <Table2 size={15} />, onClick: () => setTab('paper') },
              { label: 'Delete test', icon: <Trash2 size={15} />, danger: true, divider: true, onClick: () => void remove() }
            ]} />
          </div>
        </div>
        <nav className="tabs">
          {(['marks', 'scan', 'check', 'paper'] as const).map((k) => (
            <button key={k} type="button" className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>
              {k[0].toUpperCase() + k.slice(1)}
              {k === 'check' && toCheck > 0 && <span className="num-s">{toCheck}</span>}
              {k === 'paper' && unconfirmed && <span className="tag a">Confirm</span>}
            </button>
          ))}
        </nav>
      </header>

      {loaded && tab === 'marks' && <MarksTab ops={ops} />}
      {tab === 'scan' && <ScanTab ops={ops} />}
      {loaded && tab === 'check' && <CheckTab ops={ops} />}
      {tab === 'paper' && <PaperTab ops={ops} />}

      {details && (
        <Modal title="Edit details" onClose={() => setDetails(null)} footer={<>
          <div className="grow" /><button type="button" className="btn ghost" onClick={() => setDetails(null)}>Cancel</button>
          <button type="button" className="btn pri" disabled={!details.name.trim()} onClick={() => void saveDetails()}>Save</button>
        </>}>
          <div className="mb">
            <Field label="Test name"><input className="inp" autoFocus value={details.name} onChange={(e) => setDetails({ ...details, name: e.target.value })} /></Field>
            <div className="grid2">
              <Field label="Date"><input className="inp" type="date" value={details.date} onChange={(e) => setDetails({ ...details, date: e.target.value })} /></Field>
              <Field label={<>Paper code <span className="faint">(optional)</span></>}><input className="inp mono" value={details.paperCode} onChange={(e) => setDetails({ ...details, paperCode: e.target.value })} /></Field>
            </div>
            <p className="hint">Renaming the test renames its folder of scripts too.</p>
          </div>
        </Modal>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ Marks */

function MarksTab({ ops }: { ops: TestOps }): React.JSX.Element {
  const { view, go, queue } = useApp()
  const { batches } = useScan()
  const { test, cls, list } = ops
  const v = view.kind === 'test' ? view : null
  const [selected, setSelected] = useState<CellRef | null>(v?.scriptId && v.key ? { scriptId: v.scriptId, key: v.key, kind: 'mark' } : null)
  const [panel, setPanel] = useState<string | null>(v?.scriptId ?? null)
  const [remarks, setRemarks] = useState(false)
  const [editingWhat, setEditingWhat] = useState<string | null>(null)
  const [editText, setEditText] = useState<{ ref: CellRef; value: string } | null>(null)

  if (!list.length) {
    return (
      <div className="pane">
        <Empty icon={<Table2 size={28} />} title="No scripts yet" action={<button type="button" className="btn pri" onClick={() => go({ kind: 'test', id: test.id, tab: 'scan' })}><ScanLine size={15} />Go to Scan</button>}>
          Scan the scripts and the marks fill in here, student by student. Claude reads your marks, or marks the scripts itself when they aren’t marked yet.
        </Empty>
      </div>
    )
  }

  const working = batches.find((b) => b.testId === test.id && b.state === 'working')
  const p = working?.progress
  const read = list.filter((s) => s.status !== 'reading' && s.status !== 'queued').length
  const textOf = (ref: CellRef): string => { const sc = list.find((s) => s.id === ref.scriptId); return ref.kind === 'overall' ? sc?.overallRemark ?? '' : sc?.remarks[ref.key] ?? '' }
  const saveText = (): void => {
    if (!editText) return
    const { ref, value } = editText
    void ops.patchScript(ref.scriptId, (s) => (ref.kind === 'overall' ? { ...s, overallRemark: value } : { ...s, remarks: { ...s.remarks, [ref.key]: value } }))
    setEditText(null)
  }

  let bar: React.JSX.Element
  if (editingWhat) bar = <><span className="muted">Editing {editingWhat}</span><span className="faint">Enter saves · Esc cancels</span><span className="grow" /></>
  else if (working && queue.pausedUntil) bar = <><Dot tone="a" /><span className="amb">Waiting for Claude · {Number.isFinite(queue.pausedUntil) ? `carries on at ${resumeClock(queue.pausedUntil)}` : 'signed out'}</span><span className="grow" /><span className="faint">{read} of {list.length} done</span></>
  else if (working) {
    bar = <>
      <Spinner /><span>{stageText(p)}</span>
      <div className={`prog ${onScripts(p) ? '' : 'run'}`} style={{ width: 160 }}><i style={{ width: p && p.total ? `${(p.done / p.total) * 100}%` : '30%' }} /></div>
      <span className="grow" /><span className="faint">Rows fill in as each student is done</span>
    </>
  } else {
    bar = <>
      <span className="muted">{plural(list.length, 'script')}</span><span className="faint">·</span>
      <span className="faint">Grey: from Claude</span><span className="faint">·</span>
      <span style={{ color: '#fff' }}>White: typed by you</span><span className="faint">·</span>
      <span className="amb">Amber: unsure</span><span className="grow" />
    </>
  }

  return (
    <div className="pane p0">
      <div className="tbar">
        {bar}
        <label className="check"><input type="checkbox" checked={remarks} onChange={(e) => setRemarks(e.target.checked)} />Show remarks</label>
      </div>
      <div className="sw">
        <MarksSheet test={test} cls={cls} scripts={list} boundaries={ops.boundaries} remarks={remarks} selected={selected}
          onSelect={(c) => { setSelected(c); setPanel(c.scriptId) }}
          onStudent={(id) => { setSelected(null); setPanel(id) }}
          onEditMark={ops.editMark} onEditing={setEditingWhat}
          onEditText={(ref) => setEditText({ ref, value: textOf(ref) })} />
      </div>
      {panel && list.some((s) => s.id === panel) && (
        <StudentPanel ops={ops} scriptId={panel} cell={selected?.scriptId === panel && selected.kind === 'mark' ? selected.key : null}
          onClose={() => { setPanel(null); setSelected(null) }}
          onSee={(key) => setSelected({ scriptId: panel, key, kind: 'mark' })}
          onEditText={(ref) => setEditText({ ref, value: textOf(ref) })} />
      )}
      {editText && (
        <Modal title={editText.ref.kind === 'overall' ? 'Overall remarks' : `Remarks for ${markLabel(editText.ref.key, test)}`} onClose={() => setEditText(null)} footer={<>
          <div className="grow" /><button type="button" className="btn ghost" onClick={() => setEditText(null)}>Cancel</button>
          <button type="button" className="btn pri" onClick={saveText}>Save</button>
        </>}>
          <div className="mb"><textarea className="inp" rows={6} autoFocus style={{ fontFamily: 'var(--font)', fontSize: 13 }} value={editText.value} onChange={(e) => setEditText({ ...editText, value: e.target.value })} /></div>
        </Modal>
      )}
    </div>
  )
}

/** A student's script beside the sheet: the pages, the marks with her remarks, and what can be done with it. */
function StudentPanel({ ops, scriptId, cell, onClose, onSee, onEditText }: { ops: TestOps; scriptId: string; cell: string | null; onClose: () => void; onSee: (key: string) => void; onEditText: (r: CellRef) => void }): React.JSX.Element {
  const { test, cls, list } = ops
  const sc = list.find((s) => s.id === scriptId)!
  const [viewing, setViewing] = useState<number | null>(null)
  const [over, setOver] = useState(false)
  const st = cls.students.find((s) => s.id === sc.studentId)
  const status = sc.byClaude && sc.status === 'check' ? 'Marked by Claude, to check' : sc.status === 'ok' ? (sc.byClaude ? 'Marked by Claude, checked by you' : 'Done') : sc.status === 'check' ? 'To check' : sc.status === 'error' ? 'Couldn’t read' : 'Reading'
  const busy = ops.busy[sc.id] || sc.status === 'reading' || sc.status === 'queued'
  const c = cell ? sc.marks[cell] : undefined
  const items: ViewerItem[] = sc.pages.map((p, i) => ({ key: `${sc.id}-${i}`, label: `Page ${i + 1}`, load: () => ownPageUrl(test.id, p.file) }))
  const unsure = (key: string): boolean => { const m = sc.marks[key]; return (m?.source === 'read' && m.confidence !== 'high') || (m?.source === 'claude' && m.confidence === 'low') }
  /** A number read from a page is a link to where it is written. */
  const see = (key: string): { className: string; title?: string; onClick?: () => void } => {
    const p = sc.marks[key]?.page, cls2 = unsure(key) ? 'amb' : ''
    return p !== undefined && sc.pages[p] ? { className: `${cls2} see`, title: `Show it on page ${p + 1}`, onClick: () => onSee(key) } : { className: cls2 }
  }

  return (
    <aside className="panel" aria-label="Student">
      <div className="pnh">
        <div>
          <b className={st || busy ? '' : 'amb'}>{st?.name ?? (busy ? sc.readName ?? 'Reading…' : 'Unknown student')}</b>
          <p className="meta"><Dot tone={scriptTone(sc)} />{status}{sc.readName && sc.readName !== st?.name ? ` · written as “${sc.readName}”` : ''} · {plural(sc.pages.length, 'page')}</p>
        </div>
        <IconBtn icon={<X size={15} />} tip="Close" left onClick={onClose} />
      </div>
      <div className="pnb">
        {sc.byClaude && (
          <div className="row" style={{ marginBottom: 14 }}>
            <button type="button" className="btn pri" disabled={busy} onClick={() => setOver(true)}><ListChecks size={15} />See the corrections{sc.fixes?.length ? ` (${sc.fixes.length})` : ''}</button>
            <button type="button" className="btn" disabled={busy} onClick={() => void ops.openCorrected(sc)}><FileCheck2 size={15} />Corrected PDF</button>
          </div>
        )}
        {cell ? (
          <div className="stack" style={{ gap: 10 }}>
            {c?.page !== undefined && sc.pages[c.page]
              ? <PageView testId={test.id} page={sc.pages[c.page]} box={c.box} onOpen={() => setViewing(c.page!)} />
              : <p className="hint">{!c ? 'Worked out from the part marks.' : c.source === 'claude' ? <><b style={{ color: 'var(--ink)', fontWeight: 500 }}>{markLabel(cell, test)}: {c.value}.</b> {c.note}</> : c.source === 'teacher' ? '' : 'No place on the paper is recorded for this mark.'}</p>}
            {c && c.source !== 'claude' && unsure(cell) && <div className="note a"><AlertTriangle size={15} /><div><b>{markLabel(cell, test)}: read as {c.value ?? 'nothing'}.</b> Claude wasn’t sure{c.note ? `: ${c.note}` : ''}. Type the right mark in the sheet, or press Looks right in Check.</div></div>}
            {c?.source === 'teacher' && <p className="hint">You typed this mark.</p>}
          </div>
        ) : (
          <>
            <h4 style={{ marginTop: 0 }}>Pages</h4>
            <div className="thumbs">{sc.pages.map((p, i) => <Thumb key={i} testId={test.id} page={p} n={i + 1} onClick={() => setViewing(i)} />)}</div>
          </>
        )}
        <h4>Marks and remarks</h4>
        {test.structure.questions.map((q) => {
          const total = questionMark(sc, q)
          return (
            <div key={q.id} className="pq">
              <div className="pq-h">
                <b>{q.label}</b>
                <span className="num">
                  {q.parts.some((p) => (sc.marks[p.id]?.value ?? null) !== null) && <>{q.parts.map((p, k) => <span key={p.id}>{k > 0 && ' + '}<span {...see(p.id)}>{sc.marks[p.id]?.value ?? '–'}</span></span>)} = </>}
                  <b {...see(q.id)}>{total ?? (blankText(sc, q, test.structure) || '–')}</b>
                </span>
              </div>
              <p className="rem" style={{ cursor: 'pointer' }} title="Click to change" onClick={() => onEditText({ scriptId: sc.id, key: q.id, kind: 'remark' })}>
                {sc.remarks[q.id] ? `“${sc.remarks[q.id]}”` : <span className="faint">No remark</span>}
              </p>
            </div>
          )
        })}
        <h4>Overall</h4>
        <p className="rem" style={{ cursor: 'pointer' }} title="Click to change" onClick={() => onEditText({ scriptId: sc.id, key: 'overall', kind: 'overall' })}>
          {sc.overallRemark ? `“${sc.overallRemark}”` : <span className="faint">No overall remark</span>}
        </p>
      </div>
      <div className="pnf">
        <select className="inp sm" aria-label="Student" value={sc.studentId ?? ''} onChange={(e) => void ops.setStudent(sc, e.target.value || null)}>
          <option value="">Unknown student</option>
          {cls.students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button type="button" className="btn" disabled={busy} onClick={() => void ops.reread(sc)}>{busy ? <Spinner /> : <RefreshCw size={15} />}{sc.byClaude ? 'Mark again' : sc.issues.some((i) => i.kind === 'unmarked' && !i.resolved) ? 'Mark it' : 'Read again'}</button>
        <button type="button" className="btn" disabled={!sc.pdf} onClick={() => sc.pdf && void window.markdock.openFile(test.id, sc.pdf)}><ExternalLink size={15} />Open PDF</button>
        <span className="grow" />
        <IconBtn icon={<Trash2 size={15} />} tip="Delete script" left onClick={() => void ops.deleteScript(sc)} />
      </div>
      {viewing !== null && <Viewer items={items} start={viewing} onClose={() => setViewing(null)} />}
      {over && <Modal size="full" title={`${st?.name ?? 'Unknown student'} · ${test.name}`} onClose={() => setOver(false)}><div className="ck"><div className="ck-r"><ScriptView ops={ops} sc={sc} over /></div></div></Modal>}
    </aside>
  )
}
