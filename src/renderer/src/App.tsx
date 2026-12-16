import { useEffect } from 'react'
import { BookOpen, ClipboardCheck, Home as HomeIcon, Loader2, ScanLine, Settings as SettingsIcon } from 'lucide-react'
import { AppProvider, useApp, type Page } from './state'
import icon from './assets/icon.png'
import { Setup } from './pages/Setup'
import { Home } from './pages/Home'
import { LibraryPage } from './pages/Library'
import { TestPage } from './pages/TestPage'
import { ScanPage } from './pages/Scan'
import { CheckPage } from './pages/Check'
import { SettingsPage } from './pages/Settings'

const NAV: { id: Page; label: string; icon: React.JSX.Element }[] = [
  { id: 'home', label: 'Home', icon: <HomeIcon size={18} /> },
  { id: 'library', label: 'Library', icon: <BookOpen size={18} /> },
  { id: 'scan', label: 'Scan papers', icon: <ScanLine size={18} /> },
  { id: 'check', label: 'To check', icon: <ClipboardCheck size={18} /> },
  { id: 'settings', label: 'Settings', icon: <SettingsIcon size={18} /> }
]

function QueueBanner(): React.JSX.Element | null {
  const { queue } = useApp()
  if (!queue.pausedUntil) return null
  const auth = !Number.isFinite(queue.pausedUntil)
  return (
    <div className={`banner ${auth ? 'crit' : ''}`}>
      <div className="grow">
        <b>{queue.pauseReason}</b>{' '}
        {auth
          ? 'Sign in to Claude in the window that opens, then press Resume. Nothing is lost.'
          : `MarkDock carries on by itself at ${new Date(queue.pausedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Nothing is lost.`}
      </div>
      {auth && <button className="btn" onClick={() => void window.markdock.claudeSignIn()}>Sign in to Claude</button>}
      <button className="btn primary" onClick={() => void window.markdock.resumeQueue()}>{auth ? 'Resume' : 'Try now'}</button>
    </div>
  )
}

function Shell(): React.JSX.Element {
  const { settings, nav, go, toasts, queue, scripts, library, loadScripts } = useApp()
  useEffect(() => { for (const t of library.tests) void loadScripts(t.id) }, [library.tests.length])
  const toCheck = Object.values(scripts).flat().filter((s) => s.status === 'check').length

  if (!settings) return <div className="app"><div /></div>
  if (!settings.setupDone) return <div className="content" style={{ height: '100%' }}><Setup /></div>

  const active = nav.page === 'test' ? 'library' : nav.page
  return (
    <div className="app">
      <header className="titlebar">
        <span className="brand"><img src={icon} alt="" />MarkDock</span>
        {queue.running && <span className="working"><Loader2 size={13} className="spin" />Claude: {queue.current?.toLowerCase()}{queue.pending > 1 ? ` (${queue.pending - 1} waiting)` : ''}</span>}
      </header>
      <nav className="sidebar" aria-label="Sections">
        {NAV.map((n) => (
          <button key={n.id} className={`nav ${active === n.id ? 'active' : ''}`} onClick={() => go({ page: n.id })} aria-current={active === n.id ? 'page' : undefined}>
            {n.icon}{n.label}
            {n.id === 'check' && toCheck > 0 && <span className="badge">{toCheck}</span>}
          </button>
        ))}
        <div className="spacer" />
        <div className="who">MarkDock {window.markdock.version}<br />Reads with Claude Code on your Claude plan</div>
      </nav>
      <main className="content">
        <div className="page" style={{ maxWidth: nav.page === 'test' ? 1600 : undefined }}>
          <QueueBanner />
        </div>
        {nav.page === 'home' && <Home />}
        {nav.page === 'library' && <LibraryPage />}
        {nav.page === 'test' && nav.testId && <TestPage testId={nav.testId} />}
        {/* Always mounted: a scan or a batch being read carries on while she looks at other pages. */}
        <div style={{ display: nav.page === 'scan' ? undefined : 'none' }}><ScanPage /></div>
        {nav.page === 'check' && <CheckPage />}
        {nav.page === 'settings' && <SettingsPage />}
      </main>
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.tone ?? ''}`}>{t.text}</div>)}
      </div>
    </div>
  )
}

export function App(): React.JSX.Element {
  return <AppProvider><Shell /></AppProvider>
}
