import { useEffect, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Info, Printer, RefreshCw, ScanLine, Square, Upload } from 'lucide-react'
import { paperTotal, structureTotal } from '@shared/marks'
import { resumeClock } from '@shared/limits'
import type { Script } from '@shared/types'
import { cleanError, needsCheck, useApp } from '../state'
import { useScan, type RunBatch } from '../scan'
import { clock, Dot, IconBtn, plural, Spinner, Thumb } from '../components'
import { FeederTurnAnimation } from '../FeederGuide'
import { reason, scriptTone } from '../lib/issues'
import { onScripts, stageText } from '../lib/pipeline'
import { InsertNote, Waiting } from './Marking'
import type { TestOps } from '../testOps'

type Feeder = { state: 'checking' } | { state: 'ok' } | { state: 'empty' } | { state: 'down'; error: string }

/**
 * Scanning a pile: whole students only, up to 35 sheets. The fronts first;
 * she turns the pile as the animation shows and the backs follow. MarkDock
 * sorts the pages, turns them the right way up and files them under each
 * student, then reads the marks. Batches are listed grouped by student.
 */
export function ScanTab({ ops }: { ops: TestOps }): React.JSX.Element {
  const { settings, go, queue, sample } = useApp()
  const scan = useScan()
  const { test, list } = ops
  const [feeder, setFeeder] = useState<Feeder>({ state: 'checking' })
  const mine = scan.scanTestId === test.id
  const elsewhere = scan.scanTestId !== null && !mine
  const phase = mine ? scan.phase : 'idle'

  // Is there paper in the feeder? Checked every few seconds while this tab is open and nothing is scanning.
  useEffect(() => {
    if (sample) { setFeeder({ state: 'ok' }); return }
    if (scan.scanning) return
    let live = true
    const check = (): void => {
      void window.markdock.scannerStatus().then(
        (s) => { if (live) setFeeder(s.adfLoaded ? { state: 'ok' } : { state: 'empty' }) },
        (e) => { if (live) setFeeder({ state: 'down', error: cleanError(e) }) })
    }
    check()
    const t = setInterval(check, 3000)
    return () => { live = false; clearInterval(t) }
  }, [scan.scanning])

  const working = scan.batches.find((b) => b.testId === test.id && b.state === 'working')
  const step = phase === 'flip' || phase === 'back' ? 2 : working && phase === 'idle' ? 3 : 1
  const canScan = !scan.scanning && !elsewhere && feeder.state === 'ok'

  const scanner = feeder.state === 'checking' ? <><Spinner /><span className="muted">Looking for the scanner…</span></>
    : feeder.state === 'ok' ? <><Dot tone="g" /><span>Paper in the feeder</span></>
    : feeder.state === 'empty' ? <><Dot tone="r" /><span className="red">No paper in the feeder</span></>
    : <><Dot tone="r" /><span className="red">{settings?.scannerHost ? 'Can’t reach the scanner. Is it switched on and on the same Wi-Fi?' : 'No printer set yet. Find it in Settings, or import a scanned PDF.'}</span><button type="button" className="btn sm" onClick={() => go({ kind: 'settings' })}>Settings</button></>

  return (
    <div className="pane">
      {!test.questionPaper && !test.structure.questions.length && (
        <div style={{ marginBottom: 16 }}>
          <div className="note"><Info size={15} /><div><b>No question paper for this test.</b> MarkDock learns the questions from the scripts. Adding the paper makes it more accurate.</div>
            <button type="button" className="btn sm" onClick={() => go({ kind: 'test', id: test.id, tab: 'paper' })}>Add it</button></div>
        </div>
      )}
      {elsewhere && <div className="note a" style={{ marginBottom: 16 }}><Info size={15} /><div><b>The scanner is busy with another test.</b> Finish that pile first, then scan this one.</div></div>}

      <div className="scanner">
        <Printer size={15} /><span style={{ color: 'var(--ink)' }}>Scanner</span><span className="faint mono">{settings?.scannerHost || 'not set'}</span><span className="sep" />
        {scan.scanning && mine ? <><Spinner /><span>Scanning</span></> : scanner}
        <span className="grow" />
        <button type="button" className="btn" disabled={!!scan.opening || phase !== 'idle'} onClick={() => void scan.importPdf(test.id)}><Upload size={15} />Import a scanned PDF</button>
      </div>

      <div className="steps">
        <div className={`step ${step === 1 ? 'on' : 'done'}`}>
          <div className="sh"><i>{step > 1 ? <Check size={12} /> : 1}</i>Scan the fronts</div>
          {phase === 'front' ? <>
            <div className="row"><Spinner /><span>{scan.waiting ? 'Waiting for the scanner…' : `Scanning… ${plural(scan.counts.front, 'page')}`}</span></div>
            <div className="prog run" style={{ width: '100%' }}><i /></div>
            <button type="button" className="btn" onClick={scan.stop}><Square size={13} />Stop</button>
          </> : phase === 'idle' ? <>
            <p>Scripts face up, top edge first. Whole students only, up to 35 sheets.</p>
            <button type="button" className="btn pri" disabled={!canScan} onClick={() => void scan.runPass(test.id, 1)}><ScanLine size={15} />Scan fronts</button>
          </> : <p>{plural(scan.counts.front, 'page')} scanned.</p>}
        </div>
        <div className={`step ${step === 2 ? 'on' : step > 2 ? 'done' : ''}`}>
          <div className="sh"><i>{step > 2 ? <Check size={12} /> : 2}</i>Turn the pile, scan the backs</div>
          {phase === 'flip' ? <>
            <p>Turn the pile around as shown below, then scan the other sides.</p>
            <div className="row wrap">
              <button type="button" className="btn pri" disabled={scan.scanning || feeder.state !== 'ok'} onClick={() => void scan.runPass(test.id, 2)}><ScanLine size={15} />Scan backs</button>
              <button type="button" className="btn ghost" onClick={() => scan.finish(1)}>Only one side has writing</button>
            </div>
          </> : phase === 'back' ? <>
            <div className="row"><Spinner /><span>{scan.waiting ? 'Waiting for the scanner…' : `Scanning backs… ${scan.counts.back} of ${scan.counts.front}`}</span></div>
            <div className="prog" style={{ width: '100%' }}><i style={{ width: `${scan.counts.front ? (scan.counts.back / scan.counts.front) * 100 : 0}%` }} /></div>
            <button type="button" className="btn" onClick={scan.stop}><Square size={13} />Stop</button>
          </> : <p>Only if the scripts have writing on the back of the sheets. Blank backs are skipped.</p>}
        </div>
        <div className={`step ${step === 3 ? 'on' : ''}`}>
          <div className="sh"><i>3</i>MarkDock files them</div>
          <p>{working
            ? queue.pausedUntil ? 'Waiting for Claude. The pages are safe.' : 'Filing the pages under each student, then reading or giving the marks. You can scan the next pile now.'
            : 'Pages are sorted, turned the right way up and filed under each student’s name. Claude reads your marks. Scripts you haven’t marked, it marks and corrects from the mark scheme.'}</p>
        </div>
      </div>

      {phase === 'flip' && <div className="turn"><FeederTurnAnimation sheets={scan.counts.front} /></div>}

      <div className="notes"><Waiting ops={ops} /><InsertNote ops={ops} /></div>
      <h3 className="sec">Batches</h3>
      {scan.opening?.testId === test.id && (
        <div className="batch"><div className="bh"><Spinner /><b>Opening {scan.opening.name}…</b><span className="grow" /><span className="muted">Turning the PDF into pages</span></div></div>
      )}
      <Batches ops={ops} />
      {!list.length && !scan.batches.some((b) => b.testId === test.id) && !scan.opening && <p className="hint">Nothing scanned for this test yet.</p>}
    </div>
  )
}

