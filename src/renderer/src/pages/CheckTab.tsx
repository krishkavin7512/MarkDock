import { useEffect, useState, type ReactNode } from 'react'
import { AlertTriangle, Check, ChevronRight, FileCheck2, Info, Plus, RefreshCw, Trash2, XCircle } from 'lucide-react'
import { missingForMarking, unmarkedMessage } from '@shared/correcting'
import { nameSimilarity, tidyName } from '@shared/names'
import { questionMark } from '@shared/marks'
import type { ClassRoom, Issue, LineFix, Script } from '@shared/types'
import { whereIs, type Spot } from '@shared/where'
import { needsCheck, studentName, useApp } from '../state'
import { Dot, Empty, PageView, plural, Spinner, Thumb, ownPageUrl } from '../components'
import { Viewer } from '../Viewer'
import { approve } from '../lib/review'
import { markLabel, openIssues, reason, scriptTone } from '../lib/issues'
import { InsertNote, Marking, MarkInput, Waiting } from './Marking'
import type { TestOps } from '../testOps'

/** Check: the scripts that need her, oldest first, one at a time beside its pages. */
export function CheckTab({ ops }: { ops: TestOps }): React.JSX.Element {
  const { view, go } = useApp()
  const { test, cls, list } = ops
  const busy = (s: Script): boolean => !!ops.busy[s.id]
  const queue = list.filter((s) => needsCheck(s) || busy(s)).sort((a, b) => a.createdAt - b.createdAt)
  const wanted = view.kind === 'test' ? view.scriptId : undefined
  const [sel, setSel] = useState<string | undefined>(wanted)
  useEffect(() => { if (wanted) setSel(wanted) }, [wanted])
  const current = queue.find((s) => s.id === sel) ?? queue[0]

  if (!current) {
    return (
      <div className="pane">
        <Empty icon={<Check size={28} />} title="Nothing to check" action={list.length ? <button type="button" className="btn pri" onClick={() => go({ kind: 'test', id: test.id, tab: 'marks' })}>Open Marks</button> : undefined}>
          {list.length ? `All ${plural(list.length, 'script')} are done.` : 'Scripts that need you show up here after scanning.'}
        </Empty>
      </div>
    )
  }

  return (
    <div className="pane p0">
      <div className="ck">
        <div className="ck-l">
          <div className="ck-h">{plural(queue.length, 'script')} to check · oldest first</div>
          <div className="ck-n"><Waiting ops={ops} />{list.some((s) => s.byClaude) && <InsertNote ops={ops} />}</div>
          {queue.map((sc) => {
            const name = studentName(sc, cls)
            return (
              <button type="button" key={sc.id} className={`ck-i ${sc.id === current.id ? 'on' : ''}`} onClick={() => setSel(sc.id)}>
                {ops.busy[sc.id] ? <Spinner size={11} /> : <Dot tone={scriptTone(sc)} />}
                <span><b className={name ? '' : 'amb'}>{name ?? 'Unknown student'}</b><small>{ops.busy[sc.id] ? 'Claude is on it…' : reason(sc, test)}</small></span>
              </button>
            )
          })}
        </div>
        <div className="ck-r">
          {openIssues(current).some((i) => i.kind === 'filing')
            ? <Whose key={current.id} ops={ops} sc={current} />
            : <ScriptView key={current.id} ops={ops} sc={current} />}
          {ops.busy[current.id] && <div className="busy"><div className="row"><Spinner />{current.byClaude || !current.readAt ? 'Claude is on it, about a minute…' : 'Reading again…'}</div></div>}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ one script */

const same = (a: Spot, b: Spot): boolean => a.page === b.page && a.key === b.key && a.box?.x === b.box?.x && a.box?.y === b.box?.y

/** A problem. Clicking it shows the place on the pages; with several places, each has its own link. */
function Note({ tone, icon, spots, shown, onShow, label, children }: { tone?: 'a'; icon: ReactNode; spots: Spot[]; shown: Spot | null /* set only while this problem is the one shown */; onShow: (s: Spot) => void; label: (s: Spot) => string; children: ReactNode }): React.JSX.Element {
  return (
    <div className={`note ${tone ?? ''} ${spots.length ? 'go' : ''} ${shown && spots.length ? 'on' : ''}`} onClick={spots[0] ? () => onShow(spots[0]) : undefined}>
      {icon}
      <div>{children}
        {spots.length > 0 && <div className="spots">{spots.map((s, k) => <button type="button" key={k} className={shown && same(s, shown) ? 'on' : ''} onClick={(e) => { e.stopPropagation(); onShow(s) }}>{label(s)}</button>)}</div>}
      </div>
    </div>
  )
}

/** A script beside what's said about it: the problems to settle and, when Claude marked it, its marking. Also opened over Marks. */
export function ScriptView({ ops, sc, over }: { ops: TestOps; sc: Script; over?: boolean }): React.JSX.Element {
  const { go } = useApp()
  const { test, cls } = ops
  const issues = openIssues(sc)
  const first = issues[0]
  // What the page beside the problems is pointing at. `nudge` grows on every click, so clicking again points again.
  const [shown, setShown] = useState<Spot>(() => (first && whereIs(sc, first, test.structure)[0]) || { page: sc.fixes?.[0]?.page ?? 0 })
  const [active, setActive] = useState<string | null>(first?.message ?? null)
  const [nudge, setNudge] = useState(0)
  const [fix, setFix] = useState<number | null>(null)
  const show = (s: Spot, from: Issue | null): void => { setShown(s); setActive(from?.message ?? null); setNudge((n) => n + 1); setFix(null) }
  const showFix = (f: LineFix): void => { show({ page: f.page, box: f.box }, null); setFix(f.n) }
  const page = sc.pages[shown.page] ? shown.page : 0
  const [viewing, setViewing] = useState(false)
  const name = studentName(sc, cls)

  const accept = (): Promise<void> => ops.patchScriptRaw(sc.id, approve)
  const error = sc.status === 'error'
  const unmarked = issues.some((i) => i.kind === 'unmarked')
  const cutOff = issues.some((i) => i.kind === 'limit')
  const canMark = !missingForMarking(test).length

  return (
    <>
      <div className="ck-page">
        <div className="thumbs">{sc.pages.map((p, i) => <Thumb key={i} testId={test.id} page={p} n={i + 1} on={i === page} onClick={() => show({ page: i }, null)} />)}</div>
        {sc.pages[page] && <PageView testId={test.id} page={sc.pages[page]} box={shown.box} nudge={nudge} onOpen={() => setViewing(true)} fixes={sc.fixes?.filter((f) => f.page === page)} fix={fix} onFix={showFix} />}
      </div>
      <div className={`ck-side ${sc.byClaude ? 'wide' : ''}`}>
        <h3 className={name ? '' : 'amb'}>{name ?? (sc.readName ? `${sc.readName}?` : 'Unknown student')}</h3>
        {issues.map((i, k) => <IssueFix key={k} ops={ops} sc={sc} issue={i} shown={active === i.message ? shown : null} onShow={(s) => show(s, i)} last={sc.status === 'error' || !issues.slice(k + 1).some((j) => !['name', 'sum', 'unreadable', 'unmarked'].includes(j.kind))} />)}
        {!issues.length && error && <div className="note r"><XCircle size={15} /><div><b>Claude couldn’t read this script.</b></div></div>}
        <div className="ck-acts">
          {error && !unmarked ? <button type="button" className="btn pri" onClick={() => void ops.reread(sc)}><RefreshCw size={15} />Read again</button>
            : cutOff ? <button type="button" className="btn pri" onClick={() => void ops.reread(sc)}><RefreshCw size={15} />Carry on</button>
            : unmarked ? <>
              {canMark ? <button type="button" className="btn pri" onClick={() => void ops.reread(sc)}><FileCheck2 size={15} />Mark it</button>
                : <button type="button" className="btn pri" onClick={() => go({ kind: 'test', id: test.id, tab: 'paper' })}>Open Paper</button>}
              <button type="button" className="btn" onClick={() => go({ kind: 'test', id: test.id, tab: 'marks', scriptId: sc.id, key: test.structure.questions[0]?.parts[0]?.id ?? test.structure.questions[0]?.id })}>Type the marks</button>
              <button type="button" className="btn ghost" onClick={() => void ops.deleteScript(sc)}><Trash2 size={15} />Remove from this test</button>
            </> : <>
              {sc.status !== 'ok' && <button type="button" className="btn pri" onClick={() => void accept()}><Check size={15} />Looks right</button>}
              {sc.byClaude && <button type="button" className="btn" onClick={() => void ops.openCorrected(sc)}><FileCheck2 size={15} />Corrected PDF</button>}
              <button type="button" className="btn" onClick={() => void ops.reread(sc)}><RefreshCw size={15} />{sc.byClaude ? 'Mark again' : 'Read again'}</button>
            </>}
        </div>
        {sc.byClaude && <Marking ops={ops} sc={sc} fix={fix} onFix={showFix} />}
        {!over && <a className="lnk" onClick={() => go({ kind: 'test', id: test.id, tab: 'marks', scriptId: sc.id, key: first?.question })}>Open in Marks<ChevronRight size={12} /></a>}
      </div>
      {viewing && <Viewer items={sc.pages.map((p, i) => ({ key: `${sc.id}-${i}`, label: `Page ${i + 1}`, load: () => ownPageUrl(test.id, p.file) }))} start={page} onClose={() => setViewing(false)} />}
    </>
  )
}

/** One problem, with what fixes it right there. */
function IssueFix({ ops, sc, issue, shown, onShow, last }: { ops: TestOps; sc: Script; issue: Issue; shown: Spot | null; onShow: (s: Spot) => void; last: boolean }): React.JSX.Element {
  const { test, cls } = ops
  const spots = whereIs(sc, issue, test.structure)
  const warn = { tone: 'a' as const, icon: <AlertTriangle size={15} />, spots, shown, onShow, label: (s: Spot) => `${s.key ? `${test.structure.questions.some((q) => q.id === s.key) ? `Q${s.key}` : markLabel(s.key, test)}, page` : 'Page'} ${s.page + 1}` }
  // Going into a mark's box points to that mark.
  const see = (k: string) => (): void => { const c = sc.marks[k]; if (c?.page !== undefined && sc.pages[c.page]) onShow({ page: c.page, box: c.box, key: k }) }
  switch (issue.kind) {
    case 'name': {
      return (
        <>
          <Note {...warn}><b>{sc.readName ? 'Name not found in the class list.' : 'No name could be read.'}</b>{sc.readName ? ` Written as “${sc.readName}”.` : ' Look at the first page.'}</Note>
          <div className="field"><span>Who is this?</span>
            <StudentPick cls={cls} value={sc.studentId ?? ''} written={sc.readName} label="Student" onPick={(id) => ops.setStudent(sc, id || null)} onAdd={ops.addStudent} />
            {sc.readName && cls.students.length > 0 && <p className="hint">“{sc.readName}” is remembered for next time.</p>}
          </div>
        </>
      )
    }
    case 'sum': {
      const q = test.structure.questions.find((x) => x.id === issue.question)
      if (!q) {
        // The paper total disagrees with the questions.
        const sum = test.structure.questions.reduce((a, x) => a + (questionMark(sc, x) ?? 0), 0)
        return (
          <>
            <Note {...warn}><b>The total doesn’t add up.</b> {issue.message}</Note>
            <div className="fixg"><span className="muted">Written total</span><MarkInput ops={ops} sc={sc} k="total" onFocus={see('total')} /><span className="faint">questions add up to {sum}</span></div>
          </>
        )
      }
      const parts = q.parts.map((p) => sc.marks[p.id]?.value ?? null)
      const sum = parts.every((v) => v !== null) ? parts.reduce<number>((a, b) => a + (b ?? 0), 0) : null
      const written = sc.marks[q.id]?.value ?? null
      return (
        <>
          <Note {...warn}><b>{q.label} doesn’t add up.</b> {issue.message.replace(/^[^:]+: /, '').replace(/^./, (c) => c.toUpperCase())}</Note>
          <div className="fixg">
            {q.parts.map((p) => (
              <Row key={p.id} label={markLabel(p.id, test)} input={<MarkInput ops={ops} sc={sc} k={p.id} onFocus={see(p.id)} />} max={p.max} />
            ))}
            <Row label="Written total" input={<MarkInput ops={ops} sc={sc} k={q.id} onFocus={see(q.id)} />} max={q.max} />
          </div>
          {sum !== null && <p className="hint">Parts add up to <span className={written !== null && sum !== written ? 'amb' : ''}>{sum}</span>.</p>}
        </>
      )
    }
    case 'unreadable': {
      const k = issue.question ?? ''
      const c = sc.marks[k]
      if (c?.source === 'claude') return <Note {...warn}><b>Claude isn’t sure of {markLabel(k, test)}.</b> It gave {c.value}. Its reason is with the mark below.</Note>
      const max = k === 'total' ? null : test.structure.questions.find((x) => x.id === k)?.max ?? test.structure.questions.flatMap((x) => x.parts).find((p) => p.id === k)?.max ?? null
      return (
        <>
          <Note {...warn}><b>{markLabel(k, test)} is hard to read.</b> {c?.value !== null && c?.value !== undefined ? `Read as ${c.value}` : 'Nothing could be read'}{c?.note ? `: ${c.note}` : '.'}</Note>
          <label className="field"><span>{markLabel(k, test)}{max !== null ? `, out of ${max}` : ''}</span><MarkInput ops={ops} sc={sc} k={k} wide onFocus={see(k)} /></label>
        </>
      )
    }
    case 'unmarked':
      if (sc.status === 'error') return <><div className="note r"><XCircle size={15} /><div><b>Claude couldn’t mark this script.</b> {issue.message.replace(/^./, (c) => c.toUpperCase())}</div></div><p className="hint">The pages are kept. Trying again usually works.</p></>
      return <div className="note a"><AlertTriangle size={15} /><div><b>Not marked yet.</b> There is no marking on this script. {unmarkedMessage(test)}</div></div>
    case 'limit':
      return <div className="note a"><AlertTriangle size={15} /><div><b>Claude hasn’t done this one yet.</b> {issue.message}</div></div>
    case 'review':
      return <div className="note"><Info size={15} /><div><b>Marked by Claude.</b> Look through the marks and corrections below, change what you don’t agree with, then press Looks right.</div></div>
    default:
      if (sc.status === 'error') return <><div className="note r"><XCircle size={15} /><div><b>Claude couldn’t read this script.</b> {issue.message.replace(/^Claude couldn.t read this script: /, '').replace(/ Press Read again.*$/, '')}</div></div><p className="hint">The pages are kept. Reading again usually works.</p></>
      return <><Note {...warn} tone={undefined} icon={<Info size={15} />}><b>Claude’s note:</b> “{issue.message}”</Note>{last && <p className="hint">If the script is right, press Looks right. If a page is missing, scan it and add it on the Scan tab.</p>}</>
  }
}

const Row = ({ label, input, max }: { label: string; input: React.JSX.Element; max: number | null }): React.JSX.Element => (
  <><span className="muted">{label}</span>{input}<span className="faint">{max !== null ? `/ ${max}` : ''}</span></>
)

/** The class list, best match first, with a way to add someone who isn't on it. */
function StudentPick({ cls, value, written, label, onPick, onAdd }: {
  cls: ClassRoom; value: string; written: string | null; label: string
  onPick: (id: string) => void | Promise<void>; onAdd: (name: string) => Promise<string>
}): React.JSX.Element {
  const [adding, setAdding] = useState(!cls.students.length)
  const [name, setName] = useState(written ? tidyName(written) : '')
  const [saving, setSaving] = useState(false)
  const ranked = cls.students.map((s) => ({ s, score: written ? Math.max(nameSimilarity(written, s.name), ...s.aliases.map((a) => nameSimilarity(written, a))) : 0 })).sort((a, b) => b.score - a.score)

  const add = async (): Promise<void> => {
    if (!name.trim() || saving) return
    setSaving(true)
    try { await onPick(await onAdd(name)); setAdding(false) } finally { setSaving(false) }
  }

  if (adding) {
    return (
      <>
        <input className="inp" aria-label={`${label}: new name`} placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void add() }} />
        <div className="row">
          <button type="button" className="btn" disabled={!name.trim() || saving} onClick={() => void add()}><Plus size={15} />Add to {cls.name}</button>
          {cls.students.length > 0 && <button type="button" className="btn ghost" onClick={() => setAdding(false)}>Cancel</button>}
        </div>
      </>
    )
  }
  return (
    <select className="inp" aria-label={label} value={value} onChange={(e) => { if (e.target.value === 'new') setAdding(true); else void onPick(e.target.value) }}>
      <option value="">Choose a student…</option>
      {ranked.map(({ s, score }, k) => <option key={s.id} value={s.id}>{s.name}{k === 0 && score >= 0.5 ? ' · best match' : ''}</option>)}
      <option value="new">Add a new student…</option>
    </select>
  )
}

