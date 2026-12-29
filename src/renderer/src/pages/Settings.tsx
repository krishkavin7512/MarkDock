import { useEffect, useState } from 'react'
import { CloudUpload, Download, RefreshCw, Search, X } from 'lucide-react'
import type { ClaudeStatus } from '@shared/types'
import type { UpdateState } from '@shared/update'
import { useScan } from '../scan'
import { cleanError, useApp } from '../state'
import { Boundaries, Dot, Field, IconBtn, Modal, plural, Seg, Spinner, timeAgo } from '../components'

const Section = ({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }): React.JSX.Element => (
  <section className="sec2"><div className="sl"><b>{title}</b><p>{hint}</p></div><div className="sc">{children}</div></section>
)

const mb = (n = 0): number => Math.round(n / 1048576)

/** Check for a newer version, download it, then install it and reopen. */
function Updates(): React.JSX.Element {
  const { queue, toast } = useApp()
  const { scanTestId, opening, activity, batches } = useScan()
  const [u, setU] = useState<UpdateState>({ state: 'idle' })
  useEffect(() => {
    const off = window.markdock.on('update', setU)
    void window.markdock.checkForUpdate().then(setU)
    return off
  }, [])
  // Scanned pages waiting for their backs, and piles being read, would be cut off by a restart.
  const busy = !!scanTestId || !!opening || !!activity || queue.pending > 0 || batches.some((b) => b.state === 'waiting' || b.state === 'working')
  const install = (): void => { void window.markdock.installUpdate().catch((e) => toast('Couldn’t update yet.', 'warn', { sub: cleanError(e) })) }
  const again = <button type="button" className="btn" disabled={u.state === 'checking'} onClick={() => void window.markdock.checkForUpdate()}>{u.state === 'checking' ? <Spinner /> : <RefreshCw size={15} />}Check for updates</button>
  const download = <button type="button" className="btn pri" onClick={() => void window.markdock.downloadUpdate()}><Download size={15} />Download</button>
  const notes = (u.notes ?? '').split(/\r?\n/).filter((l) => /^\s*[-*] /.test(l)).map((l) => l.replace(/^\s*[-*] /, '').replace(/\*\*|`/g, ''))

  return (
    <Section title="Updates" hint="New versions come from MarkDock’s page on GitHub. Your library and settings stay as they are.">
      <div className="stat">
        {u.state === 'available' ? <><Dot tone="a" /><span className="grow">MarkDock {u.version} is out. You have {window.markdock.version}.</span>{download}</>
          : u.state === 'downloading' ? <><Spinner /><span className="grow">Downloading MarkDock {u.version}: {mb(u.done)} of {mb(u.total)} MB</span></>
          : u.state === 'ready' ? <><Dot tone="g" /><span className="grow">MarkDock {u.version} is ready to install.</span><button type="button" className="btn pri" disabled={busy} onClick={install}>Install and restart</button></>
          : u.state === 'installing' ? <><Spinner /><span className="grow">Installing. MarkDock closes and opens again by itself.</span></>
          : u.state === 'error' ? <><Dot tone="r" /><span className="grow red">{u.error}</span>{u.version ? download : again}</>
          : u.state === 'latest' ? <><Dot tone="g" /><span className="grow">MarkDock {window.markdock.version} is the newest version.</span>{again}</>
          : <><span className="grow muted">Checking for a newer version…</span>{again}</>}
      </div>
      {u.state === 'downloading' && <div className="prog"><i style={{ width: `${((u.done ?? 0) / (u.total || 1)) * 100}%` }} /></div>}
      {u.state === 'ready' && <p className="hint">{busy ? 'MarkDock is still scanning or reading. You can install when it has finished.' : 'MarkDock closes, installs the new version and opens again. It takes about a minute.'}</p>}
      {(u.state === 'available' || u.state === 'ready') && notes.length > 0 && <div>{notes.map((n, i) => <div key={i} className="nrow"><span className="grow">{n}</span></div>)}</div>}
    </Section>
  )
}

/** Settings, in sections: Claude, library and backup, scanner, default grades, what it has learned. */
export function SettingsPage(): React.JSX.Element {
  const { settings, saveSettings, learning, updateLearning, toast, queue } = useApp()
  const [claude, setClaude] = useState<ClaudeStatus | null>(null)
  const [installing, setInstalling] = useState(false) // the installer's window has been opened: two at once clash
  const [checking, setChecking] = useState(false)
  const [backup, setBackup] = useState<{ at: number; error?: string } | null>(null)
  const [backingUp, setBackingUp] = useState(false)
  const [note, setNote] = useState('')
  const [host, setHost] = useState(settings?.scannerHost ?? '')
  const [scanner, setScanner] = useState<{ state: 'checking' | 'ok' | 'empty' | 'down'; error?: string }>({ state: 'checking' })
  const [finding, setFinding] = useState(false)
  const [newLib, setNewLib] = useState<string | null>(null)

  useEffect(() => {
    void window.markdock.claudeStatus(false).then(setClaude, () => undefined)
    void window.markdock.lastBackup().then((at) => setBackup(at ? { at } : null))
    return window.markdock.on('backup', setBackup)
  }, [])
  const checkScanner = (): void => {
    setScanner({ state: 'checking' })
    void window.markdock.scannerStatus().then((s) => setScanner({ state: s.adfLoaded ? 'ok' : 'empty' }), (e) => setScanner({ state: 'down', error: cleanError(e) }))
  }
  useEffect(checkScanner, [settings?.scannerHost])
  if (!settings) return <div className="pane" />

  const signedOut = queue.pausedUntil !== null && !Number.isFinite(queue.pausedUntil)
  const check = async (): Promise<void> => { setChecking(true); setInstalling(false); try { setClaude(await window.markdock.claudeStatus(true)) } finally { setChecking(false) } }
  const pickLibrary = async (): Promise<void> => { const f = await window.markdock.pickFolder(settings.libraryDir || undefined); if (f && f !== settings.libraryDir) setNewLib(f) }
  const pickBackup = async (): Promise<void> => {
    const f = await window.markdock.pickFolder(settings.backupDir || undefined)
    if (f) { await saveSettings({ backupDir: f }); toast('Backup folder set', 'ok') }
  }
  const backupNow = async (): Promise<void> => {
    setBackingUp(true)
    try { const n = await window.markdock.backupNow(); toast(n ? `Backed up ${plural(n, 'file')}` : 'The backup is up to date', 'ok') } catch (e) { toast('Couldn’t back up.', 'crit', { sub: cleanError(e) }) } finally { setBackingUp(false) }
  }
  const find = async (): Promise<void> => {
    setFinding(true)
    try {
      const f = await window.markdock.discoverScanners()
      if (f[0]) { setHost(f[0].host); await saveSettings({ scannerHost: f[0].host }); toast(`Found ${f[0].name}`, 'ok', { sub: f[0].host }) } else toast('No printer found on this Wi-Fi.', 'warn', { sub: 'Is it switched on?' })
    } finally { setFinding(false) }
  }

  // "Read 7, was 1 · 3 times": the corrections she made most.
  const counts = new Map<string, number>()
  for (const c of learning.corrections) { const k = `Read ${c.read === 'null' ? 'nothing' : c.read}, was ${c.correct === 'null' ? 'blank' : c.correct}`; counts.set(k, (counts.get(k) ?? 0) + 1) }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  const out = signedOut || (claude?.found && claude.signedIn === false)
  const claudeLine = !claude ? <><Spinner /><span className="grow muted">Looking for Claude Code…</span></>
    : !claude.found ? <><Dot tone="r" /><span className="grow red">Claude Code isn’t installed on this laptop.</span><button type="button" className="btn pri" disabled={installing} onClick={() => { setInstalling(true); void window.markdock.claudeInstall() }}>Install</button></>
    : out ? <><Dot tone="a" /><span className="grow">Claude Code {claude.version} · <span className="amb">signed out</span></span><button type="button" className="btn pri" onClick={() => void window.markdock.claudeSignIn()}>Sign in</button></>
    : claude.signedIn === null && claude.message ? <><Dot tone="a" /><span className="grow">Claude Code {claude.version} · <span className="amb">didn’t answer. Is the laptop online?</span></span><button type="button" className="btn" onClick={() => void window.markdock.claudeSignIn()}>Sign in</button></>
    : <><Dot tone="g" /><span className="grow">Claude Code {claude.version}{claude.signedIn ? ' · signed in' : ''}</span></>

  return (
    <>
      <header className="ph notabs"><h1>Settings</h1><p className="meta">MarkDock {window.markdock.version}</p></header>
      <div className="pane">
        <div className="set">
          <Section title="Claude" hint="MarkDock reads scripts with Claude Code, on your own Claude plan.">
            <div className="stat">{claudeLine}<button type="button" className="btn" disabled={checking} onClick={() => void check()}>{checking ? <Spinner /> : <RefreshCw size={15} />}Check again</button></div>
            {claude && !claude.found && <p className="hint">The Claude desktop app isn’t enough: Claude Code is a separate, free program from Anthropic. Install opens a window that runs its installer. When it has finished, press Check again. A warning about PATH doesn’t matter here.</p>}
            <div className="field"><span className="lbl">Model for reading scripts</span>
              <Seg value={settings.model} onChange={(v) => void saveSettings({ model: v })} options={[{ value: 'default', label: 'Default' }, { value: 'sonnet', label: 'Sonnet' }, { value: 'opus', label: 'Opus' }]} />
              <p className="hint">Default lets Claude Code choose. Sonnet uses less of the plan; Opus is the most careful. If the plan’s limit is reached, MarkDock waits and carries on when it resets.</p>
            </div>
            <div className="field"><span className="lbl">Model for marking scripts</span>
              <Seg value={settings.markModel ?? 'opus'} onChange={(v) => void saveSettings({ markModel: v })} options={[{ value: 'opus', label: 'Opus' }, { value: 'sonnet', label: 'Sonnet' }]} />
              <p className="hint">For scripts you haven’t marked. Opus finds the most mistakes. Sonnet uses about half as much of the plan and misses a few more.</p>
            </div>
          </Section>

          <Section title="Library and backup" hint="Everything lives in one folder. The backup is a copy of it.">
            <Field label="Library folder"><div className="row"><input className="inp" value={settings.libraryDir} readOnly /><button type="button" className="btn" onClick={() => void pickLibrary()}>Change</button></div></Field>
            <Field label="Backup folder"><div className="row"><input className="inp" value={settings.backupDir} placeholder="No backup yet: choose a Google Drive or OneDrive folder" readOnly /><button type="button" className="btn" onClick={() => void pickBackup()}>Change</button></div></Field>
            <div className="row">
              <button type="button" className="btn" disabled={!settings.backupDir || backingUp} onClick={() => void backupNow()}>{backingUp ? <Spinner /> : <CloudUpload size={15} />}Back up now</button>
              <span className={`hint ${backup?.error ? 'red' : ''}`}>{backup?.error ? `The last backup failed: ${backup.error}` : backup?.at ? `Last backup ${timeAgo(backup.at)}. New and changed files are copied a minute after any change.` : settings.backupDir ? 'Not backed up yet.' : ''}</span>
            </div>
          </Section>

          <Section title="Scanner" hint="The Canon printer, on the same Wi-Fi as the laptop.">
            <Field label="Printer address">
              <div className="row">
                <input className="inp mono" style={{ width: 200 }} value={host} onChange={(e) => setHost(e.target.value)} onBlur={() => { if (host.trim() && host.trim() !== settings.scannerHost) void saveSettings({ scannerHost: host.trim() }) }} />
                <button type="button" className="btn" disabled={finding} onClick={() => void find()}>{finding ? <Spinner /> : <Search size={15} />}Find printer</button>
              </div>
            </Field>
            <div className="stat">
              {scanner.state === 'checking' ? <><Spinner /><span className="grow muted">Asking the printer…</span></>
                : scanner.state === 'down' ? <><Dot tone="r" /><span className="grow red">{settings.scannerHost ? `No printer answered at ${settings.scannerHost}.` : 'No printer set yet. Press Find printer.'}</span></>
                : <><Dot tone="g" /><span className="grow">The printer answered · {scanner.state === 'ok' ? 'paper in the feeder' : 'no paper in the feeder'}</span></>}
              <IconBtn icon={<RefreshCw size={15} />} tip="Check again" left onClick={checkScanner} />
            </div>
          </Section>

          <Section title="Default grade boundaries" hint="New tests start with these. Each test can change its own.">
            <Boundaries value={settings.gradeBoundaries} onChange={(b) => void saveSettings({ gradeBoundaries: b })} />
          </Section>

          <Section title="What MarkDock has learned" hint="Corrections it remembers and notes about how you mark. Sent with every script.">
            {top.length ? (
              <table className="t"><tbody>{top.map(([k, n]) => <tr key={k}><td>{k}</td><td className="faint r">{n === 1 ? 'once' : `${n} times`}</td></tr>)}</tbody></table>
            ) : <p className="hint">Nothing yet. Marks you correct teach it how you write your numbers.</p>}
            <div>
              {learning.notes.map((n, i) => (
                <div key={i} className="nrow"><span className="grow">{n}</span><IconBtn icon={<X size={14} />} tip="Remove" left onClick={() => void updateLearning((l) => ({ ...l, notes: l.notes.filter((_, j) => j !== i) }))} /></div>
              ))}
            </div>
            <div className="row">
              <input className="inp" placeholder="Add a note about how you mark" aria-label="New note" value={note} onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && note.trim()) { void updateLearning((l) => ({ ...l, notes: [...l.notes, note.trim()] })); setNote('') } }} />
              <button type="button" className="btn" disabled={!note.trim()} onClick={() => { void updateLearning((l) => ({ ...l, notes: [...l.notes, note.trim()] })); setNote('') }}>Add</button>
            </div>
          </Section>

          <Updates />

          <Section title="About" hint="MarkDock reads the marks you write and fills in your marks sheet.">
            <p className="muted">MarkDock {window.markdock.version}. Scripts are read by Claude Code under your own Claude account; scans and marks stay in your library folder.</p>
          </Section>
        </div>
      </div>

      {newLib !== null && (
        <Modal size="sm" title="Switch library folder?" onClose={() => setNewLib(null)} footer={<>
          <div className="grow" /><button type="button" className="btn ghost" onClick={() => setNewLib(null)}>Cancel</button>
          <button type="button" className="btn pri" onClick={() => { void saveSettings({ libraryDir: newLib }).then(() => toast('Library folder changed', 'ok')); setNewLib(null) }}>Switch</button>
        </>}>
          <div className="mb">
            <p>Your current library stays where it is. MarkDock opens the library in the new folder, or starts an empty one there.</p>
            <Field label="New folder"><input className="inp" value={newLib} readOnly /></Field>
          </div>
        </Modal>
      )}
    </>
  )
}
