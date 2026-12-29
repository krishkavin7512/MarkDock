import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { EsclScanRequest } from '@shared/escl'
import type { Test, TestStructure } from '@shared/types'
import { cleanError, useApp } from './state'
import { pdfToJpegs, processBatch, type Progress, type RawPage } from './lib/pipeline'
import { plural } from './components'

/**
 * Scanning lives here, above the pages, so a scan or a pile being filed
 * carries on while she looks at another test or class. The Scan tab only
 * shows it. Piles are read one after another, so she can scan the next one
 * straight away.
 */

const A4: EsclScanRequest = { source: 'Feeder', color: 'RGB24', dpi: 200, widthU: 2480, heightU: 3508, format: 'image/jpeg', intent: 'Document' }

export type Phase = 'idle' | 'front' | 'flip' | 'back'
export interface RunBatch {
  id: string; testId: string; raw: RawPage[]; pages: number; at: number
  state: 'waiting' | 'working' | 'done' | 'failed'
  progress?: Progress; result?: { students: number; toCheck: number }; error?: string
}

export interface ScanState {
  /** The test the feeder is scanning into, while a scan is under way. */
  scanTestId: string | null
  phase: Phase
  scanning: boolean
  waiting: boolean
  counts: { front: number; back: number }
  runPass: (testId: string, n: 1 | 2) => Promise<void>
  stop: () => void
  finish: (passes: 1 | 2) => void
  importPdf: (testId: string) => Promise<void>
  opening: { testId: string; name: string } | null
  batches: RunBatch[]
  retry: (id: string) => void
  /** What Claude is doing for the scans, for the status line. */
  activity: string | null
}

export const ScanCtx = createContext<ScanState | null>(null)

