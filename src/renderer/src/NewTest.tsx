import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, FileText, Info, RefreshCw, Table2, Upload, X } from 'lucide-react'
import { resumeClock } from '@shared/limits'
import type { GradeBoundary, StoredFile, Test, TestStructure } from '@shared/types'
import { cleanError, uid, useApp } from './state'
import { Boundaries, Field, IconBtn, Modal, plural, Spinner, Thumb, today } from './components'
import { QuestionsTable } from './QuestionsTable'
import { droppedFiles, paperPage, PAPER_NAME, readPapers, removePaper, storePaper, toStructure, type InFile, type PaperKind } from './lib/papers'

const STEPS = ['Details', 'Question paper', 'Mark scheme', 'Questions and marks']
const EMPTY: TestStructure = { questions: [], total: null, confirmed: false, source: 'none' }
type Paper = (StoredFile & { name: string }) | 'skipped' | null
type Read = { state: 'idle' } | { state: 'reading' } | { state: 'failed'; error: string } | { state: 'review' } | { state: 'manual' }

/**
 * New test: the details, the question paper, the mark scheme, then the
 * questions and marks Claude read from them, all before the test is made.
 * After creating, the test opens on Scan.
 */
export function NewTest(): React.JSX.Element {
  const { newTest, openNewTest, classes, library, settings, updateLibrary, go, queue, toast, setPaperReading } = useApp()
  const sample = newTest?.sample
  const [id] = useState(() => sample?.id ?? uid())
  const [step, setStep] = useState(sample?.step ?? 0)
  const [classId, setClassId] = useState(newTest?.classId && classes.some((c) => c.id === newTest.classId) ? newTest.classId : classes[0]?.id ?? '')
  const [name, setName] = useState(sample?.name ?? '')
  const [date, setDate] = useState(sample?.date ?? today())
  const [paperCode, setPaperCode] = useState('')
  const [papers, setPapers] = useState<Record<PaperKind, Paper>>(sample?.papers ?? { questionPaper: null, markScheme: null, insert: null })
  const [adding, setAdding] = useState<PaperKind | null>(null)
  const [read, setRead] = useState<Read>({ state: sample ? 'review' : 'idle' })
  const [draft, setDraft] = useState<TestStructure>(sample?.draft ?? EMPTY)
  const [needsInsert, setNeedsInsert] = useState<string[]>([])
  const [boundaries, setBoundaries] = useState<GradeBoundary[]>(settings?.gradeBoundaries ?? [])
  const [over, setOver] = useState(false)
  const created = useRef(false)
  const readFor = useRef<string>('') // which papers the current reading is for
  const stored = (k: PaperKind): (StoredFile & { name: string }) | undefined => { const p = papers[k]; return p && p !== 'skipped' ? p : undefined }

  const close = (): void => {
    // Nothing made: the pages already stored go too.
    if (!created.current) void window.markdock.deleteTest(id)
    openNewTest(null)
  }

  const addFiles = async (kind: PaperKind, files: InFile[]): Promise<void> => {
    if (!files.length) return
    setAdding(kind)
    try {
      const s = await storePaper(id, kind, files, stored(kind))
      setPapers((p) => ({ ...p, [kind]: s }))
      if (kind !== 'insert') setRead({ state: 'idle' }) // the questions come from the other two
    } catch (e) { toast(cleanError(e), 'crit') } finally { setAdding(null) }
  }
  const pick = async (kind: PaperKind): Promise<void> => addFiles(kind, await window.markdock.pickFiles('papers'))
  const remove = async (kind: PaperKind): Promise<void> => {
    const s = stored(kind)
    if (s) await removePaper(id, kind, s)
    setPapers((p) => ({ ...p, [kind]: null }))
    if (kind !== 'insert') setRead({ state: 'idle' })
  }

  const qp = stored('questionPaper'), ms = stored('markScheme'), ins = stored('insert')
  const anyPaper = !!qp || !!ms

  // Step 4 starts reading as soon as it opens.
  const startReading = (): void => {
    const key = `${qp?.addedAt}-${ms?.addedAt}`
    readFor.current = key
    setRead({ state: 'reading' })
    setPaperReading(id, true)
    void readPapers(id, qp?.pages ?? 0, ms?.pages ?? 0).then(async (r) => {
      if (readFor.current !== key) return
      if (!r.ok) {
        if (created.current) toast('Claude couldn’t read the question paper.', 'crit', { sub: `${r.message} Try again on the Paper tab.` })
        setRead({ state: 'failed', error: r.message })
        return
      }
      const s = toStructure(r.data)
      if (created.current) {
        // She pressed Confirm later: the questions go to the test, waiting for her to confirm.
        await updateLibrary((l) => ({ ...l, tests: l.tests.map((t) => (t.id === id ? { ...t, structure: t.structure.questions.length ? t.structure : s, needsInsert: r.data.needsInsert, paperCode: t.paperCode ?? r.data.paperCode ?? undefined } : t)) }))
        toast(`Read the question paper: ${plural(s.questions.length, 'question')}`, 'ok', { sub: 'Check them on the Paper tab, then confirm.' })
      } else {
        setDraft(s)
        setNeedsInsert(r.data.needsInsert ?? [])
        if (!paperCode && r.data.paperCode) setPaperCode(r.data.paperCode)
        setRead({ state: 'review' })
      }
    }).finally(() => setPaperReading(id, false))
  }
  useEffect(() => { if (step === 3 && anyPaper && read.state === 'idle') startReading() }, [step])

  const create = async (later: boolean): Promise<void> => {
    const cls = classes.find((c) => c.id === classId)
    if (!cls || !name.trim()) return
    const structure: TestStructure = later || !draft.questions.length ? EMPTY : { ...draft, confirmed: true, source: read.state === 'manual' ? 'manual' : 'question-paper' }
    const t: Test = {
      id, classId, name: name.trim(), date: date || undefined, paperCode: paperCode.trim() || undefined,
      questionPaper: qp ? { file: qp.file, pages: qp.pages, addedAt: qp.addedAt } : undefined,
      markScheme: ms ? { file: ms.file, pages: ms.pages, addedAt: ms.addedAt } : undefined,
      insert: ins ? { file: ins.file, pages: ins.pages, addedAt: ins.addedAt } : undefined, needsInsert,
      structure, createdAt: Date.now(),
      gradeBoundaries: JSON.stringify(boundaries) === JSON.stringify(settings?.gradeBoundaries) ? undefined : boundaries
    }
    created.current = true
    await updateLibrary((l) => ({ ...l, tests: [...l.tests, t] }))
    openNewTest(null)
    go({ kind: 'test', id, tab: 'scan' })
    toast(`${t.name} created`, 'ok', { sub: later && read.state === 'reading' ? 'Claude carries on reading the question paper.' : 'Scan the scripts next.' })
  }

  const detailsOk = !!classId && !!name.trim() && !library.tests.some((t) => t.classId === classId && t.name.toLowerCase() === name.trim().toLowerCase())
  const paused = !!queue.pausedUntil && read.state === 'reading'
  const canCreate = !anyPaper || read.state === 'review' || read.state === 'manual'

  /* ------------------------------------------------------------------ steps */

  const paperStep = (kind: PaperKind): React.JSX.Element => {
    const p = papers[kind]
    const s = stored(kind)
    const label = PAPER_NAME[kind]
    if (p === 'skipped') {
      return (
        <>
          <div className="note"><Info size={15} /><div><b>No {label.toLowerCase()}.</b> {kind === 'markScheme'
            ? 'Claude can read marks you have written, but it can’t mark scripts without the mark scheme. You can add it later on the Paper tab.'
            : 'MarkDock learns the questions from the marks you have written. To have Claude mark scripts, add the paper later on the Paper tab.'}</div></div>
          <div><button type="button" className="btn" onClick={() => setPapers((x) => ({ ...x, [kind]: null }))}><Upload size={15} />Add it after all</button></div>
        </>
      )
    }
    if (s) {
      return (
        <>
          <div className="files">
            <div className="frow"><FileText size={15} /><div className="grow"><b>{s.name}</b><small>{plural(s.pages, 'page')}</small></div>
              <button type="button" className="btn" disabled={!!adding} onClick={() => void pick(kind)}>{adding === kind ? <Spinner /> : null}Replace</button>
              <IconBtn icon={<X size={15} />} tip="Remove" left onClick={() => void remove(kind)} />
            </div>
          </div>
          <div className="thumbs">
            {Array.from({ length: Math.min(6, s.pages) }, (_, i) => <Thumb key={`${s.addedAt}-${i}`} testId={id} page={{ file: paperPage(kind, i), width: 0, height: 0, blank: false, redInk: 0 }} n={i + 1} style={{ width: 54 }} />)}
            {s.pages > 6 && <span className="faint" style={{ alignSelf: 'center' }}>+ {s.pages - 6} more</span>}
          </div>
        </>
      )
    }
    return (
      <>
        <p>{kind === 'questionPaper' ? 'MarkDock reads every question, its parts and their marks from it.' : 'Claude marks from it, and only from it. MarkDock also reads the maximum marks for each part.'}</p>
        <div className={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void droppedFiles(e.dataTransfer.files).then((f) => addFiles(kind, f)) }}>
          {adding === kind ? <><Spinner size={20} /><b>Adding the pages…</b></> : <>
            <Upload size={22} /><b>Drop the {label.toLowerCase()} here</b><span>A PDF, or photos of the pages</span>
            <div style={{ marginTop: 8 }}><button type="button" className="btn" onClick={() => void pick(kind)}>Choose files</button></div>
          </>}
        </div>
        <div><button type="button" className="lnk" onClick={() => { setPapers((x) => ({ ...x, [kind]: 'skipped' })); setStep(step + 1) }}>I don’t have it</button></div>
      </>
    )
  }

  /** The reading texts that come with some papers. Never in the way: most papers have none. */
  const insertRow = (
    <div className="files">
      <div className="frow"><FileText size={15} /><div className="grow"><b>Insert <span className="faint" style={{ fontWeight: 400 }}>(optional)</span></b><small>{ins ? `${ins.name} · ${plural(ins.pages, 'page')}` : 'The reading texts, if this paper has them in a separate booklet'}</small></div>
        <button type="button" className="btn" disabled={!!adding} onClick={() => void pick('insert')}>{adding === 'insert' ? <Spinner /> : ins ? null : <Upload size={15} />}{ins ? 'Replace' : 'Add'}</button>
        {ins && <IconBtn icon={<X size={15} />} tip="Remove" left onClick={() => void remove('insert')} />}
      </div>
    </div>
  )

  const boundariesField = (
    <div className="field"><span className="lbl">Grade boundaries for this test {JSON.stringify(boundaries) === JSON.stringify(settings?.gradeBoundaries) && <span className="faint">· from Settings</span>}</span><Boundaries value={boundaries} onChange={setBoundaries} /></div>
  )

  let body: React.JSX.Element
  if (step === 0) {
    body = <>
      <h3>Details</h3>
      <div className="grid2">
        <Field label="Class"><select className="inp" value={classId} onChange={(e) => setClassId(e.target.value)}>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Date"><input className="inp" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      <Field label="Test name"><input className="inp" autoFocus placeholder="e.g. November mock · Paper 1" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && detailsOk) setStep(1) }} /></Field>
      {name.trim() && !detailsOk && classId && <p className="hint amb">This class already has a test with that name.</p>}
      <Field label={<>Paper code <span className="faint">(optional)</span></>} style={{ width: 200 }}><input className="inp mono" placeholder="e.g. 0500/12" value={paperCode} onChange={(e) => setPaperCode(e.target.value)} /></Field>
    </>
  } else if (step === 1 || step === 2) {
    body = <><h3>{STEPS[step]}</h3>{paperStep(step === 1 ? 'questionPaper' : 'markScheme')}
      {step === 1 && qp && insertRow}</>
  } else if (!anyPaper) {
    body = <>
      <h3>Questions and marks</h3>
      <div className="note"><Info size={15} /><div><b>No question paper or mark scheme.</b> MarkDock learns the questions from the first scripts. You can add the papers later on the Paper tab.</div></div>
      {boundariesField}
    </>
  } else if (read.state === 'reading' || read.state === 'idle') {
    body = <>
      <h3>Questions and marks</h3>
      {paused
        ? <><div className="note a"><AlertTriangle size={15} /><div><b>Claude has paused:</b> {Number.isFinite(queue.pausedUntil) ? `the Claude usage limit is reached. It finishes reading the paper by itself at ${resumeClock(queue.pausedUntil!)}.` : 'Claude is signed out. Sign in, then press Resume.'}</div></div>
          <p className="hint">Press Confirm later to create the test now. The Paper tab shows Confirm until you check the questions.</p></>
        : <div className="wait"><div className="row"><Spinner />Claude is reading the question paper…</div><div className="prog run"><i /></div><p className="hint">Usually about a minute. You can confirm later and start scanning now: the Paper tab will remind you.</p></div>}
    </>
  } else if (read.state === 'failed') {
    body = <>
      <h3>Questions and marks</h3>
      <div className="note r"><AlertTriangle size={15} /><div><b>Claude couldn’t read the question paper.</b> {read.error}</div></div>
      <div className="row"><button type="button" className="btn" onClick={startReading}><RefreshCw size={15} />Try again</button><button type="button" className="btn" onClick={() => setRead({ state: 'manual' })}><Table2 size={15} />Enter them myself</button></div>
    </>
  } else {
    body = <>
      <h3>Questions and marks</h3>
      <p>{read.state === 'review' ? 'Check what Claude read. Change anything that’s wrong.' : 'Type each question, its parts and their marks.'}</p>
      {read.state === 'review' && needsInsert.length > 0 && !ins && <><div className="note a"><AlertTriangle size={15} /><div><b>{needsInsert.map((q) => `Q${q}`).join(', ')} {needsInsert.length === 1 ? 'uses' : 'use'} reading texts from the insert.</b> Add it so Claude can check what students took from them. Without it, reading marks are less reliable.</div></div>{insertRow}</>}
      <QuestionsTable value={draft} onChange={setDraft} />
      {boundariesField}
    </>
  }

  let foot: React.JSX.Element
  const back = step > 0 ? <button type="button" className="btn ghost" onClick={() => setStep(step - 1)}>Back</button> : <button type="button" className="btn ghost" onClick={close}>Cancel</button>
  if (step === 0) foot = <><div className="grow">{back}</div><button type="button" className="btn pri" disabled={!detailsOk} onClick={() => setStep(1)}>Next</button></>
  else if (step < 3) foot = <><div className="grow">{back}</div><button type="button" className="btn pri" disabled={!!adding || papers[step === 1 ? 'questionPaper' : 'markScheme'] === null} onClick={() => setStep(step + 1)}>Next</button></>
  else foot = <>
    <div className="grow">{back}</div>
    {anyPaper && !canCreate && <button type="button" className={`btn ${paused ? 'pri' : ''}`} onClick={() => void create(true)}>Confirm later</button>}
    {!paused && <button type="button" className="btn pri" disabled={!canCreate || (read.state === 'manual' && !draft.questions.length)} onClick={() => void create(false)}>Create test</button>}
  </>

  return (
    <Modal size="wide" title="New test" onClose={close} footer={foot}>
      <div className="nt">
        <div className="nt-steps">
          {STEPS.map((s, i) => {
            const skipped = (i === 1 && papers.questionPaper === 'skipped') || (i === 2 && papers.markScheme === 'skipped')
            const can = i < step || (i === step + 1 && step === 0 && detailsOk)
            return (
              <button type="button" key={s} className={`nt-s ${i === step ? 'on' : i < step ? 'done' : ''} ${skipped ? 'skip' : ''} ${can && i !== step ? 'go' : ''}`} disabled={!can || i === step} onClick={() => setStep(i)}>
                <i>{i < step ? (skipped ? "–" : <Check size={12} />) : i + 1}</i><span>{s}</span>{skipped && <small>skipped</small>}
              </button>
            )
          })}
        </div>
        <div className="nt-b">{body}</div>
      </div>
    </Modal>
  )
}
