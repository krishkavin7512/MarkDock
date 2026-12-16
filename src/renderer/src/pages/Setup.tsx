import { useEffect, useState } from 'react'
import { CheckCircle2, CircleAlert, FolderOpen, Loader2, Plus, Trash2, XCircle } from 'lucide-react'
import { DEFAULT_BOUNDARIES } from '@shared/marks'
import type { ClaudeStatus, ClassRoom, GradeBoundary } from '@shared/types'
import { cleanError, uid, useApp } from '../state'
import { Field } from '../components'
import { parseRoster, toStudents } from '../lib/roster'
import icon from '../assets/icon.png'

const STEPS = ['Welcome', 'Claude', 'Scanner', 'Folders', 'Classes', 'Grades', 'Done']

function Ok({ ok, busy, children }: { ok: boolean | null; busy?: boolean; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="check-row">
      {busy ? <Loader2 size={18} className="spin" /> : ok ? <CheckCircle2 size={18} color="var(--ok)" /> : ok === false ? <XCircle size={18} color="var(--crit)" /> : <CircleAlert size={18} color="var(--warn)" />}
      <div className="grow">{children}</div>
    </div>
  )
}

/** First-run setup: everything MarkDock needs, checked one step at a time. */
export function Setup(): React.JSX.Element {
  const { settings, saveSettings, updateLibrary, toast } = useApp()
  const [step, setStep] = useState(0)
  const [claude, setClaude] = useState<ClaudeStatus | null>(null)
  const [checking, setChecking] = useState(false)
  const [host, setHost] = useState(settings?.scannerHost ?? '192.168.1.14')
  const [scanner, setScanner] = useState<{ ok: boolean; loaded?: boolean; message?: string } | null>(null)
  const [libraryDir, setLibraryDir] = useState(settings?.libraryDir ?? '')
  const [backupDir, setBackupDir] = useState(settings?.backupDir ?? '')
  const [clouds, setClouds] = useState<{ label: string; path: string }[]>([])
  const [year, setYear] = useState(() => { const d = new Date(); const y = d.getMonth() >= 5 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${String(y + 1).slice(2)}` })
  const [classes, setClasses] = useState<{ name: string; list: string }[]>([{ name: '', list: '' }])
  const [bounds, setBounds] = useState<GradeBoundary[]>(settings?.gradeBoundaries ?? DEFAULT_BOUNDARIES)
  const [saving, setSaving] = useState(false)

  const checkClaude = async (): Promise<void> => {
    setChecking(true)
    try { setClaude(await window.markdock.claudeStatus(true)) } finally { setChecking(false) }
  }
  const checkScanner = async (h = host): Promise<void> => {
    setScanner(null)
    await saveSettings({ scannerHost: h })
    try { const s = await window.markdock.scannerStatus(); setScanner({ ok: true, loaded: s.adfLoaded }) } catch (e) { setScanner({ ok: false, message: cleanError(e) }) }
  }
  useEffect(() => {
    if (step === 1 && !claude) void checkClaude()
    if (step === 2 && !scanner) void checkScanner()
    if (step === 3) void window.markdock.cloudFolders().then(setClouds)
  }, [step])

  const finish = async (): Promise<void> => {
    setSaving(true)
    try {
      await saveSettings({ libraryDir, backupDir, gradeBoundaries: bounds })
      const yearId = uid()
      const rooms: ClassRoom[] = classes.filter((c) => c.name.trim()).map((c) => ({ id: uid(), yearId, name: c.name.trim(), students: toStudents(parseRoster(c.list)) }))
      await updateLibrary((l) => ({ ...l, years: l.years.some((y) => y.name === year) ? l.years : [...l.years, { id: yearId, name: year }], classes: [...l.classes, ...rooms] }))
      await saveSettings({ setupDone: true, currentYearId: yearId })
      toast('MarkDock is ready', 'ok')
    } catch (e) {
      toast(cleanError(e), 'crit')
    } finally { setSaving(false) }
  }

  const canNext = step !== 1 || (!checking && claude !== null)
  return (
    <div className="wizard">
      <div className="row"><img src={icon} alt="" width={40} height={40} /><div><h1 style={{ margin: 0 }}>Set up MarkDock</h1><div className="muted">About five minutes, once.</div></div></div>
      <div className="steps">{STEPS.map((s, i) => <span key={s} className={i === step ? 'on' : i < step ? 'done' : ''}>{i + 1}. {s}</span>)}</div>

      <section className="card stack">
        {step === 0 && (
          <>
            <h2>Welcome</h2>
            <p style={{ margin: 0 }}>MarkDock scans marked answer scripts on your Canon printer, reads your marks and comments with Claude, and keeps every class's marks, papers and scripts in one library.</p>
            <p className="muted" style={{ margin: 0 }}>It uses Claude Code on this laptop, signed in with your own Claude plan, so there is nothing extra to pay. Student pages are sent to Claude under your account, as when you use Claude yourself; everything else stays on this laptop.</p>
          </>
        )}

        {step === 1 && (
          <>
            <h2>Claude</h2>
            <Ok ok={claude?.found ?? null} busy={checking && !claude}>{claude?.found ? <>Claude Code found <span className="muted small">(version {claude.version?.replace(/\s*\(Claude Code\)/i, '')})</span></> : claude ? 'Claude Code is not installed on this laptop.' : 'Looking for Claude Code…'}</Ok>
            <Ok ok={claude?.signedIn ?? null} busy={checking}>
              {claude?.signedIn === true ? 'Signed in to your Claude account and answering.' : claude?.signedIn === false ? 'Not signed in. Press Sign in, finish in the browser window, then Check again.' : claude?.message ?? 'Checking the sign-in…'}
            </Ok>
            <div className="row">
              <button className="btn" disabled={checking} onClick={() => void checkClaude()}>Check again</button>
              {claude?.found && claude.signedIn === false && <button className="btn primary" onClick={() => void window.markdock.claudeSignIn()}>Sign in to Claude</button>}
              {claude && !claude.found && <button className="btn" onClick={() => window.open('https://claude.com/claude-code')}>Get Claude Code</button>}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2>Scanner</h2>
            <Field label="Printer address"><input className="input" value={host} onChange={(e) => setHost(e.target.value)} /></Field>
            <Ok ok={scanner?.ok ?? null} busy={!scanner}>{scanner?.ok ? `Scanner found.${scanner.loaded ? ' Pages are in the feeder.' : ''}` : scanner ? `Can't reach the scanner: ${scanner.message}` : 'Checking the scanner…'}</Ok>
            <div className="row">
              <button className="btn" onClick={() => void checkScanner()}>Check again</button>
              <button className="btn" onClick={() => void window.markdock.discoverScanners().then((f) => { if (f[0]) { setHost(f[0].host); void checkScanner(f[0].host) } else toast('No printer found on this network', 'warn') })}>Find printer</button>
            </div>
            <p className="muted small" style={{ margin: 0 }}>You can also import scanned PDFs without the scanner.</p>
          </>
        )}

        {step === 3 && (
          <>
            <h2>Folders</h2>
            <Field label="Library: where marks, papers and scripts are kept">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input className="input" value={libraryDir} readOnly />
                <button className="btn icon" onClick={async () => { const f = await window.markdock.pickFolder(libraryDir); if (f) setLibraryDir(f) }}><FolderOpen size={16} /></button>
              </div>
            </Field>
            <Field label="Backup: a Google Drive or OneDrive folder, so nothing is lost if the laptop breaks">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input className="input" value={backupDir} placeholder="No backup yet" readOnly />
                <button className="btn icon" onClick={async () => { const f = await window.markdock.pickFolder(backupDir || undefined); if (f) setBackupDir(f) }}><FolderOpen size={16} /></button>
              </div>
            </Field>
            {clouds.length > 0 && <div className="row">{clouds.map((c) => <button key={c.path} className={`chip ${backupDir === c.path ? 'on' : ''}`} onClick={() => setBackupDir(c.path)}>Use {c.label}</button>)}</div>}
          </>
        )}

        {step === 4 && (
          <>
            <h2>Year and classes</h2>
            <Field label="Academic year"><input className="input" value={year} onChange={(e) => setYear(e.target.value)} style={{ maxWidth: 200 }} /></Field>
            {classes.map((c, i) => (
              <div key={i} className="card flat stack" style={{ padding: 12 }}>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input className="input" placeholder="Class, e.g. Grade 10 A" value={c.name} onChange={(e) => setClasses((cs) => cs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  {classes.length > 1 && <button className="btn ghost icon" onClick={() => setClasses((cs) => cs.filter((_, j) => j !== i))}><Trash2 size={15} /></button>}
                </div>
                <textarea className="input" rows={4} placeholder="Paste the class list: one student per line, with roll numbers if you have them (from Excel works too). You can also add students later, or from a photo of the register." value={c.list} onChange={(e) => setClasses((cs) => cs.map((x, j) => (j === i ? { ...x, list: e.target.value } : x)))} />
                {c.list.trim() && <span className="small muted">{parseRoster(c.list).length} students</span>}
              </div>
            ))}
            <button className="btn" onClick={() => setClasses((cs) => [...cs, { name: '', list: '' }])}><Plus size={15} />Add a class</button>
          </>
        )}

        {step === 5 && (
          <>
            <h2>Grade boundaries</h2>
            <p className="muted small" style={{ margin: 0 }}>The lowest percentage for each grade. You can change these any time, and per test later.</p>
            <table className="table" style={{ maxWidth: 320 }}>
              <thead><tr><th>Grade</th><th>From %</th><th /></tr></thead>
              <tbody>
                {bounds.map((b, i) => (
                  <tr key={i}>
                    <td><input className="input" value={b.grade} onChange={(e) => setBounds((bs) => bs.map((x, j) => (j === i ? { ...x, grade: e.target.value } : x)))} /></td>
                    <td><input className="input" type="number" value={b.min} onChange={(e) => setBounds((bs) => bs.map((x, j) => (j === i ? { ...x, min: Number(e.target.value) } : x)))} /></td>
                    <td><button className="btn ghost icon" onClick={() => setBounds((bs) => bs.filter((_, j) => j !== i))}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => setBounds((bs) => [...bs, { grade: '', min: 0 }])}><Plus size={15} />Add grade</button>
          </>
        )}

        {step === 6 && (
          <>
            <h2>All set</h2>
            <p style={{ margin: 0 }}>Next: open a class in the Library, create a test, add its question paper and mark scheme, then scan the marked scripts. MarkDock reads them and fills the marks sheet as it goes.</p>
          </>
        )}
      </section>

      <div className="row" style={{ justifyContent: 'space-between' }}>
        <button className="btn" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>Back</button>
        {step < STEPS.length - 1
          ? <button className="btn primary" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>{step === 1 && claude?.signedIn !== true ? 'Continue anyway' : 'Next'}</button>
          : <button className="btn primary" disabled={saving} onClick={() => void finish()}>{saving ? <Loader2 size={16} className="spin" /> : null}Start using MarkDock</button>}
      </div>
    </div>
  )
}
