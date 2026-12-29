import { useState } from 'react'
import { blankText, gradeFor, paperTotal, percentage, questionMark, ranks, stats, structureTotal } from '@shared/marks'
import type { ClassRoom, GradeBoundary, MarkCell, Question, Script, Test } from '@shared/types'
import { Dot, Spinner } from './components'
import { scriptTone } from './lib/issues'

export type CellRef = { scriptId: string; key: string; kind: 'mark' | 'remark' | 'overall' }

interface Props {
  test: Test
  cls: ClassRoom
  scripts: Script[]
  boundaries: GradeBoundary[]
  remarks: boolean
  selected: CellRef | null
  onSelect: (c: CellRef) => void
  onStudent: (scriptId: string) => void
  onEditMark: (scriptId: string, key: string, value: number | null) => void
  onEditText: (c: CellRef) => void
  onEditing: (what: string | null) => void
}

/** "a" for part 1a of question 1. */
const partLabel = (q: Question, label: string): string => (label.toLowerCase().startsWith(q.id.toLowerCase()) && label.length > q.id.length ? label.slice(q.id.length) : label)

/**
 * The live marks sheet: a row per student; per question its parts and the
 * question mark (and her remarks, when shown); then total, %, grade and rank.
 * Grey marks were read by Claude, white ones she typed, amber ones were hard
 * to read.
 */