export function ScanProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { library, learning, updateLibrary, updateScripts, syncPdfs, writeCorrected, toast, scripts } = useApp()
  const learnRef = useRef(learning); learnRef.current = learning
  const scriptsRef = useRef(scripts); scriptsRef.current = scripts

  const [scanTestId, setScanState] = useState<string | null>(null)
  const scanRef = useRef<string | null>(null)
  const setScanTestId = (id: string | null): void => { scanRef.current = id; setScanState(id) }
  const [phase, setPhase] = useState<Phase>('idle')
  const [scanning, setScanning] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const frontRef = useRef<Uint8Array[]>([]), backRef = useRef<Uint8Array[]>([])
  const [counts, setCounts] = useState({ front: 0, back: 0 })
  const recount = (): void => setCounts({ front: frontRef.current.length, back: backRef.current.length })
  const pass = useRef<1 | 2>(1)
  const [batches, setBatches] = useState<RunBatch[]>([])
  const [opening, setOpening] = useState<ScanState['opening']>(null)
  const chain = useRef<Promise<void>>(Promise.resolve())

  // Pages stream in while the feeder runs.
  useEffect(() => {
    const offPage = window.markdock.on('scan-page', ({ jpeg }) => { setWaiting(false); (pass.current === 1 ? frontRef : backRef).current.push(jpeg); recount() })
    const offWait = window.markdock.on('scan-waiting', () => setWaiting(true))
    return () => { offPage(); offWait() }
  }, [])

  const run = useCallback((b: RunBatch) => {
    const set = (patch: Partial<RunBatch>): void => setBatches((bs) => bs.map((x) => (x.id === b.id ? { ...x, ...patch } : x)))
    set({ state: 'waiting', error: undefined })
    chain.current = chain.current.then(async () => {
      set({ state: 'working', progress: undefined })
      try {
        // Try again: the scripts it made before it stopped are made afresh.
        const before = (scriptsRef.current[b.testId] ?? []).filter((s) => s.batchId === b.id)
        if (before.length) {
          await updateScripts(b.testId, (all) => all.filter((s) => s.batchId !== b.id))
          await window.markdock.removeFiles(b.testId, before.flatMap((s) => [...s.pages.map((p) => p.file), ...(s.pdf ? [s.pdf] : []), ...(s.correctedPdf ? [s.correctedPdf] : [])]))
        }
        // Fresh copies: an earlier pile may have filled in the questions.
        const lib = await window.markdock.library()
        const t = lib.tests.find((x) => x.id === b.testId), c = lib.classes.find((x) => x.id === t?.classId)
        if (!t || !c) throw new Error('This test is no longer in the library.')
        const patchTest = async (patch: Partial<Test>): Promise<void> => { await updateLibrary((l) => ({ ...l, tests: l.tests.map((x) => (x.id === t.id ? { ...x, ...patch } : x)) })) }
        const saveStructure = (s: TestStructure): Promise<void> => patchTest({ structure: s })
        const result = await processBatch(b.raw, {
          test: t, cls: c, learning: learnRef.current, updateScripts, saveStructure, patchTest,
          placePdfs: () => syncPdfs(t.id), corrected: async (id) => { await writeCorrected(t.id, id) }, onProgress: (p) => set({ progress: p })
        }, b.id, !before.length && !b.error)
        set({ state: 'done', result })
        toast(`${plural(result.students, 'student')} filed${result.toCheck ? ` · ${result.toCheck} to check` : ' · all done'}`, 'ok')
      } catch (e) {
        set({ state: 'failed', error: cleanError(e) })
      }
    })
  }, [updateScripts, updateLibrary, syncPdfs, writeCorrected, toast])

  const enqueue = (testId: string, raw: RawPage[]): void => {
    const b: RunBatch = { id: crypto.randomUUID(), testId, raw, pages: raw.length, at: Date.now(), state: 'waiting' }
    setBatches((bs) => [b, ...bs])
    run(b)
  }

  const finish = (passes: 1 | 2): void => {
    const f = frontRef.current, bk = passes === 2 ? backRef.current : []
    const raw: RawPage[] = [...f.map((jpeg) => ({ jpeg, pass: 1 as const })), ...bk.map((jpeg) => ({ jpeg, pass: 2 as const }))]
    frontRef.current = []; backRef.current = []; recount()
    setPhase('idle')
    const testId = scanRef.current
    setScanTestId(null)
    if (raw.length && testId) enqueue(testId, raw)
  }

  const runPass = async (testId: string, n: 1 | 2): Promise<void> => {
    pass.current = n
    setScanTestId(testId)
    setScanning(true); setWaiting(false)
    if (n === 1) frontRef.current = []
    backRef.current = []
    recount()
    setPhase(n === 1 ? 'front' : 'back')
    try {
      const got = await window.markdock.scan(A4)
      if (!got) {
        toast('No pages came through.', 'warn', { sub: 'Check the papers are pushed all the way into the feeder.' })
        setPhase(n === 1 ? 'idle' : 'flip')
        if (n === 1) setScanTestId(null)
        return
      }
      setPhase(n === 1 ? 'flip' : 'idle')
      if (n === 2) finish(2)
    } catch (e) {
      toast(cleanError(e), 'crit')
      setPhase(n === 1 ? 'idle' : 'flip')
      if (n === 1) setScanTestId(null)
    } finally { setScanning(false); setWaiting(false) }
  }

  const importPdf = async (testId: string): Promise<void> => {
    const files = await window.markdock.pickFiles('papers')
    if (!files.length) return
    setOpening({ testId, name: files.length === 1 ? files[0].name : `${files.length} files` })
    try {
      const raw: RawPage[] = []
      for (const f of files) for (const jpeg of f.ext === '.pdf' ? await pdfToJpegs(f.bytes) : [f.bytes]) raw.push({ jpeg, pass: 1 })
      enqueue(testId, raw)
    } catch (e) { toast(cleanError(e), 'crit') } finally { setOpening(null) }
  }

  const retry = (id: string): void => { const b = batches.find((x) => x.id === id); if (b) run(b) }

  const working = batches.find((b) => b.state === 'working')
  let activity: string | null = null
  if (working) {
    const t = library.tests.find((x) => x.id === working.testId)
    const c = library.classes.find((x) => x.id === t?.classId)
    const p = working.progress
    const where = c ? ` · ${c.name}` : ''
    activity = !p || p.stage === 'Looking at the pages' ? `Looking at the pages${where}`
      : p.stage === 'Sorting pages into students' ? `Sorting pages${where}`
      : p.stage === 'Reading the mark scheme' ? `Reading the mark scheme${where}`
      : p.stage === 'Marking scripts' ? `Marking ${Math.min(p.done + 1, p.total)} of ${p.total}${where}`
      : p.stage === 'Reading marks' ? `Reading ${Math.min(p.done + 1, p.total)} of ${p.total}${where}` : null
  }

  return (
    <ScanCtx.Provider value={{ scanTestId, phase, scanning, waiting, counts, runPass: (t, n) => runPass(t, n), stop: () => void window.markdock.cancelScan(), finish, importPdf, opening, batches, retry, activity }}>
      {children}
    </ScanCtx.Provider>
  )
}

export function useScan(): ScanState {
  const c = useContext(ScanCtx)
  if (!c) throw new Error('useScan outside provider')
  return c
}
