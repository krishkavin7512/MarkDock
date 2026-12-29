import { useEffect, useState } from 'react'
import { AlertTriangle, BookOpen, ChevronDown, ChevronRight, CircleHelp, Inbox, Plus, Settings as SettingsIcon } from 'lucide-react'
import { findYear } from '@shared/years'
import { resumeClock } from '@shared/limits'
import type { ClassRoom } from '@shared/types'
import { AppProvider, needsCheck, uid, useApp } from './state'
import { ScanProvider, useScan } from './scan'
import { Dot, Empty, Field, IconBtn, Menu, Modal, Spinner } from './components'
import icon from './assets/icon.png'
import { Setup } from './pages/Setup'
import { ClassPage } from './pages/ClassPage'
import { TestPage } from './pages/TestPage'
import { NeedsPage } from './pages/NeedsPage'
import { SettingsPage } from './pages/Settings'
import { NewTest } from './NewTest'
import { Tutorial } from './tutorial/Tutorial'

/* ------------------------------------------------------------------ sidebar */

function StatusLine(): React.JSX.Element {
  const { queue, paperReading, settings, go, sample } = useApp()
  const { activity } = useScan()
  const [claude, setClaude] = useState<'ok' | 'missing' | null>(null)
  useEffect(() => { if (!sample) void window.markdock.claudeStatus(false).then((s) => setClaude(s.found ? 'ok' : 'missing'), () => setClaude(null)) }, [settings?.claudePath])
  let body: React.JSX.Element
  if (queue.pausedUntil) {
    body = !Number.isFinite(queue.pausedUntil)
      ? <><Dot tone="a" /><span className="amb">Signed out of Claude</span></>
      : <><Dot tone="a" /><span className="amb">Paused until {resumeClock(queue.pausedUntil)}</span></>
  } else if (activity) {
    body = <><Spinner /><span>{activity}</span></>
  } else if (queue.running) {
    const c = queue.current ?? ''
    const text = /question paper/i.test(c) ? 'Reading the question paper' : /class list/i.test(c) ? 'Reading the register' : /marks/i.test(c) ? 'Reading a script' : /sort/i.test(c) ? 'Sorting pages' : 'Claude is working'
    body = <><Spinner /><span>{text}</span></>
  } else if (Object.values(paperReading).some(Boolean)) {
    body = <><Spinner /><span>Reading the question paper</span></>
  } else if (claude === 'missing') {
    body = <><Dot tone="r" /><a className="red" onClick={() => go({ kind: 'settings' })}>Claude Code not found</a></>
  } else {
    body = <><Dot tone="n" /><span>Claude ready</span></>
  }
  return <div className="sb-st" aria-live="polite">{body}</div>
}

