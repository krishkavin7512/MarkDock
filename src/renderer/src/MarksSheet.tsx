import { useState } from 'react'
import { gradeFor, paperTotal, percentage, questionMark, ranks, stats, structureTotal } from '@shared/marks'
import type { ClassRoom, MarkCell, Script, Settings, Test } from '@shared/types'

export type CellRef = { scriptId: string; key: string; kind: 'mark' | 'remark' | 'overall' }

interface Props {
  test: Test
  cls: ClassRoom
  scripts: Script[]
  settings: Settings
  selected: CellRef | null
  onSelect: (c: CellRef | null) => void
  onEditMark: (scriptId: string, key: string, value: number | null) => void
  onEditText: (c: CellRef) => void
}

/**
 * The live marks sheet: a row per student; for each question its parts, the
 * question mark and the teacher's remarks; then total, %, grade, rank and the
 * overall remark. Amber cells were hard to read; teal ones she typed herself.
 */
export function MarksSheet({ test, cls, scripts, settings, selected, onSelect, onEditMark, onEditText }: Props): React.JSX.Element {
  const [editing, setEditing] = useState<{ scriptId: string; key: string; value: string } | null>(null)
  const s = test.structure
  const max = structureTotal(s)
  const order = (sc: Script): number => { const i = cls.students.findIndex((st) => st.id === sc.studentId); return i < 0 ? 1e6 + sc.createdAt / 1e13 : i }
  const rows = [...scripts].sort((a, b) => order(a) - order(b))
  const totals = rows.map((sc) => paperTotal(sc, s))
  const rk = ranks(totals)
  const name = (sc: Script): string => cls.students.find((st) => st.id === sc.studentId)?.name ?? (sc.readName ? `${sc.readName} ?` : 'Unknown student')

  const commit = (): void => {
    if (!editing) return
    const t = editing.value.trim()
    const v = t === '' ? null : Number(t.replace(',', '.'))
    if (t === '' || Number.isFinite(v)) onEditMark(editing.scriptId, editing.key, v)
    setEditing(null)
  }

  const markCell = (sc: Script, key: string, shown: number | null, cell: MarkCell | undefined, cls2 = ''): React.JSX.Element => {
    const isSel = selected?.scriptId === sc.id && selected.key === key && selected.kind === 'mark'
    if (editing?.scriptId === sc.id && editing.key === key) {
      return <td className={`num ${cls2}`}><input className="edit" autoFocus value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(null) }} /></td>
    }
    const tone = cell?.source === 'teacher' ? 'teacher' : cell?.source === 'read' && cell.confidence !== 'high' ? cell.confidence : ''
    return (
      <td className={`num ${cls2}`}>
        <button className={`cell ${tone} ${isSel ? 'sel' : ''}`} title={cell?.note ?? (cell ? undefined : key === 'total' || !cell ? 'Double-click to type a mark' : undefined)}
          onClick={() => onSelect({ scriptId: sc.id, key, kind: 'mark' })}
          onDoubleClick={() => setEditing({ scriptId: sc.id, key, value: shown === null ? '' : String(shown) })}
          onKeyDown={(e) => { if (/^[0-9.]$/.test(e.key)) setEditing({ scriptId: sc.id, key, value: e.key }); if (e.key === 'Enter') setEditing({ scriptId: sc.id, key, value: shown === null ? '' : String(shown) }) }}>
          {shown ?? ''}
        </button>
      </td>
    )
  }

  const textCell = (sc: Script, key: string, text: string, kind: 'remark' | 'overall'): React.JSX.Element => (
    <td className="txt">
      <button className={`cell ${selected?.scriptId === sc.id && selected.key === key && selected.kind === kind ? 'sel' : ''}`} title={text} style={{ textAlign: 'left' }}
        onClick={() => onSelect({ scriptId: sc.id, key, kind })} onDoubleClick={() => onEditText({ scriptId: sc.id, key, kind })}>{text}</button>
    </td>
  )

  const avg = (vals: (number | null)[]): string => { const a = stats(vals).average; return a === null ? '' : String(a) }

  return (
    <div className="sheet-wrap">
      <table className="sheet">
        <thead>
          <tr>
            <th className="stick" rowSpan={2}>#</th>
            <th className="stick2" rowSpan={2} style={{ textAlign: 'left' }}>Student</th>
            {s.questions.map((q) => <th key={q.id} colSpan={q.parts.length + 2}>{q.label}{q.max !== null ? ` (${q.max})` : ''}</th>)}
            <th rowSpan={2}>Total{max !== null ? ` /${max}` : ''}</th>
            <th rowSpan={2}>%</th>
            <th rowSpan={2}>Grade</th>
            <th rowSpan={2}>Rank</th>
            <th rowSpan={2} style={{ textAlign: 'left' }}>Overall remarks</th>
          </tr>
          <tr>
            {s.questions.flatMap((q) => [
              ...q.parts.map((p) => <th key={p.id}>{p.label}{p.max !== null ? ` /${p.max}` : ''}</th>),
              <th key={`${q.id}-t`}>Mark</th>,
              <th key={`${q.id}-r`} style={{ textAlign: 'left' }}>Remarks</th>
            ])}
          </tr>
        </thead>
        <tbody>
          {rows.map((sc, i) => {
            const total = totals[i]
            const pct = percentage(total, max)
            return (
              <tr key={sc.id} className={sc.status === 'reading' ? 'reading' : ''}>
                <td className="idx stick">{i + 1}</td>
                <td className="name stick2">{name(sc)}{sc.status === 'check' && <span className="pill warn" style={{ marginLeft: 6 }}>check</span>}{sc.status === 'reading' && <span className="pill" style={{ marginLeft: 6 }}>reading…</span>}</td>
                {s.questions.flatMap((q) => [
                  ...q.parts.map((p) => <MarkTd key={p.id} el={markCell(sc, p.id, sc.marks[p.id]?.value ?? null, sc.marks[p.id])} />),
                  <MarkTd key={`${q.id}-t`} el={markCell(sc, q.id, questionMark(sc, q), sc.marks[q.id], 'qtot')} />,
                  <MarkTd key={`${q.id}-r`} el={textCell(sc, q.id, sc.remarks[q.id] ?? '', 'remark')} />
                ])}
                {markCell(sc, 'total', total, sc.marks.total, 'total')}
                <td className="num">{pct ?? ''}</td>
                <td className="num">{gradeFor(pct, settings.gradeBoundaries)}</td>
                <td className="num">{rk[i] ?? ''}</td>
                {textCell(sc, 'overall', sc.overallRemark, 'overall')}
              </tr>
            )
          })}
        </tbody>
        {rows.length > 1 && (
          <tfoot>
            <tr>
              <td className="stick" />
              <td className="stick2" style={{ textAlign: 'left' }}>Class average</td>
              {s.questions.flatMap((q) => [
                ...q.parts.map((p) => <td key={p.id}>{avg(rows.map((sc) => sc.marks[p.id]?.value ?? null))}</td>),
                <td key={`${q.id}-t`}>{avg(rows.map((sc) => questionMark(sc, q)))}</td>,
                <td key={`${q.id}-r`} />
              ])}
              <td>{avg(totals)}</td>
              <td>{avg(totals.map((t) => percentage(t, max)))}</td>
              <td colSpan={3} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

const MarkTd = ({ el }: { el: React.JSX.Element }): React.JSX.Element => el
