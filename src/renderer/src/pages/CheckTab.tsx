import { useEffect, useState } from 'react'
import { AlertTriangle, Check, ChevronRight, Info, Plus, RefreshCw, Trash2, XCircle } from 'lucide-react'
import { nameSimilarity, tidyName } from '@shared/names'
import { questionMark } from '@shared/marks'
import type { ClassRoom, Issue, Script } from '@shared/types'
import { needsCheck, studentName, useApp } from '../state'
import { Dot, Empty, PageView, plural, Spinner, Thumb, ownPageUrl } from '../components'
import { Viewer } from '../Viewer'
import { approve } from '../lib/review'
import { markLabel, openIssues, reason, scriptTone } from '../lib/issues'
import type { TestOps } from '../testOps'

/** Check: the scripts that need her, oldest first, one at a time beside its pages. */
export function CheckTab({ ops }: { ops: TestOps }): React.JSX.Element {
  const { view, go } = useApp()
  const { test, cls, list } = ops
  const queue = list.filter((s) => needsCheck(s) || ops.busy[s.id]).sort((a, b) => a.createdAt - b.createdAt)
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
          {queue.map((sc) => {
            const name = studentName(sc, cls)
            return (
              <button type="button" key={sc.id} className={`ck-i ${sc.id === current.id ? 'on' : ''}`} onClick={() => setSel(sc.id)}>
                {ops.busy[sc.id] ? <Spinner size={11} /> : <Dot tone={scriptTone(sc)} />}
                <span><b className={name ? '' : 'amb'}>{name ?? 'Unknown student'}</b><small>{ops.busy[sc.id] ? 'Reading again…' : reason(sc, test)}</small></span>
              </button>
            )
          })}
        </div>
        <div className="ck-r">
          {openIssues(current).some((i) => i.kind === 'filing')
            ? <Whose key={current.id} ops={ops} sc={current} />
            : <Fix key={current.id} ops={ops} sc={current} />}
          {ops.busy[current.id] && <div className="busy"><div className="row"><Spinner />Reading again…</div></div>}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ one script */

/** The page to show first for an issue: where the mark was read. */
function pageFor(sc: Script, i: Issue | undefined): number {
  const keys = i?.question ? [i.question, ...Object.keys(sc.marks).filter((k) => k.startsWith(i.question!))] : []
  for (const k of keys) { const p = sc.marks[k]?.page; if (p !== undefined && sc.pages[p]) return p }
  return 0
}

function Fix({ ops, sc }: { ops: TestOps; sc: Script }): React.JSX.Element {
  const { go } = useApp()
  const { test, cls } = ops
  const issues = openIssues(sc)
  const first = issues[0]
  const [page, setPage] = useState(pageFor(sc, first))
  const [viewing, setViewing] = useState(false)
  const name = studentName(sc, cls)
  const boxKey = first?.question && sc.marks[first.question]?.page === page ? first.question : Object.keys(sc.marks).find((k) => first?.question && k.startsWith(first.question) && sc.marks[k]?.page === page && sc.marks[k]?.box)
  const box = boxKey ? sc.marks[boxKey]?.box : undefined

  const accept = (): Promise<void> => ops.patchScriptRaw(sc.id, approve)
  const error = sc.status === 'error'
  const unmarked = issues.some((i) => i.kind === 'unmarked')

  return (
    <>
      <div className="ck-page">
        <div className="thumbs">{sc.pages.map((p, i) => <Thumb key={i} testId={test.id} page={p} n={i + 1} on={i === page} onClick={() => setPage(i)} />)}</div>
        {sc.pages[page] && <PageView testId={test.id} page={sc.pages[page]} box={box} onOpen={() => setViewing(true)} />}
      </div>
      <div className="ck-side">
        <h3 className={name ? '' : 'amb'}>{name ?? (sc.readName ? `${sc.readName}?` : 'Unknown student')}</h3>
        {issues.map((i, k) => <IssueFix key={k} ops={ops} sc={sc} issue={i} last={sc.status === 'error' || !issues.slice(k + 1).some((j) => !['name', 'sum', 'unreadable', 'unmarked'].includes(j.kind))} />)}
        {!issues.length && error && <div className="note r"><XCircle size={15} /><div><b>Claude couldn’t read this script.</b></div></div>}
        <div className="ck-acts">
          {error ? <button type="button" className="btn pri" onClick={() => void ops.reread(sc)}><RefreshCw size={15} />Read again</button>
            : unmarked ? <>
              <button type="button" className="btn pri" onClick={() => go({ kind: 'test', id: test.id, tab: 'marks', scriptId: sc.id, key: test.structure.questions[0]?.parts[0]?.id ?? test.structure.questions[0]?.id })}>Type the marks</button>
              <button type="button" className="btn ghost" onClick={() => void ops.deleteScript(sc)}><Trash2 size={15} />Remove from this test</button>
            </> : <>
              <button type="button" className="btn pri" onClick={() => void accept()}><Check size={15} />Looks right</button>
              <button type="button" className="btn" onClick={() => void ops.reread(sc)}><RefreshCw size={15} />Read again</button>
            </>}
        </div>
        <a className="lnk" onClick={() => go({ kind: 'test', id: test.id, tab: 'marks', scriptId: sc.id, key: first?.question })}>Open in Marks<ChevronRight size={12} /></a>
      </div>
      {viewing && <Viewer items={sc.pages.map((p, i) => ({ key: `${sc.id}-${i}`, label: `Page ${i + 1}`, load: () => ownPageUrl(test.id, p.file) }))} start={page} onClose={() => setViewing(false)} />}
    </>
  )
}

/** One problem, with what fixes it right there. */
function IssueFix({ ops, sc, issue, last }: { ops: TestOps; sc: Script; issue: Issue; last: boolean }): React.JSX.Element {
  const { test, cls } = ops
  switch (issue.kind) {
    case 'name': {
      return (
        <>
          <div className="note a"><AlertTriangle size={15} /><div><b>{sc.readName ? 'Name not found in the class list.' : 'No name could be read.'}</b>{sc.readName ? ` Written as “${sc.readName}”.` : ' Look at the first page.'}</div></div>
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
            <div className="note a"><AlertTriangle size={15} /><div><b>The total doesn’t add up.</b> {issue.message}</div></div>
            <div className="fixg"><span className="muted">Written total</span><MarkInput ops={ops} sc={sc} k="total" /><span className="faint">questions add up to {sum}</span></div>
          </>
        )
      }
      const parts = q.parts.map((p) => sc.marks[p.id]?.value ?? null)
      const sum = parts.every((v) => v !== null) ? parts.reduce<number>((a, b) => a + (b ?? 0), 0) : null
      const written = sc.marks[q.id]?.value ?? null
      return (
        <>
          <div className="note a"><AlertTriangle size={15} /><div><b>{q.label} doesn’t add up.</b> {issue.message.replace(/^[^:]+: /, '').replace(/^./, (c) => c.toUpperCase())}</div></div>
          <div className="fixg">
            {q.parts.map((p) => (
              <Row key={p.id} label={markLabel(p.id, test)} input={<MarkInput ops={ops} sc={sc} k={p.id} />} max={p.max} />
            ))}
            <Row label="Written total" input={<MarkInput ops={ops} sc={sc} k={q.id} />} max={q.max} />
          </div>
          {sum !== null && <p className="hint">Parts add up to <span className={written !== null && sum !== written ? 'amb' : ''}>{sum}</span>.</p>}
        </>
      )
    }
    case 'unreadable': {
      const k = issue.question ?? ''
      const c = sc.marks[k]
      const max = k === 'total' ? null : test.structure.questions.find((x) => x.id === k)?.max ?? test.structure.questions.flatMap((x) => x.parts).find((p) => p.id === k)?.max ?? null
      return (
        <>
          <div className="note a"><AlertTriangle size={15} /><div><b>{markLabel(k, test)} is hard to read.</b> {c?.value !== null && c?.value !== undefined ? `Read as ${c.value}` : 'Nothing could be read'}{c?.note ? `: ${c.note}` : '.'}</div></div>
          <label className="field"><span>{markLabel(k, test)}{max !== null ? `, out of ${max}` : ''}</span><MarkInput ops={ops} sc={sc} k={k} wide /></label>
        </>
      )
    }
    case 'unmarked':
      return <><div className="note a"><AlertTriangle size={15} /><div><b>No marking found.</b> There is no red ink on this script. It may not be marked yet.</div></div><p className="hint">Mark it and scan it again, or type the marks now.</p></>
    default:
      if (sc.status === 'error') return <><div className="note r"><XCircle size={15} /><div><b>Claude couldn’t read this script.</b> {issue.message.replace(/^Claude couldn.t read this script: /, '').replace(/ Press Read again.*$/, '')}</div></div><p className="hint">The pages are kept. Reading again usually works.</p></>
      return <><div className="note"><Info size={15} /><div><b>Claude’s note:</b> “{issue.message}”</div></div>{last && <p className="hint">If the script is right, press Looks right. If a page is missing, scan it and add it on the Scan tab.</p>}</>
  }
}

const Row = ({ label, input, max }: { label: string; input: React.JSX.Element; max: number | null }): React.JSX.Element => (
  <><span className="muted">{label}</span>{input}<span className="faint">{max !== null ? `/ ${max}` : ''}</span></>
)

/** A mark she can correct in place; saved when she leaves the box or presses Enter. */
function MarkInput({ ops, sc, k, wide }: { ops: TestOps; sc: Script; k: string; wide?: boolean }): React.JSX.Element {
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
  const unsure = c?.source === 'read' && c.confidence !== 'high'
  return <input className={`inp mono ${unsure ? 'bad' : ''}`} style={wide ? { width: 90, textAlign: 'right' } : undefined} aria-label={k} value={v} onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save() }} />
}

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
        <span className="hint">Each student’s marks are read after filing.</span>
      </div>
    </div>
  )
}