export function MarksSheet({ test, cls, scripts, boundaries, remarks, selected, onSelect, onStudent, onEditMark, onEditText, onEditing }: Props): React.JSX.Element {
  const [editing, setEditingState] = useState<{ scriptId: string; key: string; value: string } | null>(null)
  const setEditing = (e: typeof editing): void => {
    setEditingState(e)
    if (!e) onEditing(null)
    else onEditing(`${cls.students.find((s) => s.id === scripts.find((x) => x.id === e.scriptId)?.studentId)?.name ?? 'Unknown student'} · ${e.key === 'total' ? 'Total' : e.key}`)
  }
  const s = test.structure
  const max = structureTotal(s)
  const order = (sc: Script): number => { const i = cls.students.findIndex((st) => st.id === sc.studentId); return i < 0 ? 1e6 + sc.createdAt / 1e13 : i }
  const rows = [...scripts].sort((a, b) => order(a) - order(b))
  const pending = (sc: Script): boolean => sc.status === 'reading' || sc.status === 'queued'
  const empty = (sc: Script): boolean => !Object.keys(sc.marks).length
  const totals = rows.map((sc) => (pending(sc) ? null : paperTotal(sc, s)))
  const rk = ranks(totals)

  const commit = (): void => {
    if (!editing) return
    const t = editing.value.trim()
    const v = t === '' ? null : Number(t.replace(',', '.'))
    if (t === '' || Number.isFinite(v)) onEditMark(editing.scriptId, editing.key, v)
    setEditing(null)
  }

  const markCell = (sc: Script, key: string, shown: number | null, cell: MarkCell | undefined, extra = '', blank = ''): React.JSX.Element => {
    if (pending(sc)) return <td key={key} className={`m ${extra}`}><span className="cell"><span className="skel" /></span></td>
    if (editing?.scriptId === sc.id && editing.key === key) {
      return (
        <td key={key} className={`m ${extra}`}>
          <input className="cin" autoFocus aria-label="Mark" value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(null) }} />
        </td>
      )
    }
    const isSel = selected?.scriptId === sc.id && selected.key === key && selected.kind === 'mark'
    const tone = cell?.source === 'teacher' ? 't' : (cell?.source === 'read' && cell.confidence !== 'high') || (cell?.source === 'claude' && cell.confidence === 'low') ? 'u' : ''
    const startEdit = (v: string): void => setEditing({ scriptId: sc.id, key, value: v })
    return (
      <td key={key} className={`m ${extra}`}>
        <button type="button" className={`cell ${tone} ${isSel ? 'sel' : ''}`} title={cell?.note ?? (shown === null && blank === '–' ? 'No separate mark written for this part' : undefined)}
          onClick={() => onSelect({ scriptId: sc.id, key, kind: 'mark' })}
          onDoubleClick={() => startEdit(shown === null ? '' : String(shown))}
          onKeyDown={(e) => { if (/^[0-9.]$/.test(e.key)) { e.preventDefault(); startEdit(e.key) } if (e.key === 'Enter') startEdit(shown === null ? '' : String(shown)) }}>
          {shown ?? <span className="blank">{blank || (empty(sc) ? '–' : '')}</span>}
        </button>
      </td>
    )
  }

  const textCell = (sc: Script, key: string, text: string, kind: 'remark' | 'overall'): React.JSX.Element => (
    <td key={`${key}-${kind}`} className="txt">
      <button type="button" className={`cell ${selected?.scriptId === sc.id && selected.key === key && selected.kind === kind ? 'sel' : ''}`} title={text || 'Double-click to write a remark'}
        onClick={() => onSelect({ scriptId: sc.id, key, kind })} onDoubleClick={() => onEditText({ scriptId: sc.id, key, kind })}>{text}</button>
    </td>
  )

  const nameCell = (sc: Script): React.JSX.Element => {
    const st = cls.students.find((x) => x.id === sc.studentId)
    return (
      <td className="sn">
        <button type="button" onClick={() => onStudent(sc.id)}>
          {pending(sc) ? <Spinner size={11} /> : <Dot tone={scriptTone(sc)} />}
          {st ? <span>{st.name}</span>
            : pending(sc) ? <span className="faint">{sc.readName ?? 'Reading…'}</span>
            : sc.readName ? <><span className="amb">Unknown</span><span className="faint">written as “{sc.readName}”</span></>
            : <><span className="amb">Unknown student</span><span className="faint">{sc.pages.length} pages</span></>}
          {sc.byClaude && !pending(sc) && <span className="tag" title={sc.reviewed ? 'Marked by Claude, checked by you' : 'Marked by Claude. Not checked yet'}>{sc.reviewed ? 'Claude' : 'By Claude'}</span>}
        </button>
      </td>
    )
  }

  const avg = (vals: (number | null)[]): string => { const a = stats(vals).average; return a === null ? '–' : a.toFixed(1).replace(/\.0$/, '') }
  const done = rows.filter((_, i) => totals[i] !== null)

  return (
    <table className="sheet">
      <thead>
        <tr>
          <th className="sx" rowSpan={2}>#</th>
          <th className="sn" rowSpan={2}>Student</th>
          {s.questions.map((q) => <th key={q.id} colSpan={q.parts.length + 1 + (remarks ? 1 : 0)}>{q.label}</th>)}
          <th rowSpan={2}>Total{max !== null && <small>/{max}</small>}</th>
          <th rowSpan={2}>%</th>
          <th rowSpan={2}>Grade</th>
          <th rowSpan={2}>Rank</th>
          {remarks && <th rowSpan={2} style={{ textAlign: 'left' }}>Overall remarks</th>}
        </tr>
        <tr>
          {s.questions.flatMap((q) => [
            ...q.parts.map((p) => <th key={p.id}>{partLabel(q, p.label)}{p.max !== null && <small>/{p.max}</small>}</th>),
            <th key={`${q.id}-t`}>Q{q.id}{q.max !== null && <small>/{q.max}</small>}</th>,
            ...(remarks ? [<th key={`${q.id}-r`} style={{ textAlign: 'left' }}>Remarks</th>] : [])
          ])}
        </tr>
      </thead>
      <tbody>
        {rows.map((sc, i) => {
          const total = totals[i]
          const pct = percentage(total, max)
          return (
            <tr key={sc.id}>
              <td className="sx">{i + 1}</td>
              {nameCell(sc)}
              {s.questions.flatMap((q) => [
                ...q.parts.map((p) => markCell(sc, p.id, sc.marks[p.id]?.value ?? null, sc.marks[p.id], '', blankText(sc, q, s, true))),
                markCell(sc, q.id, questionMark(sc, q), sc.marks[q.id], 'qt', blankText(sc, q, s)),
                ...(remarks ? [textCell(sc, q.id, sc.remarks[q.id] ?? '', 'remark')] : [])
              ])}
              {markCell(sc, 'total', total, sc.marks.total, 'tot')}
              <td className="val">{pct ?? ''}</td>
              <td className="gr">{pct === null ? '' : gradeFor(pct, boundaries)}</td>
              <td className="val">{rk[i] ?? ''}</td>
              {remarks && textCell(sc, 'overall', sc.overallRemark, 'overall')}
            </tr>
          )
        })}
      </tbody>
      {done.length > 1 && (
        <tfoot>
          <tr>
            <td className="sx" />
            <td className="sn">Class average</td>
            {s.questions.flatMap((q) => [
              ...q.parts.map((p) => <td key={p.id}>{avg(done.map((sc) => sc.marks[p.id]?.value ?? null))}</td>),
              <td key={`${q.id}-t`}>{avg(done.map((sc) => questionMark(sc, q)))}</td>,
              ...(remarks ? [<td key={`${q.id}-r`} />] : [])
            ])}
            <td>{avg(totals)}</td>
            <td>{avg(totals.map((t) => percentage(t, max)))}</td>
            <td /><td />
            {remarks && <td />}
          </tr>
        </tfoot>
      )}
    </table>
  )
}
