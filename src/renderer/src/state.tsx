import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { afterRestart } from '@shared/correcting'
import type { ClassRoom, LastView, Learning, Library, QueueState, Script, Settings, StoredFile, Test, TestStructure, TestTab, Year } from '@shared/types'

/** Where she is. The sidebar is the whole navigation (docs/REDESIGN.md D2). */
export type View =
  | { kind: 'class'; id: string; tab?: 'tests' | 'students' }
  | { kind: 'test'; id: string; tab?: TestTab; scriptId?: string; key?: string }
  | { kind: 'needs' }
  | { kind: 'settings' }
  | { kind: 'none' }

export interface Toast { id: number; text: string; sub?: string; tone?: 'ok' | 'warn' | 'crit'; action?: { label: string; run: () => void } }
export interface AskOpts { title: string; body: ReactNode; confirm: string; danger?: boolean }
export interface NewTestOpts {
  classId?: string
  editTestId?: string
  /** The window as the tutorial shows it: at one step, filled in, reading and storing nothing. */
  sample?: { id: string; step: number; name: string; date: string; papers: Record<'questionPaper' | 'markScheme' | 'insert', (StoredFile & { name: string }) | null>; draft: TestStructure }
}

export interface AppState {
  settings: Settings | null
  saveSettings: (patch: Partial<Settings>) => Promise<void>
  library: Library
  updateLibrary: (fn: (l: Library) => Library) => Promise<Library>
  learning: Learning
  updateLearning: (fn: (l: Learning) => Learning) => Promise<void>
  scripts: Record<string, Script[]>
  loadScripts: (testId: string) => Promise<Script[]>
  updateScripts: (testId: string, fn: (s: Script[]) => Script[]) => Promise<Script[]>
  queue: QueueState
  view: View
  go: (v: View) => void
  /** The year she is looking at, and its classes. */
  year: Year | undefined
  classes: ClassRoom[]
  toasts: Toast[]
  toast: (text: string, tone?: Toast['tone'], more?: { sub?: string; action?: Toast['action'] }) => void
  dismissToast: (id: number) => void
  /** A confirmation pop-up; resolves true when she presses the confirm button. */
  ask: (o: AskOpts) => Promise<boolean>
  asking: (AskOpts & { resolve: (ok: boolean) => void }) | null
  newTest: NewTestOpts | null
  openNewTest: (o: NewTestOpts | null) => void
  /** Files every script PDF of a test under Scripts\<Year>\<Class>\<Test>\<Student>.pdf. */
  syncPdfs: (testId: string) => Promise<void>
  /** Writes the corrected copy of a script Claude marked, and files it under the student's name. False if it couldn't be written. */
  writeCorrected: (testId: string, scriptId: string) => Promise<boolean>
  /** The same, a moment after the last change, so typing a remark doesn't write it at every key. */
  touchCorrected: (testId: string, scriptId: string) => void
  deleteTest: (testId: string) => Promise<void>
  deleteClass: (classId: string) => Promise<void>
  /** Tests whose question paper Claude is reading right now. */
  paperReading: Record<string, boolean>
  setPaperReading: (testId: string, on: boolean) => void
  /** The tutorial is open over the app. */
  tutorial: boolean
  setTutorial: (on: boolean) => void
  /** Inside the tutorial: made-up data, and nothing is saved, scanned or sent. */
  sample?: boolean
}

export const AppCtx = createContext<AppState | null>(null)
const EMPTY_LIB: Library = { version: 1, years: [], classes: [], tests: [] }

export function currentYear(lib: Library, s: Settings | null): Year | undefined {
  return lib.years.find((y) => y.id === s?.currentYearId) ?? lib.years.at(-1)
}

/** The view to open on: where she was last if it still exists, else the first class of the year. */
function startView(lib: Library, s: Settings): View {
  const lv = s.lastView
  if (lv?.kind === 'test' && lib.tests.some((t) => t.id === lv.id)) return { kind: 'test', id: lv.id!, tab: lv.tab }
  if (lv?.kind === 'class' && lib.classes.some((c) => c.id === lv.id)) return { kind: 'class', id: lv.id! }
  if (lv?.kind === 'needs') return { kind: 'needs' }
  if (lv?.kind === 'settings') return { kind: 'settings' }
  const yr = currentYear(lib, s)
  const c = lib.classes.find((x) => x.yearId === yr?.id)
  return c ? { kind: 'class', id: c.id } : { kind: 'none' }
}

/** The file name a script's PDF gets: the student, or "Unknown student (ab12)". */
export function pdfName(sc: Script, cls: ClassRoom): string {
  return cls.students.find((s) => s.id === sc.studentId)?.name ?? `Unknown student (${sc.id.slice(0, 4)})`
}

