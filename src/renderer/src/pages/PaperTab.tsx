import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, ExternalLink, FileText, Info, Pencil, RefreshCw, Upload } from 'lucide-react'
import type { TestStructure } from '@shared/types'
import { cleanError, useApp } from '../state'
import { Boundaries, plural, Spinner } from '../components'
import { QuestionsTable } from '../QuestionsTable'
import { PAPER_NAME, readPapers, storePaper, toStructure, type PaperKind } from '../lib/papers'
import { InsertNote, Waiting } from './Marking'
import type { TestOps } from '../testOps'

/** The papers, the questions and marks, and this test's grade boundaries. */
export function PaperTab({ ops }: { ops: TestOps }): React.JSX.Element {
  const { settings, toast, paperReading, setPaperReading } = useApp()
  const { test } = ops
  const s = test.structure
  const [busy, setBusy] = useState<PaperKind | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<TestStructure>(s)
  const [readError, setReadError] = useState<string | null>(null)
  useEffect(() => { if (!editing) setDraft(s) }, [s, editing])
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(s), [draft, s])
  const reading = !!paperReading[test.id]
  const unconfirmed = s.questions.length > 0 && !s.confirmed
  const edit = editing || unconfirmed

  const add = async (kind: PaperKind): Promise<void> => {
    const files = await window.markdock.pickFiles('papers')
    if (!files.length) return
    setBusy(kind)
    try {
      const stored = await storePaper(test.id, kind, files, test[kind])
      await ops.patchTest({ [kind]: { file: stored.file, pages: stored.pages, addedAt: stored.addedAt } })
      toast(`${PAPER_NAME[kind]} added`, 'ok', { sub: plural(stored.pages, 'page') })
    } catch (e) { toast(cleanError(e), 'crit') } finally { setBusy(null) }
  }

  const read = async (): Promise<void> => {
    setReadError(null)
    setPaperReading(test.id, true)
    try {
      const r = await readPapers(test.id, test.questionPaper?.pages ?? 0, test.markScheme?.pages ?? 0)
      if (!r.ok) throw new Error(r.message)
      const next = toStructure(r.data)
      await ops.patchTest({ structure: next, needsInsert: r.data.needsInsert, ...(r.data.paperCode && !test.paperCode ? { paperCode: r.data.paperCode } : {}) })
      setEditing(false)
      toast(`Found ${plural(next.questions.length, 'question')}. Check them, then confirm.`, 'ok')
    } catch (e) { setReadError(cleanError(e)) } finally { setPaperReading(test.id, false) }
  }

  const confirm = async (): Promise<void> => {
    await ops.saveStructure({ ...draft, confirmed: true, source: draft.source === 'none' ? 'manual' : draft.source })
    setEditing(false)
    toast('Questions and marks confirmed', 'ok')
  }

  const learned = s.questions.length > 0 && (s.source === 'answer-scripts' || !test.questionPaper)

  return (
    <div className="pane">
      <div style={{ maxWidth: 880, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {reading && <div className="note"><Spinner /><div><b>Claude is reading the question paper…</b> Usually about a minute. The questions appear here when it’s done.</div></div>}
        {readError && <div className="note r"><AlertTriangle size={15} /><div><b>Claude couldn’t read the question paper.</b> {readError}</div><button type="button" className="btn sm" onClick={() => void read()}>Try again</button></div>}
        {!reading && unconfirmed && <div className="note a"><AlertTriangle size={15} /><div><b>Check the questions and marks Claude read, then confirm.</b> Until then the marks sheet uses them as they are.</div></div>}
        {!reading && learned && !unconfirmed && <div className="note"><Info size={15} /><div><b>No question paper.</b> These questions were learned from the scripts so far. Add the paper to check them.</div></div>}

        <Waiting ops={ops} onPaper />
        <InsertNote ops={ops} />
        <h3 className="sec" style={{ marginTop: 4 }}>Papers</h3>
        <div className="files">
          {(['questionPaper', 'markScheme', 'insert'] as const).map((k) => (
            <div key={k} className="frow">
              <FileText size={15} />
              <div className="grow"><b>{PAPER_NAME[k]}</b><small>{test[k] ? `${PAPER_NAME[k]}.pdf · ${plural(test[k]!.pages, 'page')}` : k === 'insert' ? 'Not added. Only for papers with separate reading texts' : 'Not added'}</small></div>
              {test[k] && <button type="button" className="btn ghost" onClick={() => void window.markdock.openFile(test.id, test[k]!.file)}><ExternalLink size={15} />Open</button>}
              <button type="button" className="btn" disabled={!!busy || reading} onClick={() => void add(k)}>{busy === k ? <Spinner /> : test[k] ? null : <Upload size={15} />}{test[k] ? 'Replace' : 'Add'}</button>
            </div>
          ))}
        </div>

        <div className="row" style={{ marginTop: 12 }}>
          <h3 className="sec" style={{ margin: 0 }}>Questions and marks</h3>
          <span className="grow" />
          {test.questionPaper && !reading && <button type="button" className="btn ghost" onClick={() => void read()}><RefreshCw size={15} />{s.questions.length ? 'Read again from the paper' : 'Read from the paper'}</button>}
          {!edit && s.questions.length > 0 && <button type="button" className="btn" onClick={() => setEditing(true)}><Pencil size={15} />Edit</button>}
        </div>
        {!s.questions.length && !edit ? (
          <div className="note"><Info size={15} /><div>{test.questionPaper ? 'Press Read from the paper, or type the questions yourself.' : 'No questions yet. MarkDock learns them from the first scripts, or add the question paper above.'}</div>
            <button type="button" className="btn sm" onClick={() => setEditing(true)}>Type them</button></div>
        ) : (
          <QuestionsTable key={edit ? 'edit' : 'view'} value={edit ? draft : s} onChange={edit ? setDraft : undefined} />
        )}
        {edit && (
          <div className="row">
            <button type="button" className="btn pri" disabled={!draft.questions.length} onClick={() => void confirm()}><Check size={15} />{unconfirmed ? 'Confirm questions and marks' : 'Save'}</button>
            {(dirty || editing) && <button type="button" className="btn ghost" onClick={() => { setDraft(s); setEditing(false) }}>{unconfirmed ? 'Undo changes' : 'Cancel'}</button>}
          </div>
        )}

        <h3 className="sec">Grade boundaries for this test {!test.gradeBoundaries?.length && <span className="faint" style={{ fontWeight: 400 }}>· from Settings</span>}</h3>
        <Boundaries value={ops.boundaries} onChange={(b) => void ops.patchTest({ gradeBoundaries: b })} />
        {test.gradeBoundaries?.length && settings ? <div><button type="button" className="lnk" onClick={() => void ops.patchTest({ gradeBoundaries: undefined })}>Use the defaults from Settings</button></div> : null}
      </div>
    </div>
  )
}