/* ------------------------------------------------------------------ batches, grouped by student */

interface Pile { id: string; n: number; at: number; pages: number; run?: RunBatch; scripts: Script[] }

function Batches({ ops }: { ops: TestOps }): React.JSX.Element {
  const { batches } = useScan()
  const { test, list } = ops
  const [open, setOpen] = useState<Record<string, boolean>>({})

  // Scripts remember their batch, so the list survives a restart; this session's piles add progress and errors.
  const byId = new Map<string, Pile>()
  for (const sc of [...list].sort((a, b) => a.createdAt - b.createdAt)) {
    const p = byId.get(sc.batchId) ?? { id: sc.batchId, n: 0, at: sc.createdAt, pages: 0, scripts: [] }
    p.scripts.push(sc); p.pages += sc.pages.length
    byId.set(sc.batchId, p)
  }
  for (const b of batches.filter((x) => x.testId === test.id)) {
    const p = byId.get(b.id) ?? { id: b.id, n: 0, at: b.at, pages: 0, scripts: [] }
    p.run = b; p.pages = b.pages; p.at = Math.min(p.at, b.at)
    byId.set(b.id, p)
  }
  const piles = [...byId.values()].sort((a, b) => a.at - b.at)
  piles.forEach((p, i) => { p.n = i + 1 })
  piles.reverse()

  return <>{piles.map((p, i) => <PileView key={p.id} ops={ops} pile={p} open={open[p.id] ?? i === 0} onToggle={() => setOpen((o) => ({ ...o, [p.id]: !(o[p.id] ?? i === 0) }))} />)}</>
}

