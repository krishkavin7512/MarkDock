import { Check } from 'lucide-react'
import { needsCheck, studentName, useApp } from '../state'
import { Dot, Empty, plural } from '../components'
import { reason, scriptTone } from '../lib/issues'

/** Every script left to check across this year's tests, grouped by test. */
export function NeedsPage(): React.JSX.Element {
  const { library, classes, scripts, year, go } = useApp()
  const groups = library.tests
    .filter((t) => classes.some((c) => c.id === t.classId))
    .map((t) => ({ t, c: classes.find((c) => c.id === t.classId)!, list: (scripts[t.id] ?? []).filter(needsCheck).sort((a, b) => a.createdAt - b.createdAt) }))
    .filter((g) => g.list.length)
    .sort((a, b) => b.t.createdAt - a.t.createdAt)
  const n = groups.reduce((a, g) => a + g.list.length, 0)

  return (
    <>
      <header className="ph notabs">
        <h1>Needs checking</h1>
        <p className="meta">{n ? `${plural(n, 'script')} in ${plural(groups.length, 'test')} · ${year?.name ?? ''}` : `All done for ${year?.name ?? 'this year'}`}</p>
      </header>
      <div className="pane">
        {!n ? <Empty icon={<Check size={28} />} title="Nothing to check">Every script MarkDock read this year is done.</Empty> : groups.map(({ t, c, list }) => (
          <div key={t.id} className="grp">
            <div className="grp-h"><b>{t.name}</b><span className="faint">{c.name}</span><span className="grow" /><span className="num-s">{list.length}</span></div>
            {list.map((sc) => {
              const name = studentName(sc, c)
              return (
                <div key={sc.id} className="grp-r">
                  <Dot tone={scriptTone(sc)} />
                  <span className={`w180 ${name ? '' : 'amb'}`}>{name ?? 'Unknown student'}</span>
                  <span className="muted grow">{reason(sc, t)}</span>
                  <button type="button" className="btn sm" onClick={() => go({ kind: 'test', id: t.id, tab: 'check', scriptId: sc.id })}>Check</button>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </>
  )
}
