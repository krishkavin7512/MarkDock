import { BookOpen, ClipboardCheck, ScanLine } from 'lucide-react'
import { paperTotal, percentage, stats, structureTotal } from '@shared/marks'
import { useApp } from '../state'
import { Empty, timeAgo } from '../components'

export function Home(): React.JSX.Element {
  const { library, scripts, go, settings } = useApp()
  const year = library.years.find((y) => y.id === settings?.currentYearId) ?? library.years.at(-1)
  const classes = library.classes.filter((c) => c.yearId === year?.id)
  const tests = library.tests.filter((t) => classes.some((c) => c.id === t.classId)).sort((a, b) => b.createdAt - a.createdAt)
  const all = Object.values(scripts).flat()
  const toCheck = all.filter((s) => s.status === 'check').length

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}</h1><p>{year ? `${year.name} · ${classes.length} class${classes.length === 1 ? '' : 'es'} · ${tests.length} test${tests.length === 1 ? '' : 's'}` : 'No academic year yet'}</p></div>
        <div className="row">
          <button className="btn" onClick={() => go({ page: 'library' })}><BookOpen size={16} />Library</button>
          <button className="btn primary" onClick={() => go({ page: 'scan' })}><ScanLine size={16} />Scan papers</button>
        </div>
      </div>

      {toCheck > 0 && (
        <div className="banner" style={{ cursor: 'pointer' }} onClick={() => go({ page: 'check' })}>
          <ClipboardCheck size={18} /><div className="grow"><b>{toCheck} script{toCheck === 1 ? '' : 's'} to check.</b> MarkDock wasn't sure about a name, a mark or an addition.</div>
          <button className="btn">Check now</button>
        </div>
      )}

      <section className="card">
        <div className="card-head"><h2>Recent tests</h2></div>
        {tests.length === 0 ? (
          <Empty icon={<BookOpen size={30} />} title="No tests yet">Open a class in the Library and create a test to begin.</Empty>
        ) : (
          <table className="table">
            <thead><tr><th>Test</th><th>Class</th><th>Scripts</th><th>To check</th><th>Class average</th><th>Created</th></tr></thead>
            <tbody>
              {tests.slice(0, 12).map((t) => {
                const list = scripts[t.id] ?? []
                const max = structureTotal(t.structure)
                const avg = stats(list.map((s) => percentage(paperTotal(s, t.structure), max))).average
                return (
                  <tr key={t.id} className="click" onClick={() => go({ page: 'test', testId: t.id })}>
                    <td><b>{t.name}</b></td>
                    <td>{library.classes.find((c) => c.id === t.classId)?.name}</td>
                    <td>{list.length}</td>
                    <td>{list.filter((s) => s.status === 'check').length || '–'}</td>
                    <td>{avg !== null ? `${avg}%` : '–'}</td>
                    <td className="muted">{timeAgo(t.createdAt)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