/* ------------------------------------------------------------------ whose pages are these? */

function Whose({ ops, sc }: { ops: TestOps; sc: Script }): React.JSX.Element {
  const { test, cls } = ops
  const issue = openIssues(sc).find((i) => i.kind === 'filing')!
  const best = sc.readName ? [...cls.students].sort((a, b) => nameSimilarity(sc.readName!, b.name) - nameSimilarity(sc.readName!, a.name))[0] : undefined
  const [mode, setMode] = useState<'one' | 'two'>(issue.page !== undefined ? 'two' : 'one')
  const [one, setOne] = useState(best && sc.readName && nameSimilarity(sc.readName, best.name) >= 0.5 ? best.id : '')
  const [cut, setCut] = useState(issue.page ?? Math.max(1, Math.floor(sc.pages.length / 2)))
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [filing, setFiling] = useState(false)
  const range = (from: number, to: number): string => (from === to ? `Page ${from}` : `Pages ${from}–${to}`)
  const ready = mode === 'one' ? !!one : !!a && !!b && cut > 0 && cut < sc.pages.length

  const file = async (): Promise<void> => {
    setFiling(true)
    try {
      await ops.refile(sc, mode === 'one' ? [{ studentId: one, fromPage: 0 }] : [{ studentId: a, fromPage: 0 }, { studentId: b, fromPage: cut }])
    } finally { setFiling(false) }
  }
  const pick = (value: string, set: (v: string) => void, label: string, written: string | null): React.JSX.Element => (
    <StudentPick cls={cls} value={value} written={written} label={label} onPick={set} onAdd={ops.addStudent} />
  )

  return (
    <div className="whose">
      <div className="note a"><AlertTriangle size={15} /><div><b>Whose pages are these?</b> {issue.message}</div></div>
      <div className="thumbs">
        {sc.pages.map((p, i) => (
          <div key={i} style={{ display: 'contents' }}>
            {mode === 'two' && i === cut && <div className="cutline"><span>Second student starts here</span></div>}
            <Thumb testId={test.id} page={p} n={i + 1} onClick={() => { if (mode === 'two' && i > 0) setCut(i) }} />
          </div>
        ))}
      </div>
      <div className={`opt ${mode === 'one' ? 'on' : ''}`}>
        <label><input type="radio" name="whose" checked={mode === 'one'} onChange={() => setMode('one')} />One student</label>
        {mode === 'one' && <div style={{ width: 280 }}>{pick(one, setOne, 'Student', sc.readName)}</div>}
      </div>
      <div className={`opt ${mode === 'two' ? 'on' : ''}`}>
        <label><input type="radio" name="whose" checked={mode === 'two'} onChange={() => setMode('two')} />Two students</label>
        {mode === 'two' && <>
          <p className="hint">Click the page where the second student starts.</p>
          <div className="two">
            <div className="field"><span>{range(1, cut)}</span>{pick(a, setA, 'First student', sc.readName)}</div>
            <div className="field"><span>{range(cut + 1, sc.pages.length)}</span>{pick(b, setB, 'Second student', null)}</div>
          </div>
        </>}
      </div>
      <div className="row">
        <button type="button" className="btn pri lg" disabled={!ready || filing} onClick={() => void file()}>{filing ? <Spinner /> : null}File these pages</button>
        <span className="hint">After filing, Claude reads or marks each student’s script.</span>
      </div>
    </div>
  )
}