function Sidebar(): React.JSX.Element {
  const { library, view, go, year, classes, scripts, saveSettings, updateLibrary, openNewTest, setTutorial } = useApp()
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [newYear, setNewYear] = useState<string | null>(null)
  const [newClass, setNewClass] = useState<string | null>(null)

  const viewClass = view.kind === 'class' ? view.id : view.kind === 'test' ? library.tests.find((t) => t.id === view.id)?.classId : undefined
  const isOpen = (c: ClassRoom): boolean => open[c.id] ?? c.id === viewClass
  const yearTests = library.tests.filter((t) => classes.some((c) => c.id === t.classId))
  const needs = yearTests.reduce((n, t) => n + (scripts[t.id]?.filter(needsCheck).length ?? 0), 0)

  const switchYear = async (id: string): Promise<void> => {
    await saveSettings({ currentYearId: id })
    const c = library.classes.find((x) => x.yearId === id)
    go(c ? { kind: 'class', id: c.id } : { kind: 'none' })
  }
  const addYear = async (name: string): Promise<void> => {
    // Typed a year that is there already ("2026-27" or "2026–27"): open it, don't make a second one.
    const old = findYear(library.years, name)
    const id = old?.id ?? uid()
    if (!old) await updateLibrary((l) => ({ ...l, years: [...l.years, { id, name }] }))
    setNewYear(null)
    await switchYear(id)
  }
  const addClass = async (name: string): Promise<void> => {
    if (!year) return
    const c: ClassRoom = { id: uid(), yearId: year.id, name, students: [] }
    await updateLibrary((l) => ({ ...l, classes: [...l.classes, c] }))
    setNewClass(null)
    go({ kind: 'class', id: c.id, tab: 'students' })
  }

  return (
    <nav className="sb" aria-label="Classes and tests">
      <Menu left button={(toggle) => (
        <button type="button" className="yr" onClick={toggle} aria-haspopup="menu"><span>{year?.name ?? 'No year'}</span><ChevronDown size={13} /></button>
      )} items={[
        ...[...library.years].reverse().map((y) => ({ label: y.name, checked: y.id === year?.id, onClick: () => void switchYear(y.id) })),
        { label: 'New year…', icon: <Plus size={15} />, divider: true, onClick: () => setNewYear('') }
      ]} />
      <button type="button" className="btn pri wide" disabled={!classes.length} onClick={() => openNewTest({ classId: viewClass })}><Plus size={15} />New test</button>
      <button type="button" className={`sb-i ${view.kind === 'needs' ? 'on' : ''}`} onClick={() => go({ kind: 'needs' })}><Inbox size={15} /><span className="tt">Needs checking</span>{needs > 0 && <span className="cnt">{needs}</span>}</button>

      <div className="sb-scroll">
        <div className="sb-h"><span>Classes</span>{classes.length > 0 && <IconBtn sm icon={<Plus size={13} />} tip="Add class" onClick={() => setNewClass('')} />}</div>
        {!classes.length && <>
          <p className="sb-e">No classes yet.</p>
          <div style={{ padding: '0 8px' }}><button type="button" className="btn wide" onClick={() => setNewClass('')}><Plus size={15} />Add class</button></div>
        </>}
        {classes.map((c) => {
          const tests = library.tests.filter((t) => t.classId === c.id).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.createdAt - a.createdAt)
          const op = isOpen(c)
          return (
            <div key={c.id} style={{ display: 'contents' }}>
              <div className="row" style={{ gap: 0 }}>
                <button type="button" className={`sb-i ${view.kind === 'class' && view.id === c.id ? 'on' : ''}`} onClick={() => { go({ kind: 'class', id: c.id }); setOpen((o) => ({ ...o, [c.id]: true })) }}>
                  <span role="button" aria-label={op ? 'Hide tests' : 'Show tests'} onClick={(e) => { e.stopPropagation(); setOpen((o) => ({ ...o, [c.id]: !op })) }} style={{ display: 'inline-flex' }}>
                    {op ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </span>
                  <span className="tt">{c.name}</span>
                </button>
              </div>
              {op && tests.map((t) => {
                const n = scripts[t.id]?.filter(needsCheck).length ?? 0
                return (
                  <button type="button" key={t.id} className={`sb-t ${view.kind === 'test' && view.id === t.id ? 'on' : ''}`} onClick={() => go({ kind: 'test', id: t.id })} title={t.name}>
                    <span className="tt">{t.name}</span>{n > 0 && <Dot tone="a" />}
                  </button>
                )
              })}
              {op && !tests.length && <p className="sb-e" style={{ paddingLeft: 21, margin: '0 8px 4px' }}>No tests yet</p>}
            </div>
          )
        })}
      </div>

      <button type="button" className="sb-i" onClick={() => setTutorial(true)}><CircleHelp size={15} /><span className="tt">Tutorial</span></button>
      <button type="button" className={`sb-i ${view.kind === 'settings' ? 'on' : ''}`} onClick={() => go({ kind: 'settings' })}><SettingsIcon size={15} /><span className="tt">Settings</span></button>
      <StatusLine />

      {newYear !== null && (
        <Modal size="sm" title="New year" onClose={() => setNewYear(null)} footer={<>
          <div className="grow" /><button type="button" className="btn ghost" onClick={() => setNewYear(null)}>Cancel</button>
          <button type="button" className="btn pri" disabled={!newYear.trim()} onClick={() => void addYear(newYear.trim())}>Create</button>
        </>}>
          <div className="mb">
            <Field label="Academic year"><input className="inp" autoFocus placeholder="e.g. 2027–28" value={newYear} onChange={(e) => setNewYear(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newYear.trim()) void addYear(newYear.trim()) }} /></Field>
            <p className="hint">Last year’s classes stay under last year. Switch back any time from this menu.</p>
          </div>
        </Modal>
      )}
      {newClass !== null && (
        <Modal size="sm" title="Add class" onClose={() => setNewClass(null)} footer={<>
          <div className="grow" /><button type="button" className="btn ghost" onClick={() => setNewClass(null)}>Cancel</button>
          <button type="button" className="btn pri" disabled={!newClass.trim()} onClick={() => void addClass(newClass.trim())}>Add class</button>
        </>}>
          <div className="mb">
            <Field label="Class name"><input className="inp" autoFocus placeholder="e.g. Grade 10 A" value={newClass} onChange={(e) => setNewClass(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newClass.trim()) void addClass(newClass.trim()) }} /></Field>
            <p className="hint">Next, paste its student list or read it from a photo of the register.</p>
          </div>
        </Modal>
      )}
    </nav>
  )
}