export function AppProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [library, setLibrary] = useState<Library>(EMPTY_LIB)
  const [learning, setLearning] = useState<Learning>({ corrections: [], notes: [] })
  const [scripts, setScripts] = useState<Record<string, Script[]>>({})
  const [queue, setQueue] = useState<QueueState>({ running: false, pausedUntil: null, pauseReason: null, pending: 0, current: null })
  const [view, setView] = useState<View>({ kind: 'none' })
  const [toasts, setToasts] = useState<Toast[]>([])
  const [asking, setAsking] = useState<AppState['asking']>(null)
  const [newTest, openNewTest] = useState<NewTestOpts | null>(null)
  const [paperReading, setReading] = useState<Record<string, boolean>>({})
  const [tutorial, setTutorial] = useState(false)
  // Latest copies for updates that chain (a scan saves many scripts in a row).
  const libRef = useRef(library), scriptsRef = useRef(scripts), learnRef = useRef(learning), viewRef = useRef(view), setRef = useRef(settings)
  libRef.current = library; scriptsRef.current = scripts; learnRef.current = learning; viewRef.current = view; setRef.current = settings

  const loadAll = async (s: Settings): Promise<void> => {
    const [lib, learned] = await Promise.all([window.markdock.library(), window.markdock.learning()])
    // All at once: a library shown before its view would open the first class and remember that instead.
    setLibrary(lib); libRef.current = lib
    setLearning(learned)
    setScripts({}); scriptsRef.current = {}
    setView(startView(lib, s))
  }

  useEffect(() => {
    void (async () => {
      const s = await window.markdock.settings()
      setSettings(s)
      if (s.setupDone) await loadAll(s)
      setQueue(await window.markdock.queueState())
    })()
    return window.markdock.on('queue', setQueue)
  }, [])

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const toast = useCallback<AppState['toast']>((text, tone, more) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t.slice(-3), { id, text, tone, ...more }])
    // Errors stay until she clicks them; the rest go after a few seconds.
    if (tone !== 'crit') setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), more?.action ? 7000 : 4000)
  }, [])

  const saveSettings = useCallback(async (patch: Partial<Settings>) => {
    const s = await window.markdock.saveSettings(patch)
    setSettings(s); setRef.current = s
    if (patch.libraryDir || patch.setupDone) await loadAll(s)
  }, [])

  const go = useCallback((v: View) => {
    setView(v)
    if (v.kind === 'none') return
    const lv: LastView = v.kind === 'class' ? { kind: 'class', id: v.id } : v.kind === 'test' ? { kind: 'test', id: v.id, tab: v.tab } : { kind: v.kind }
    if (JSON.stringify(lv) !== JSON.stringify(setRef.current?.lastView)) void saveSettings({ lastView: lv })
  }, [saveSettings])

  const updateLibrary = useCallback(async (fn: (l: Library) => Library) => {
    const next = fn(libRef.current)
    libRef.current = next
    setLibrary(next)
    await window.markdock.saveLibrary(next)
    return next
  }, [])

  const updateLearning = useCallback(async (fn: (l: Learning) => Learning) => {
    const next = fn(learnRef.current)
    learnRef.current = next
    setLearning(next)
    await window.markdock.saveLearning(next)
  }, [])

  const loadScripts = useCallback(async (testId: string) => {
    if (scriptsRef.current[testId]) return scriptsRef.current[testId]
    const list = afterRestart(await window.markdock.scripts(testId))
    if (scriptsRef.current[testId]) return scriptsRef.current[testId] // changed while this was loading
    scriptsRef.current = { ...scriptsRef.current, [testId]: list }
    setScripts(scriptsRef.current)
    return list
  }, [])

  const updateScripts = useCallback(async (testId: string, fn: (s: Script[]) => Script[]) => {
    const current = scriptsRef.current[testId] ?? (await loadScripts(testId))
    const next = fn(current)
    scriptsRef.current = { ...scriptsRef.current, [testId]: next }
    setScripts(scriptsRef.current)
    await window.markdock.saveScripts(testId, next)
    return next
  }, [loadScripts])

  const ask = useCallback((o: AskOpts) => new Promise<boolean>((resolve) => {
    setAsking({ ...o, resolve: (ok) => { setAsking(null); resolve(ok) } })
  }), [])

  // One PDF move at a time, so two quick changes can't trip over each other.
  const pdfChain = useRef<Promise<void>>(Promise.resolve())
  const fileAll = useCallback(async (testId: string): Promise<void> => {
      const lib = libRef.current
      const t = lib.tests.find((x) => x.id === testId), c = lib.classes.find((x) => x.id === t?.classId)
      if (!t || !c) return
      const list = scriptsRef.current[testId] ?? (await window.markdock.scripts(testId))
      for (const field of ['pdf', 'correctedPdf'] as const) {
        const items = list.filter((s) => s[field]).map((s) => ({ id: s.id, from: s[field]!, name: pdfName(s, c) }))
        if (!items.length) continue
        const placed = await window.markdock.placePdfs(testId, items, field === 'correctedPdf' ? 'Corrected' : undefined)
        if (list.some((s) => placed[s.id] && placed[s.id] !== s[field])) {
          await updateScripts(testId, (all) => all.map((s) => (placed[s.id] && placed[s.id] !== s[field] ? { ...s, [field]: placed[s.id] } : s)))
        }
      }
  }, [updateScripts])

  const syncPdfs = useCallback((testId: string) => {
    const run = pdfChain.current.then(() => fileAll(testId)).catch((e) => console.error('Filing the PDFs failed', e))
    pdfChain.current = run
    return run
  }, [fileAll])

  const writeCorrected = useCallback((testId: string, scriptId: string): Promise<boolean> => {
    clearTimeout(touched.current[scriptId])
    const run = pdfChain.current.then(async () => {
      const lib = libRef.current
      const t = lib.tests.find((x) => x.id === testId), c = lib.classes.find((x) => x.id === t?.classId)
      const sc = (scriptsRef.current[testId] ?? (await window.markdock.scripts(testId))).find((s) => s.id === scriptId)
      if (!t || !c || !sc?.byClaude) return false
      const out = sc.correctedPdf ?? `corrected/${sc.id}.pdf`
      await window.markdock.buildCorrected(testId, out, sc, pdfName(sc, c))
      if (!sc.correctedPdf) await updateScripts(testId, (all) => all.map((s) => (s.id === scriptId ? { ...s, correctedPdf: out } : s)))
      await fileAll(testId)
      return true
    }).catch((e) => {
      console.error('Writing the corrected copy failed', e)
      toast('The corrected PDF couldn’t be updated.', 'warn', { sub: /EBUSY|EPERM|EACCES/.test(String(e)) ? 'It’s open in another program. Close it there, then press Corrected PDF.' : cleanError(e) })
      return false
    })
    pdfChain.current = run.then(() => undefined)
    return run
  }, [fileAll, updateScripts, toast])

  const touched = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const touchCorrected = useCallback((testId: string, scriptId: string): void => {
    clearTimeout(touched.current[scriptId])
    touched.current[scriptId] = setTimeout(() => void writeCorrected(testId, scriptId), 1500)
  }, [writeCorrected])

  const forget = (testIds: string[]): void => {
    const next = { ...scriptsRef.current }
    for (const id of testIds) delete next[id]
    scriptsRef.current = next
    setScripts(next)
  }

  const firstClassView = (lib: Library): View => {
    const yr = currentYear(lib, setRef.current)
    const c = lib.classes.find((x) => x.yearId === yr?.id)
    return c ? { kind: 'class', id: c.id } : { kind: 'none' }
  }

  const deleteTest = useCallback(async (testId: string) => {
    const t: Test | undefined = libRef.current.tests.find((x) => x.id === testId)
    if (!t) return
    await window.markdock.deleteTest(testId)
    await updateLibrary((l) => ({ ...l, tests: l.tests.filter((x) => x.id !== testId) }))
    forget([testId])
    const v = viewRef.current
    if (v.kind === 'test' && v.id === testId) go({ kind: 'class', id: t.classId })
  }, [go, updateLibrary])

  const deleteClass = useCallback(async (classId: string) => {
    const tests = libRef.current.tests.filter((t) => t.classId === classId)
    for (const t of tests) await window.markdock.deleteTest(t.id)
    const lib = await updateLibrary((l) => ({ ...l, classes: l.classes.filter((c) => c.id !== classId), tests: l.tests.filter((t) => t.classId !== classId) }))
    forget(tests.map((t) => t.id))
    const v = viewRef.current
    if ((v.kind === 'class' && v.id === classId) || (v.kind === 'test' && tests.some((t) => t.id === v.id))) go(firstClassView(lib))
  }, [go, updateLibrary])

  const setPaperReading = useCallback((testId: string, on: boolean) => setReading((r) => ({ ...r, [testId]: on })), [])

  const year = currentYear(library, settings)
  const classes = useMemo(() => library.classes.filter((c) => c.yearId === year?.id), [library.classes, year?.id])

  return (
    <AppCtx.Provider value={{
      settings, saveSettings, library, updateLibrary, learning, updateLearning, scripts, loadScripts, updateScripts, queue,
      view, go, year, classes, toasts, toast, dismissToast, ask, asking, newTest, openNewTest, syncPdfs, writeCorrected, touchCorrected, deleteTest, deleteClass,
      paperReading, setPaperReading, tutorial, setTutorial
    }}>
      {children}
    </AppCtx.Provider>
  )
}

export function useApp(): AppState {
  const c = useContext(AppCtx)
  if (!c) throw new Error('useApp outside provider')
  return c
}

export function cleanError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e)
  return m.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

export const uid = (): string => crypto.randomUUID()

/** Scripts that need her: to check, or failed. */
export const needsCheck = (s: Script): boolean => s.status === 'check' || s.status === 'error'

export const studentName = (sc: Script, cls: ClassRoom | undefined): string | null => cls?.students.find((s) => s.id === sc.studentId)?.name ?? null
