import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileUp, Loader2, RotateCcw, ScanLine, Square, XCircle } from 'lucide-react'
import type { EsclScanRequest } from '@shared/escl'
import type { TestStructure } from '@shared/types'
import { cleanError, useApp } from '../state'
import { FeederTurnAnimation } from '../FeederGuide'
import { pdfToJpegs, processBatch, type Progress, type RawPage } from '../lib/pipeline'

const A4: EsclScanRequest = { source: 'Feeder', color: 'RGB24', dpi: 200, widthU: 2480, heightU: 3508, format: 'image/jpeg', intent: 'Document' }

type Phase = 'idle' | 'front' | 'flip' | 'back'
interface Batch { id: string; testId: string; label: string; raw: RawPage[]; state: 'waiting' | 'working' | 'done' | 'failed'; progress?: Progress; result?: { students: number; toCheck: number }; error?: string }

/**
 * Scanning a batch: whole students only, up to 35 sheets. The first pass scans
 * the fronts; she turns the stack around as the animation shows and the second
 * pass scans the backs. MarkDock works out the rest. Batches are read one after
 * another in the background, so she can scan the next batch straight away.
 */
export function ScanPage(): React.JSX.Element {
  const { library, settings, nav, updateLibrary, updateScripts, learning, go, toast } = useApp()
  const year = library.years.find((y) => y.id === settings?.currentYearId) ?? library.years.at(-1)
  const classes = library.classes.filter((c) => c.yearId === year?.id)
  const tests = library.tests.filter((t) => classes.some((c) => c.id === t.classId)).sort((a, b) => b.createdAt - a.createdAt)
  const [chosen, setTestId] = useState<string>(nav.testId ?? '')
  useEffect(() => { if (nav.page === 'scan' && nav.testId) setTestId(nav.testId) }, [nav])
  // This page is created before the library has loaded, so fall back to the newest test.
  const testId = tests.some((t) => t.id === chosen) ? chosen : tests[0]?.id ?? ''
  const test = library.tests.find((t) => t.id === testId)
  const cls = library.classes.find((c) => c.id === test?.classId)

  const [phase, setPhase] = useState<Phase>('idle')
  const [scanning, setScanning] = useState(false)
  const [waiting, setWaiting] = useState(false)
  // Pages of the batch being scanned; the counts are for the screen.
  const frontRef = useRef<Uint8Array[]>([]), backRef = useRef<Uint8Array[]>([])
  const [counts, setCounts] = useState({ front: 0, back: 0 })
  const recount = (): void => setCounts({ front: frontRef.current.length, back: backRef.current.length })
  const [loaded, setLoaded] = useState<boolean | null>(null)
  const [scannerError, setScannerError] = useState<string | null>(null)
  const [batches, setBatches] = useState<Batch[]>([])
  const [opening, setOpening] = useState<string | null>(null)
  const chain = useRef<Promise<void>>(Promise.resolve())
  const pass = useRef<1 | 2>(1)

  // Pages stream in while the feeder runs.
  useEffect(() => {
    const offPage = window.markdock.on('scan-page', ({ jpeg }) => { setWaiting(false); (pass.current === 1 ? frontRef : backRef).current.push(jpeg); recount() })
    const offWait = window.markdock.on('scan-waiting', () => setWaiting(true))
    return () => { offPage(); offWait() }
  }, [])

  // Is there paper in the feeder? Checked every few seconds while idle on this page.
  useEffect(() => {
    if (nav.page !== 'scan' || scanning) return
    let live = true
    const check = (): void => {
      void window.markdock.scannerStatus().then((s) => { if (live) { setLoaded(s.adfLoaded); setScannerError(null) } }, (e) => { if (live) { setLoaded(null); setScannerError(cleanError(e)) } })
    }
    check()
    const t = setInterval(check, 3000)
    return () => { live = false; clearInterval(t) }
  }, [nav.page, scanning])

  const runPass = async (n: 1 | 2): Promise<void> => {
    pass.current = n
    setScanning(true); setWaiting(false)
    if (n === 1) frontRef.current = []
    backRef.current = []
    recount()
    setPhase(n === 1 ? 'front' : 'back')
    try {
      const got = await window.markdock.scan(A4)
      if (!got) { toast('No pages came through. Check the papers are pushed into the feeder.', 'warn'); setPhase(n === 1 ? 'idle' : 'flip'); return }
      setPhase(n === 1 ? 'flip' : 'idle')
      if (n === 2) finishBatch(2)
    } catch (e) {
      toast(cleanError(e), 'crit')
      setPhase(n === 1 ? 'idle' : 'flip')
    } finally { setScanning(false); setWaiting(false) }
  }

  const enqueue = (raw: RawPage[], label: string): void => {
    if (!test) return
    const b: Batch = { id: crypto.randomUUID(), testId: test.id, label, raw, state: 'waiting' }
    setBatches((bs) => [b, ...bs])
    run(b)
  }
  const run = (b: Batch): void => {
    const set = (patch: Partial<Batch>): void => setBatches((bs) => bs.map((x) => (x.id === b.id ? { ...x, ...patch } : x)))
    chain.current = chain.current.then(async () => {
      set({ state: 'working', error: undefined })
      try {
        // Fresh copies: an earlier batch may have filled in the question structure.
        const lib = await window.markdock.library()
        const t = lib.tests.find((x) => x.id === b.testId), c = lib.classes.find((x) => x.id === t?.classId)
        if (!t || !c) throw new Error('This test is no longer in the library.')
        const saveStructure = async (s: TestStructure): Promise<void> => { await updateLibrary((l) => ({ ...l, tests: l.tests.map((x) => (x.id === t.id ? { ...x, structure: s } : x)) })) }
        const result = await processBatch(b.raw, { test: t, cls: c, learning, updateScripts, saveStructure, onProgress: (p) => set({ progress: p }) }, b.id, b.state !== 'failed')
        set({ state: 'done', result })
        toast(`${result.students} student${result.students === 1 ? '' : 's'} read${result.toCheck ? `, ${result.toCheck} to check` : ''}`, 'ok')
      } catch (e) {
        set({ state: 'failed', error: cleanError(e) })
      }
    })
  }

  const finishBatch = (passes: 1 | 2): void => {
    const f = frontRef.current, bk = passes === 2 ? backRef.current : []
    const raw: RawPage[] = [...f.map((jpeg) => ({ jpeg, pass: 1 as const })), ...bk.map((jpeg) => ({ jpeg, pass: 2 as const }))]
    frontRef.current = []; backRef.current = []; recount()
    setPhase('idle')
    if (raw.length) enqueue(raw, `${f.length} sheet${f.length === 1 ? '' : 's'}${passes === 2 ? ', both sides' : ''}`)
  }

  const importPdf = async (): Promise<void> => {
    const files = await window.markdock.pickFiles('papers')
    if (!files.length || !test) return
    const name = files.length === 1 ? files[0].name : `${files.length} files`
    setOpening(name)
    try {
      const raw: RawPage[] = []
      for (const f of files) for (const jpeg of f.ext === '.pdf' ? await pdfToJpegs(f.bytes) : [f.bytes]) raw.push({ jpeg, pass: 1 })
      enqueue(raw, `${name} (${raw.length} pages)`)
    } catch (e) { toast(cleanError(e), 'crit') } finally { setOpening(null) }
  }

  if (!tests.length) {
    return (
      <div className="page">
        <div className="page-head"><div><h1>Scan papers</h1></div></div>
        <div className="card stack"><p style={{ margin: 0 }}>Create a test first: open a class in the Library and press New test.</p><button className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={() => go({ page: 'library' })}>Open the Library</button></div>
      </div>
    )
  }

  const busy = scanning || phase === 'flip'
  const feederEmpty = loaded === false && !scanning
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Scan papers</h1><p>Whole students only, up to 35 sheets at a time. MarkDock sorts the pages, finds each student and reads the marks.</p></div>
        <div className="row">
          <select className="select" style={{ minWidth: 280 }} value={testId} disabled={busy} onChange={(e) => setTestId(e.target.value)}>
            {classes.map((c) => (
              <optgroup key={c.id} label={c.name}>
                {tests.filter((t) => t.classId === c.id).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
      </div>

      {test && !test.structure.questions.length && !test.questionPaper && (
        <div className="banner"><AlertTriangle size={18} /><div className="grow">This test has no question paper yet. MarkDock can still read the scripts and learn the questions from them, but adding the paper first is more accurate.</div><button className="btn" onClick={() => go({ page: 'test', testId: test.id })}>Add it</button></div>
      )}

      <div className="scanflow">
        <div className={`scanstep ${phase === 'idle' || phase === 'front' ? 'on' : 'done'}`}>
          <div className="row"><span className="n">1</span><b>Scan the front sides</b></div>
          <p className="small muted" style={{ margin: 0 }}>Put the scripts face up in the feeder on top of the printer, top edge first. Keep each student's sheets together.</p>
          {feederEmpty && phase === 'idle' && <div className="notice crit small"><XCircle size={15} />No paper in the feeder.</div>}
          {scannerError && phase === 'idle' && <div className="notice crit small"><XCircle size={15} />Can't reach the scanner: {scannerError}</div>}
          {phase === 'front' && <div className="row small"><Loader2 size={15} className="spin" />{waiting ? 'Waiting for the scanner…' : `Scanning… ${counts.front} page${counts.front === 1 ? '' : 's'}`}</div>}
          <div className="row">
            {phase === 'front'
              ? <button className="btn" onClick={() => void window.markdock.cancelScan()}><Square size={14} />Stop</button>
              : <button className="btn primary" disabled={busy || feederEmpty || !test} onClick={() => void runPass(1)}><ScanLine size={16} />Scan</button>}
          </div>
        </div>

        <div className={`scanstep ${phase === 'flip' || phase === 'back' ? 'on' : ''}`}>
          <div className="row"><span className="n">2</span><b>Scan the other sides</b></div>
          {phase === 'flip' || phase === 'back' ? (
            <>
              <p className="small muted" style={{ margin: 0 }}>{counts.front} front side{counts.front === 1 ? '' : 's'} scanned. Now the backs:</p>
              {phase === 'back' && <div className="row small"><Loader2 size={15} className="spin" />{waiting ? 'Waiting for the scanner…' : `Scanning… ${counts.back} of ${counts.front}`}</div>}
              {phase === 'flip' && feederEmpty && <div className="notice crit small"><XCircle size={15} />No paper in the feeder.</div>}
              <div className="row">
                {phase === 'back'
                  ? <button className="btn" onClick={() => void window.markdock.cancelScan()}><Square size={14} />Stop</button>
                  : <>
                      <button className="btn primary" disabled={scanning || feederEmpty} onClick={() => void runPass(2)}><ScanLine size={16} />Scan the other sides</button>
                      <button className="btn ghost" disabled={scanning} onClick={() => finishBatch(1)}>Only one side has writing</button>
                    </>}
              </div>
            </>
          ) : <p className="small muted" style={{ margin: 0 }}>After the fronts, turn the stack around as shown and scan again. Blank backs are fine: MarkDock skips them.</p>}
        </div>

        <div className={`scanstep ${batches.some((b) => b.state === 'working') ? 'on' : ''}`}>
          <div className="row"><span className="n">3</span><b>MarkDock reads them</b></div>
          <p className="small muted" style={{ margin: 0 }}>Marks fill in on the marks sheet as each student is read. You can scan the next batch meanwhile.</p>
          <div className="row">
            <button className="btn" disabled={!test} onClick={() => go({ page: 'test', testId })}>Open the marks sheet</button>
            <button className="btn ghost" disabled={busy || !test || !!opening} onClick={() => void importPdf()}><FileUp size={15} />Import a scanned PDF</button>
          </div>
        </div>
      </div>

      {phase === 'flip' && <div className="card"><FeederTurnAnimation sheets={counts.front} /></div>}

      {opening && <div className="banner"><Loader2 size={16} className="spin" /><div className="grow">Opening {opening}…</div></div>}

      {batches.length > 0 && (
        <section className="card">
          <div className="card-head"><h2>Batches</h2></div>
          <div className="feed">
            {batches.map((b) => (
              <div key={b.id} className="item">
                {b.state === 'working' ? <Loader2 size={16} className="spin" /> : b.state === 'done' ? <CheckCircle2 size={16} color="var(--ok)" /> : b.state === 'failed' ? <XCircle size={16} color="var(--crit)" /> : <Loader2 size={16} color="var(--muted)" />}
                <div className="grow">
                  <b>{library.tests.find((t) => t.id === b.testId)?.name}</b>: {b.label}
                  <div className="small muted">
                    {b.state === 'waiting' && 'Waiting for the batch before it'}
                    {b.state === 'working' && b.progress && `${b.progress.stage}: ${b.progress.message}`}
                    {b.state === 'done' && b.result && `${b.result.students} student${b.result.students === 1 ? '' : 's'} read${b.result.toCheck ? `, ${b.result.toCheck} to check` : ', all clear'}`}
                    {b.state === 'failed' && `Stopped: ${b.error} The scanned pages are kept.`}
                  </div>
                </div>
                {b.state === 'failed' && <button className="btn" onClick={() => run(b)}><RotateCcw size={14} />Try again</button>}
                {b.state === 'done' && <button className="btn ghost" onClick={() => go({ page: 'test', testId: b.testId })}>Marks</button>}
              </div>
            ))}
          </div>
        </section>
      )}
      {cls && <p className="muted small" style={{ margin: 0 }}>Scanning into {cls.name}, {test?.name}. Pages go to Claude under your Claude account; scans are kept in your library.</p>}
    </div>
  )
}