/* ------------------------------------------------------------------ the frame */

function PausedBar(): React.JSX.Element | null {
  const { queue } = useApp()
  if (!queue.pausedUntil) return null
  if (!Number.isFinite(queue.pausedUntil)) {
    return (
      <div className="bar"><AlertTriangle size={15} /><span>Claude is signed out. Sign in, then press Resume. Nothing is lost.</span><span className="grow" />
        <button type="button" className="btn sm" onClick={() => void window.markdock.claudeSignIn()}>Sign in</button>
        <button type="button" className="btn sm pri" onClick={() => void window.markdock.resumeQueue()}>Resume</button>
      </div>
    )
  }
  return (
    <div className="bar"><AlertTriangle size={15} /><span>{queue.pauseReason ?? 'Claude has paused: the Claude usage limit is reached.'} It carries on by itself at {resumeClock(queue.pausedUntil)}. Nothing is lost.</span><span className="grow" />
      <button type="button" className="btn sm" onClick={() => void window.markdock.resumeQueue()}>Try now</button>
    </div>
  )
}

function Toasts(): React.JSX.Element {
  const { toasts, dismissToast } = useApp()
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast" onClick={() => t.tone === 'crit' && dismissToast(t.id)} title={t.tone === 'crit' ? 'Click to close' : undefined}>
          <Dot tone={t.tone === 'ok' ? 'g' : t.tone === 'warn' ? 'a' : t.tone === 'crit' ? 'r' : 'n'} />
          <div className="grow">{t.text}{t.sub && <small>{t.sub}</small>}</div>
          {t.action && <button type="button" className="btn sm" onClick={(e) => { e.stopPropagation(); dismissToast(t.id); t.action!.run() }}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  )
}

function Ask(): React.JSX.Element | null {
  const { asking } = useApp()
  if (!asking) return null
  return (
    <Modal size="sm" title={asking.title} onClose={() => asking.resolve(false)} footer={<>
      <div className="grow" />
      <button type="button" className="btn ghost" onClick={() => asking.resolve(false)}>Cancel</button>
      <button type="button" className={`btn ${asking.danger ? 'danger' : 'pri'}`} autoFocus onClick={() => asking.resolve(true)}>{asking.confirm}</button>
    </>}>
      <div className="mb">{asking.body}</div>
    </Modal>
  )
}

function Main(): React.JSX.Element {
  const { view, classes, go, newTest, setTutorial } = useApp()
  // A view that went away (a class of another year): open the first class instead.
  useEffect(() => { if (view.kind === 'none' && classes.length) go({ kind: 'class', id: classes[0].id }) }, [view.kind, classes.length])
  return (
    <section className="main">
      <PausedBar />
      {view.kind === 'class' && <ClassPage key={view.id} classId={view.id} tab={view.tab} />}
      {view.kind === 'test' && <TestPage key={view.id} testId={view.id} />}
      {view.kind === 'needs' && <NeedsPage />}
      {view.kind === 'settings' && <SettingsPage />}
      {view.kind === 'none' && (
        <Empty icon={<BookOpen size={28} />} title="Your library is empty" action={<button type="button" className="btn" onClick={() => setTutorial(true)}><CircleHelp size={15} />Open the tutorial</button>}>Add a class from the sidebar and paste its student list. Then create the first test.</Empty>
      )}
      {newTest && <NewTest />}
      <Ask />
      <Toasts />
    </section>
  )
}

function Shell(): React.JSX.Element {
  const { settings, library, classes, loadScripts, tutorial } = useApp()
  // The Needs checking count and the amber dots need every test of the year.
  useEffect(() => { for (const t of library.tests) if (classes.some((c) => c.id === t.classId)) void loadScripts(t.id) }, [library.tests.length, classes.length])

  if (!settings) return <div className="app" />
  return (
    <div className="app">
      <header className="tb"><img src={icon} alt="" /><span>MarkDock</span></header>
      {!settings.setupDone ? <Setup /> : (
        <div className="body">
          <Sidebar />
          <Main />
          {tutorial && <Tutorial screens={(key) => <><Sidebar /><Main key={key} /></>} />}
        </div>
      )}
    </div>
  )
}

export function App(): React.JSX.Element {
  return <AppProvider><ScanProvider><Shell /></ScanProvider></AppProvider>
}

