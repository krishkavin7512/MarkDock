import { Plus, X } from 'lucide-react'
import type { Question, TestStructure } from '@shared/types'
import { IconBtn } from './components'
import { parseParts, partsText, questionMax } from './lib/papers'

/** Paper total: the one written on the paper, else the questions added up. */
export function paperMax(s: TestStructure): number | null {
  if (s.total !== null) return s.total
  const qs = s.questions.map(questionMax)
  return qs.length && qs.every((x) => x !== null) ? qs.reduce<number>((a, b) => a + (b ?? 0), 0) : null
}

/**
 * The questions, their parts and maximum marks, as Claude read them or as she
 * typed them. Parts are typed as "1a: 2, 1b: 3".
 */
export function QuestionsTable({ value, onChange }: { value: TestStructure; onChange?: (s: TestStructure) => void }): React.JSX.Element {
  const edit = !!onChange
  const setQ = (i: number, patch: Partial<Question>): void => onChange?.({ ...value, questions: value.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) })
  const num = (v: string): number | null => { const n = Number(v); return v.trim() === '' || !Number.isFinite(n) ? null : n }
  const total = paperMax(value)
  return (
    <>
      <table className="t qt-edit">
        <thead><tr><th style={{ width: 70 }}>Question</th><th style={{ width: 200 }}>Label</th><th>Parts and marks</th><th className="r" style={{ width: 80 }}>Max</th><th style={{ width: 60 }}>Essay</th>{edit && <th style={{ width: 40 }} />}</tr></thead>
        <tbody>
          {value.questions.map((q, i) => (
            <tr key={i}>
              <td className="num" style={{ textAlign: 'left' }}>{edit ? <input className="inp sm mono" aria-label="Question number" value={q.id} onChange={(e) => setQ(i, { id: e.target.value })} /> : q.id}</td>
              <td>{edit ? <input className="inp sm" aria-label="Label" value={q.label} onChange={(e) => setQ(i, { label: e.target.value })} /> : q.label}</td>
              <td className="mono">
                {edit
                  ? <PartsInput q={q} onChange={(parts) => setQ(i, { parts })} />
                  : q.parts.length ? q.parts.map((p, k) => <span key={k} style={{ marginRight: 14 }}>{p.id}<span className="faint"> /{p.max ?? '?'}</span></span>) : <span className="faint">No parts</span>}
              </td>
              <td className="num">{edit ? <input className="inp sm num" aria-label="Maximum" placeholder={String(questionMax({ ...q, max: null }) ?? '')} value={q.max ?? ''} onChange={(e) => setQ(i, { max: num(e.target.value) })} /> : questionMax(q) ?? <span className="faint">?</span>}</td>
              <td>{edit ? <input type="checkbox" aria-label="Essay" checked={!!q.essay} onChange={(e) => setQ(i, { essay: e.target.checked })} /> : q.essay ? 'Yes' : <span className="faint">No</span>}</td>
              {edit && <td><IconBtn sm left icon={<X size={13} />} tip="Remove" onClick={() => onChange?.({ ...value, questions: value.questions.filter((_, j) => j !== i) })} /></td>}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td />
            <td>Paper total</td>
            <td />
            <td className="num" style={{ color: 'var(--ink)' }}>{edit ? <input className="inp sm num" aria-label="Paper total" placeholder={String(paperMax({ ...value, total: null }) ?? '')} value={value.total ?? ''} onChange={(e) => onChange?.({ ...value, total: num(e.target.value) })} /> : total ?? '?'}</td>
            <td />{edit && <td />}
          </tr>
        </tfoot>
      </table>
      {value.choiceNote && <p className="hint" style={{ margin: '8px 0' }}>{value.choiceNote}</p>}
      {edit && (
        <div><button type="button" className="btn ghost" onClick={() => onChange?.({ ...value, questions: [...value.questions, { id: String(value.questions.length + 1), label: `Q${value.questions.length + 1}`, max: null, parts: [] }] })}><Plus size={15} />Add question</button></div>
      )}
    </>
  )
}

/** Keeps her typing as she typed it; the parts are parsed as she goes. */
function PartsInput({ q, onChange }: { q: Question; onChange: (p: Question['parts']) => void }): React.JSX.Element {
  return <input className="inp sm mono" aria-label="Parts" placeholder="e.g. 1a: 2, 1b: 3" defaultValue={partsText(q)} onChange={(e) => onChange(parseParts(e.target.value))} />
}
