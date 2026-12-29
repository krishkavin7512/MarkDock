import { useEffect, useState } from 'react'
import { Check, Cloud, Download, Folder, Pencil, Plus, RefreshCw, Search, Users, X } from 'lucide-react'
import { DEFAULT_BOUNDARIES } from '@shared/marks'
import { addYearAndClasses } from '@shared/years'
import type { ClaudeStatus, GradeBoundary } from '@shared/types'
import { cleanError, uid, useApp } from '../state'
import { Boundaries, Dot, Field, IconBtn, plural, Spinner } from '../components'
import { parseRoster, toStudents } from '../lib/roster'

const STEPS = ['Welcome', 'Claude', 'Scanner', 'Folders', 'Classes', 'Grades', 'Done']

const Stat = ({ tone, children, action }: { tone: 'g' | 'a' | 'r' | 'spin'; children: React.ReactNode; action?: React.ReactNode }): React.JSX.Element => (
  <div className="stat">{tone === 'spin' ? <Spinner /> : <Dot tone={tone} />}<span className="grow">{children}</span>{action}</div>
)

/** First start: everything MarkDock needs, one step at a time, about five minutes. */
export function Setup(): React.JSX.Element {
  const { settings, saveSettings, updateLibrary, toast } = useApp()
  const [step, setStep] = useState(0)
  const [claude, setClaude] = useState<ClaudeStatus | null>(null)
  const [checking, setChecking] = useState(false)
  const [installing, setInstalling] = useState(false) // the installer's window has been opened: two at once clash
  const [host, setHost] = useState(settings?.scannerHost ?? '')
  const [scanner, setScanner] = useState<{ ok: boolean; loaded?: boolean; message?: string } | null>(null)
  const [finding, setFinding] = useState(false)
  const [libraryDir, setLibraryDir] = useState(settings?.libraryDir ?? '')
  const [backupDir, setBackupDir] = useState(settings?.backupDir ?? '')
  const [clouds, setClouds] = useState<{ label: string; path: string }[]>([])
  const [year, setYear] = useState(() => { const d = new Date(); const y = d.getMonth() >= 5 ? d.getFullYear() : d.getFullYear() - 1; return `${y}–${String(y + 1).slice(2)}` })
  const [classes, setClasses] = useState<{ name: string; list: string }[]>([])
  const [draft, setDraft] = useState({ name: '', list: '' })
  const [bounds, setBounds] = useState<GradeBoundary[]>(settings?.gradeBoundaries ?? DEFAULT_BOUNDARIES)
  const [saving, setSaving] = useState(false)

  const checkClaude = async (): Promise<void> => {
    setChecking(true); setInstalling(false)
    try { setClaude(await window.markdock.claudeStatus(true)) } finally { setChecking(false) }
  }
  const checkScanner = async (h = host): Promise<void> => {
    setScanner(null)
    await saveSettings({ scannerHost: h })
    try { const s = await window.markdock.scannerStatus(); setScanner({ ok: true, loaded: s.adfLoaded }) } catch (e) { setScanner({ ok: false, message: cleanError(e) }) }
  }
  const find = async (): Promise<void> => {
    setFinding(true)
    try { const f = await window.markdock.discoverScanners(); if (f[0]) { setHost(f[0].host); await checkScanner(f[0].host) } else { toast('No printer found on this Wi-Fi.', 'warn', { sub: 'Is it switched on?' }); if (!host.trim()) setScanner({ ok: false }) } } finally { setFinding(false) }
  }
  useEffect(() => {
    if (step === 1 && !claude) void checkClaude()
    if (step === 2 && !scanner) void (host.trim() ? checkScanner() : find())
    if (step === 3) void window.markdock.cloudFolders().then(setClouds)
  }, [step])

  const allClasses = [...classes, ...(draft.name.trim() ? [draft] : [])]
  const students = allClasses.reduce((n, c) => n + parseRoster(c.list).length, 0)

  const finish = async (): Promise<void> => {
    setSaving(true)
    try {
      await saveSettings({ libraryDir, backupDir, gradeBoundaries: bounds })
      // Setup can run again on a library that is already in use: read it first, and add to it.
      const rooms = allClasses.filter((c) => c.name.trim()).map((c) => ({ name: c.name.trim(), students: toStudents(parseRoster(c.list)) }))
      const next = addYearAndClasses(await window.markdock.library(), year.trim() || 'This year', rooms, uid)
      await updateLibrary(() => next.library)
      await saveSettings({ setupDone: true, currentYearId: next.yearId, lastView: next.firstClassId ? { kind: 'class', id: next.firstClassId } : undefined })
      toast('MarkDock is ready', 'ok')
    } catch (e) {
      toast(cleanError(e), 'crit')
    } finally { setSaving(false) }
  }

  let body: React.JSX.Element
  if (step === 0) {
    body = <>
      <h2>Set up MarkDock</h2>
      <p>MarkDock reads the marks and comments you write on answer scripts, works out the totals and fills in your marks sheet. Setting up takes about five minutes.</p>
      <ul><li>Claude Code, signed in with your Claude plan</li><li>The Canon printer, switched on</li><li>Your class lists (from Excel, a document, or a photo of the register)</li></ul>
      <p className="hint">Student pages are sent to Claude under your own account, as when you use Claude yourself. Everything else stays on this laptop.</p>
    </>
  } else if (step === 1) {
    body = <>
      <h2>Claude</h2>
      <p>MarkDock uses Claude Code on this laptop to read the scripts.</p>
      {checking || !claude ? <Stat tone="spin">Looking for Claude Code…</Stat>
        : !claude.found ? <>
          <Stat tone="r"><span className="red">Claude Code isn’t installed on this laptop.</span></Stat>
          <p className="hint">The Claude desktop app isn’t enough: Claude Code is a separate, free program from Anthropic.</p>
          <ol><li>Press Install Claude Code. A window opens and Anthropic’s installer runs in it.</li><li>When it has finished, close that window and press Check again. A warning about PATH doesn’t matter here.</li></ol>
          <div className="row"><button type="button" className="btn pri" disabled={installing} onClick={() => { setInstalling(true); void window.markdock.claudeInstall() }}><Download size={15} />Install Claude Code</button><button type="button" className="btn" onClick={() => void checkClaude()}><RefreshCw size={15} />Check again</button></div>
        </>
        : !claude.signedIn ? <>
          <Stat tone="a">{claude.signedIn === false ? <>Claude Code {claude.version} is installed but <span className="amb">signed out</span>.</> : <>Claude Code {claude.version} is installed but <span className="amb">didn’t answer</span>.</>}</Stat>
          <p className="hint">{claude.signedIn === false ? '' : 'Is the laptop connected to the internet? Press Check again. If that doesn’t help, sign in again. '}A window opens for you to sign in with your Claude account. MarkDock never sees your password.</p>
          <div className="row"><button type="button" className="btn pri" onClick={() => void window.markdock.claudeSignIn()}>Sign in to Claude</button><button type="button" className="btn" onClick={() => void checkClaude()}><RefreshCw size={15} />Check again</button></div>
        </>
        : <Stat tone="g">Claude Code {claude.version} · signed in with your Claude plan</Stat>}
    </>
  } else if (step === 2) {
    body = <>
      <h2>Scanner</h2>
      <p>MarkDock scans straight from the printer’s document feeder.</p>
      <Field label="Printer address">
        <div className="row">
          <input className="inp mono" style={{ width: 200 }} value={host} onChange={(e) => setHost(e.target.value)} onBlur={() => { if (host.trim() && host.trim() !== settings?.scannerHost) void checkScanner(host.trim()) }} />
          <button type="button" className="btn" disabled={finding} onClick={() => void find()}>{finding ? <Spinner /> : <Search size={15} />}Find printer</button>
        </div>
      </Field>
      {!scanner ? <Stat tone="spin">Asking the printer…</Stat>
        : scanner.ok ? <Stat tone="g">The printer answered{scanner.loaded ? ' · paper in the feeder' : ''}</Stat>
        : <>
          <Stat tone="r" action={<button type="button" className="btn" onClick={() => void (host.trim() ? checkScanner() : find())}><RefreshCw size={15} />Check again</button>}><span className="red">{host.trim() ? `No printer answered at ${host}.` : 'No printer found yet.'}</span></Stat>
          <ul><li>Is the printer switched on?</li><li>Are the printer and laptop on the same Wi-Fi?</li><li>Press Find printer to search the network for it.</li><li>Still nothing? Type the IPv4 address shown in the printer’s own network settings.</li></ul>
        </>}
      <p className="hint">You can also import scanned PDFs without the scanner.</p>
    </>
  } else if (step === 3) {
    body = <>
      <h2>Folders</h2>
      <Field label="Library: where marks, papers and scripts are kept">
        <div className="row"><input className="inp" value={libraryDir} readOnly /><button type="button" className="btn" onClick={async () => { const f = await window.markdock.pickFolder(libraryDir); if (f) setLibraryDir(f) }}>Change</button></div>
      </Field>
      <div className="field"><span className="lbl">Backup: a Google Drive or OneDrive folder, so nothing is lost if the laptop breaks</span>
        <div className="chips">
          {clouds.map((c) => <button type="button" key={c.path} className={`chip ${backupDir === c.path ? 'on' : ''}`} onClick={() => setBackupDir(c.path)}><Cloud size={15} />{c.label}</button>)}
          <button type="button" className={`chip ${backupDir && !clouds.some((c) => c.path === backupDir) ? 'on' : ''}`} onClick={async () => { const f = await window.markdock.pickFolder(backupDir || undefined); if (f) setBackupDir(f) }}><Folder size={15} />Choose…</button>
        </div>
        <input className="inp" value={backupDir} placeholder="No backup yet" readOnly />
      </div>
    </>
  } else if (step === 4) {
    const found = parseRoster(draft.list).length
    body = <>
      <h2>Year and classes</h2>
      <Field label="Academic year" style={{ width: 200 }}><input className="inp" value={year} onChange={(e) => setYear(e.target.value)} /></Field>
      {classes.map((c, i) => (
        <div key={i} className="stat"><Users size={15} /><span className="grow">{c.name}</span><span className="muted">{plural(parseRoster(c.list).length, 'student')}</span>
          <IconBtn icon={<Pencil size={15} />} tip="Edit" left onClick={() => { setDraft(c); setClasses(classes.filter((_, j) => j !== i)) }} />
          <IconBtn icon={<X size={15} />} tip="Remove" left onClick={() => setClasses(classes.filter((_, j) => j !== i))} />
        </div>
      ))}
      <div className="field"><span className="lbl">Add a class</span>
        <input className="inp" placeholder="e.g. Grade 10 A" aria-label="Class name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        <textarea className="inp" rows={5} aria-label="Students" placeholder={'Paste the class list: one student per line, with roll numbers if you have them.\n1  Anika Ravi\n2  Arjun A R'} value={draft.list} onChange={(e) => setDraft({ ...draft, list: e.target.value })} />
        <p className="hint">{found ? `Found ${plural(found, 'student')}.` : 'You can also add students later, or read them from a photo of the register.'}</p>
      </div>
      <div><button type="button" className="btn" disabled={!draft.name.trim()} onClick={() => { setClasses([...classes, draft]); setDraft({ name: '', list: '' }) }}><Plus size={15} />Add class</button></div>
    </>
  } else if (step === 5) {
    body = <>
      <h2>Grade boundaries</h2>
      <p>The lowest percentage for each grade. Every new test starts with these, and each test can change its own.</p>
      <Boundaries value={bounds} onChange={setBounds} />
    </>
  } else {
    body = <>
      <h2>MarkDock is ready</h2>
      <p>Next, create your first test with its question paper and mark scheme, then scan the marked scripts.</p>
      <Stat tone={claude?.signedIn ? 'g' : 'a'}>{claude?.signedIn ? 'Claude Code signed in' : claude?.found && claude.signedIn === null ? 'Claude Code didn’t answer: check it in Settings' : 'Claude Code not signed in yet: sign in from Settings'}</Stat>
      <Stat tone={scanner?.ok ? 'g' : 'a'}>{scanner?.ok ? 'Scanner found' : 'Scanner not found yet: you can import scanned PDFs meanwhile'}</Stat>
      <Stat tone={backupDir ? 'g' : 'a'}>{backupDir ? `Backup to ${clouds.find((c) => c.path === backupDir)?.label ?? backupDir}` : 'No backup folder yet'}</Stat>
      <Stat tone={allClasses.length ? 'g' : 'a'}>{allClasses.length ? `${plural(allClasses.length, 'class', 'classes')}, ${plural(students, 'student')}` : 'No classes yet: add them from the sidebar'}</Stat>
    </>
  }

  const next = step === 1 && claude?.signedIn !== true ? 'Continue anyway' : step === 2 && !scanner?.ok ? 'Skip for now' : step === 0 ? 'Start' : 'Continue'
  return (
    <div className="setup">
      <div className="rail">
        {STEPS.map((s, i) => (
          <span key={s} style={{ display: 'contents' }}>
            {i > 0 && <b />}
            <span className={i === step ? 'on' : i < step ? 'done' : ''}><i>{i < step ? <Check size={11} /> : i + 1}</i>{s}</span>
          </span>
        ))}
      </div>
      <div className="card">
        <div className="cb">{body}</div>
        <div className="cf">
          <div>{step > 0 && <button type="button" className="btn ghost" onClick={() => setStep(step - 1)}>Back</button>}</div>
          {step < STEPS.length - 1
            ? <button type="button" className={`btn ${next === 'Continue anyway' || next === 'Skip for now' ? '' : 'pri'}`} disabled={step === 1 && checking} onClick={() => setStep(step + 1)}>{next}</button>
            : <button type="button" className="btn pri" disabled={saving} onClick={() => void finish()}>{saving ? <Spinner /> : null}Start using MarkDock</button>}
        </div>
      </div>
    </div>
  )
}
