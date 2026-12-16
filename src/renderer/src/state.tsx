import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Learning, Library, QueueState, Script, Settings } from '@shared/types'

export type Page = 'home' | 'library' | 'test' | 'scan' | 'check' | 'settings'
export interface Nav { page: Page; classId?: string; testId?: string }
export interface Toast { id: number; text: string; tone?: 'ok' | 'warn' | 'crit' }

interface Ctx {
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
  nav: Nav
  go: (n: Nav) => void
  toasts: Toast[]
  toast: (text: string, tone?: Toast['tone']) => void
}

const AppCtx = createContext<Ctx | null>(null)
const EMPTY_LIB: Library = { version: 1, years: [], classes: [], tests: [] }

export function AppProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [library, setLibrary] = useState<Library>(EMPTY_LIB)
  const [learning, setLearning] = useState<Learning>({ corrections: [], notes: [] })
  const [scripts, setScripts] = useState<Record<string, Script[]>>({})
  const [queue, setQueue] = useState<QueueState>({ running: false, pausedUntil: null, pauseReason: null, pending: 0, current: null })
  const [nav, setNav] = useState<Nav>({ page: 'home' })
  const [toasts, setToasts] = useState<Toast[]>([])
  // Latest copies for updates that chain (a scan saves many scripts in a row).
  const libRef = useRef(library), scriptsRef = useRef(scripts), learnRef = useRef(learning)
  libRef.current = library; scriptsRef.current = scripts; learnRef.current = learning

  useEffect(() => {
    void (async () => {
      const s = await window.markdock.settings()
      setSettings(s)
      if (s.setupDone) {
        setLibrary(await window.markdock.library())
        setLearning(await window.markdock.learning())
      }
      setQueue(await window.markdock.queueState())
    })()
    return window.markdock.on('queue', setQueue)
  }, [])

  const toast = useCallback((text: string, tone?: Toast['tone']) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, text, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'crit' ? 7000 : 4000)
  }, [])

  const saveSettings = useCallback(async (patch: Partial<Settings>) => {
    const s = await window.markdock.saveSettings(patch)
    setSettings(s)
    if (patch.libraryDir || patch.setupDone) {
      setLibrary(await window.markdock.library())
      setLearning(await window.markdock.learning())
      setScripts({})
    }
  }, [])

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
    const list = await window.markdock.scripts(testId)
    scriptsRef.current = { ...scriptsRef.current, [testId]: list }
    setScripts(scriptsRef.current)
    return list
  }, [])

  const updateScripts = useCallback(async (testId: string, fn: (s: Script[]) => Script[]) => {
    const current = scriptsRef.current[testId] ?? (await window.markdock.scripts(testId))
    const next = fn(current)
    scriptsRef.current = { ...scriptsRef.current, [testId]: next }
    setScripts(scriptsRef.current)
    await window.markdock.saveScripts(testId, next)
    return next
  }, [])

  const go = useCallback((n: Nav) => setNav(n), [])

  return (
    <AppCtx.Provider value={{ settings, saveSettings, library, updateLibrary, learning, updateLearning, scripts, loadScripts, updateScripts, queue, nav, go, toasts, toast }}>
      {children}
    </AppCtx.Provider>
  )
}

export function useApp(): Ctx {
  const c = useContext(AppCtx)
  if (!c) throw new Error('useApp outside provider')
  return c
}

export function cleanError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e)
  return m.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

export const uid = (): string => crypto.randomUUID()