function PileView({ ops, pile, open, onToggle }: { ops: TestOps; pile: Pile; open: boolean; onToggle: () => void }): React.JSX.Element {
  const { queue } = useApp()
  const scan = useScan()
  const { run, scripts } = pile
  const state = run?.state ?? 'done'
  const p = run?.progress
  const check = scripts.filter(needsCheck).length
  const busy = state === 'working' || state === 'waiting'

  let sum: React.JSX.Element
  if (state === 'failed') sum = <button type="button" className="btn sm" onClick={() => scan.retry(pile.id)}><RefreshCw size={13} />Try again</button>
  else if (state === 'waiting') sum = <span className="muted">Waiting for the pile before it</span>
  else if (state === 'working' && queue.pausedUntil) sum = <span className="amb">{Number.isFinite(queue.pausedUntil) ? `Waiting for Claude · carries on at ${resumeClock(queue.pausedUntil)}` : 'Waiting for Claude: signed out'}</span>
  else if (state === 'working') sum = <span className="muted">{stageText(p)}</span>
  else sum = <span className="muted">{plural(scripts.length, 'student')} filed · {check ? `${check} to check` : 'all done'}</span>

  const tone = state === 'failed' ? 'r' : check ? 'a' : 'g'
  const waitingMore = state === 'working' && onScripts(p) ? Math.max(0, p.total - scripts.length) : 0

  return (
    <div className={`batch ${open ? 'open' : ''}`}>
      <div className="bh">
        {busy && !queue.pausedUntil ? <Spinner /> : <Dot tone={busy ? 'a' : tone} />}
        <b>Batch {pile.n}</b><span className="faint">{plural(pile.pages, 'page')} · {clock(pile.at)}</span>
        <span className="grow" />{sum}
        {scripts.length > 0 && <IconBtn sm left icon={open ? <ChevronDown size={14} /> : <ChevronRight size={14} />} tip={open ? 'Hide students' : 'Show students'} onClick={onToggle} />}
      </div>
      {state === 'working' && onScripts(p) && <div className="bp"><div className="prog"><i style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} /></div></div>}
      {state === 'failed' && <div style={{ padding: '12px 14px' }} className="red">Stopped: {run?.error} The scanned pages are kept, so there’s nothing to scan again.</div>}
      {open && scripts.map((sc) => <StudentRow key={sc.id} ops={ops} sc={sc} />)}
      {open && waitingMore > 0 && <div className="stu"><Dot tone="n" /><div className="sn2"><span className="faint">{plural(waitingMore, 'more student')}</span><small>{queue.pausedUntil ? 'waiting for Claude' : 'waiting'}</small></div><div /><div /></div>}
    </div>
  )
}

function StudentRow({ ops, sc }: { ops: TestOps; sc: Script }): React.JSX.Element {
  const { go } = useApp()
  const { test, cls } = ops
  const st = cls.students.find((s) => s.id === sc.studentId)
  const blanks = sc.pages.filter((p) => p.blank).length
  const reading = sc.status === 'reading' || sc.status === 'queued'
  const total = paperTotal(sc, test.structure)
  const max = structureTotal(test.structure)
  const toCheck = (): void => go({ kind: 'test', id: test.id, tab: 'check', scriptId: sc.id })
  return (
    <div className="stu">
      {sc.status === 'reading' ? <Spinner size={11} /> : <Dot tone={scriptTone(sc)} />}
      <div className="sn2">
        <b className={st || reading ? '' : 'amb'}>{st?.name ?? (reading ? sc.readName ?? 'Reading…' : 'Unknown student')}</b>
        {sc.readName && sc.readName !== st?.name && st && <small>written as “{sc.readName}”</small>}
        <small>{plural(sc.pages.length, 'page')}{blanks ? ` · ${plural(blanks, 'blank back')} skipped` : ''}</small>
      </div>
      <div className="thumbs">{sc.pages.map((p, i) => <Thumb key={i} sm testId={test.id} page={p} n={i + 1} onClick={() => go({ kind: 'test', id: test.id, tab: 'marks', scriptId: sc.id })} />)}</div>
      <div className="sr">
        {reading ? <span className="faint">{sc.status === 'queued' ? 'Waiting' : 'Claude is on it'}</span>
          : sc.status === 'check' ? <>{sc.byClaude && total !== null && <span style={{ marginRight: 12 }}><span className="num">{total}</span>{max !== null && <span className="faint"> / {max}</span>}</span>}<a className="lnk amb" onClick={toCheck}>{reason(sc, test)}<ChevronRight size={12} /></a></>
          : sc.status === 'error' ? <a className="lnk red" onClick={toCheck}>Couldn’t read<ChevronRight size={12} /></a>
          : <span><span className="num">{total ?? '–'}</span>{max !== null && <span className="faint"> / {max}</span>}</span>}
      </div>
    </div>
  )
}
