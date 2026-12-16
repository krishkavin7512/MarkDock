import { useEffect, useState } from 'react'
import { CheckCircle2, CloudUpload, FolderOpen, Loader2, Trash2, XCircle } from 'lucide-react'
import type { ClaudeStatus } from '@shared/types'
import { cleanError, useApp } from '../state'
import { Field, Seg, timeAgo } from '../components'

export function SettingsPage(): React.JSX.Element {
  const { settings, saveSettings, learning, updateLearning, toast } = useApp()
  const [claude, setClaude] = useState<ClaudeStatus | null>(null)
  const [checking, setChecking] = useState(false)
  const [backup, setBackup] = useState<{ at: number; error?: string } | null>(null)
  const [backingUp, setBackingUp] = useState(false)
  const [note, setNote] = useState('')
  useEffect(() => {
    void window.markdock.lastBackup().then((at) => setBackup(at ? { at } : null))
    return window.markdock.on('backup', setBackup)
  }, [])
  if (!settings) return <div className="page" />

  const check = async (): Promise<void> => { setChecking(true); try { setClaude(await window.markdock.claudeStatus(true)) } finally { setChecking(false) } }
  const pick = async (key: 'libraryDir' | 'backupDir'): Promise<void> => {
    const f = await window.markdock.pickFolder(settings[key] || undefined)
    if (!f) return
    if (key === 'libraryDir' && !confirm('Switch to the library in this folder? Your current library stays where it is; MarkDock opens (or starts) the one in the new folder.')) return
    await saveSettings({ [key]: f })
    toast(key === 'libraryDir' ? 'Library folder changed' : 'Backup folder set', 'ok')
  }

  return (
    <div className="page">
      <div className="page-head"><div><h1>Settings</h1></div></div>
      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        <section className="card stack">
          <h2>Claude</h2>
          {claude && (
            <div className="check-row">
              {claude.signedIn ? <CheckCircle2 size={18} color="var(--ok)" /> : <XCircle size={18} color="var(--crit)" />}
              <div className="grow">{!claude.found ? 'Claude Code is not installed.' : claude.signedIn ? `Signed in and answering (${claude.version}).` : claude.message ?? 'Not signed in.'}</div>
            </div>
          )}
          <div className="row">
            <button className="btn" disabled={checking} onClick={() => void check()}>{checking ? <Loader2 size={15} className="spin" /> : null}Check Claude</button>
            <button className="btn" onClick={() => void window.markdock.claudeSignIn()}>Sign in again</button>
          </div>
          <Field label="Model for reading scripts">
            <Seg value={settings.model} onChange={(v) => void saveSettings({ model: v })} options={[{ value: 'default', label: 'Your Claude default' }, { value: 'sonnet', label: 'Sonnet: faster, uses less' }, { value: 'opus', label: 'Opus: most careful' }]} />
          </Field>
          <p className="muted small" style={{ margin: 0 }}>Reading uses your Claude plan's usage. If you reach your limit, MarkDock waits and carries on when it resets.</p>
        </section>

        <section className="card stack">
          <h2>Library and backup</h2>
          <Field label="Library folder">
            <div className="row" style={{ flexWrap: 'nowrap' }}><input className="input" value={settings.libraryDir} readOnly /><button className="btn icon" onClick={() => void pick('libraryDir')}><FolderOpen size={16} /></button></div>
          </Field>
          <Field label="Backup folder (Google Drive or OneDrive)">
            <div className="row" style={{ flexWrap: 'nowrap' }}><input className="input" value={settings.backupDir} placeholder="No backup" readOnly /><button className="btn icon" onClick={() => void pick('backupDir')}><FolderOpen size={16} /></button></div>
          </Field>
          <div className="row">
            <button className="btn" disabled={!settings.backupDir || backingUp} onClick={async () => { setBackingUp(true); try { const n = await window.markdock.backupNow(); toast(n ? `Backed up ${n} file${n === 1 ? '' : 's'}` : 'Backup is up to date', 'ok') } catch (e) { toast(cleanError(e), 'crit') } finally { setBackingUp(false) } }}>{backingUp ? <Loader2 size={15} className="spin" /> : <CloudUpload size={15} />}Back up now</button>
            <span className="small muted">{backup?.error ? `Last backup failed: ${backup.error}` : backup?.at ? `Last backup ${timeAgo(backup.at)}` : settings.backupDir ? 'Not backed up yet' : ''}</span>
          </div>
        </section>

        <section className="card stack">
          <h2>Scanner</h2>
          <Field label="Printer address"><input className="input" defaultValue={settings.scannerHost} onBlur={(e) => { if (e.target.value.trim() && e.target.value !== settings.scannerHost) void saveSettings({ scannerHost: e.target.value.trim() }) }} /></Field>
          <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => void window.markdock.discoverScanners().then((f) => { if (f[0]) { void saveSettings({ scannerHost: f[0].host }); toast(`Found ${f[0].name}`, 'ok') } else toast('No printer found on this network', 'warn') })}>Find printer</button>
        </section>

        <section className="card stack">
          <h2>What MarkDock has learned</h2>
          <p className="muted small" style={{ margin: 0 }}>{learning.corrections.length} correction{learning.corrections.length === 1 ? '' : 's'} so far. Marks you fix teach it how you write your numbers; names you match teach it how students write theirs.</p>
          <Field label="Notes for reading your marking">
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input" placeholder="e.g. I write the question total in a circle at the end of each answer" value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="btn" disabled={!note.trim()} onClick={() => { void updateLearning((l) => ({ ...l, notes: [...l.notes, note.trim()] })); setNote('') }}>Add</button>
            </div>
          </Field>
          {learning.notes.map((n, i) => (
            <div key={i} className="check-row"><div className="grow small">{n}</div><button className="btn ghost icon" onClick={() => void updateLearning((l) => ({ ...l, notes: l.notes.filter((_, j) => j !== i) }))}><Trash2 size={14} /></button></div>
          ))}
        </section>
      </div>
    </div>
  )
}
