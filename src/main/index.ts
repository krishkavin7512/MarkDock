import { app, BrowserWindow, dialog, ipcMain, nativeTheme, Notification, shell, type IpcMainInvokeEvent } from 'electron'
import { promises as fs } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { EsclScanRequest } from '@shared/escl'
import type { Learning, Library, MarkingGuide, QueueState, Script, Settings, TestStructure } from '@shared/types'
import { claudeStatus, findClaude, openSignIn, runClaude, stopClaude, tidyJobs, type ClaudeJob, type ClaudeResult, type JobImage } from './claude'
import { correctJob, guideJob, markModel } from './correct'
import { classifyJob, rosterJob, scriptJob, structureJob } from './jobs'
import {
  backupNow, deleteTestFiles, documents, findCloudFolders, getLearning, getLibrary, getScripts, getSettings, lastBackupAt, onBackupDone, placePdfs,
  readTestFile, removeTestFiles, saveLearning, saveLibrary, saveScripts, saveSettings, testFilePath, writeTestFile
} from './store'
import { exportTest } from './excel'
import { installLine, openWindow } from './terminal'
import { resumeClock } from '@shared/limits'
import { buildCorrected } from './services/corrected'
import { buildPdf, detectOrientation, recognizeText } from './services/pdf'
import { getScannerStatus, scan } from './scanner/escl-client'
import { discoverPrinters } from './scanner/discovery'
import { checkForUpdate, downloadUpdate, installUpdate, onUpdateState, tidyUpdates, updateState } from './update'

app.setAppUserModelId(app.isPackaged ? 'in.kavinkrish.markdock' : 'in.kavinkrish.markdock.dev')
// For trying the app on a copy of a library: MARKDOCK_DATA=<folder> keeps settings (and so the library choice) there.
if (process.env.MARKDOCK_DATA) app.setPath('userData', process.env.MARKDOCK_DATA)
if (!app.requestSingleInstanceLock()) app.quit()

let win: BrowserWindow | null = null
const send = (event: string, payload?: unknown): void => { if (win && !win.isDestroyed()) win.webContents.send(`event:${event}`, payload) }

function iconPath(): string {
  return app.isPackaged ? join(process.resourcesPath, 'icon.ico') : join(app.getAppPath(), 'build', 'icon.ico')
}

function createWindow(): BrowserWindow {
  // Dark only: the window, the title bar and Windows' own controls.
  nativeTheme.themeSource = 'dark'
  const w = new BrowserWindow({
    width: 1320, height: 860, minWidth: 1100, minHeight: 680, show: false, title: 'MarkDock', icon: iconPath(),
    backgroundColor: '#0a0a0a', titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0a0a0a', symbolColor: '#a1a1a1', height: 34 },
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: true, contextIsolation: true, nodeIntegration: false }
  })
  w.once('ready-to-show', () => w.show())
  w.webContents.setWindowOpenHandler(({ url }) => { void shell.openExternal(url); return { action: 'deny' } })
  if (process.env.ELECTRON_RENDERER_URL) void w.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void w.loadFile(join(__dirname, '../renderer/index.html'))
  return w
}

/* ------------------------------------------------------------------ Claude job queue */

/**
 * One Claude job at a time. A usage limit pauses the queue until the reset
 * time Claude reports (or 30 minutes) and then retries the same job; an
 * expired sign-in pauses it until the teacher signs in and presses Resume.
 */
const queue = { pausedUntil: null as number | null, pauseReason: null as string | null, pending: 0, current: null as string | null, chain: Promise.resolve() as Promise<unknown>, resume: null as (() => void) | null }

const queueState = (): QueueState => ({ running: !!queue.current, pausedUntil: queue.pausedUntil, pauseReason: queue.pauseReason, pending: queue.pending, current: queue.current })
const pushQueue = (): void => send('queue', queueState())

function waitUntilResumed(): Promise<void> {
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    // The timer goes too: left running after Try now, it would clear a later pause.
    const done = (): void => { clearTimeout(timer); queue.pausedUntil = null; queue.pauseReason = null; queue.resume = null; pushQueue(); resolve() }
    queue.resume = done
    if (queue.pausedUntil && Number.isFinite(queue.pausedUntil)) timer = setTimeout(done, Math.max(1000, queue.pausedUntil - Date.now()))
  })
}

function enqueue<T>(job: ClaudeJob): Promise<ClaudeResult<T>> {
  queue.pending++
  pushQueue()
  const run = queue.chain.then(async () => {
    queue.current = job.title
    pushQueue()
    try {
      for (;;) {
        const s = getSettings()
        const result = await runClaude<T>(await findClaude(s.claudePath || undefined), { model: s.model, ...job })
        if (result.ok || (result.kind !== 'limit' && result.kind !== 'auth')) return result
        queue.pauseReason = result.kind === 'auth' ? 'Claude needs signing in again.' : 'Claude usage limit reached.'
        queue.pausedUntil = result.kind === 'limit' ? (result.resetAt ?? Date.now() + 30 * 60_000) : Infinity
        pushQueue()
        notify(result.kind === 'auth' ? 'MarkDock paused: sign in to Claude' : 'MarkDock paused: Claude usage limit',
          result.kind === 'auth' ? 'Open MarkDock and press Sign in, then Resume.' : `It carries on by itself at ${resumeClock(queue.pausedUntil)}.`)
        await waitUntilResumed()
      }
    } finally {
      queue.current = null
      queue.pending--
      pushQueue()
    }
  })
  queue.chain = run.catch(() => undefined)
  return run
}

function notify(title: string, body: string): void {
  if (Notification.isSupported()) new Notification({ title, body, icon: iconPath() }).show()
}

/* ------------------------------------------------------------------ IPC */

type Handler = (e: IpcMainInvokeEvent, ...args: never[]) => unknown
const handle = (channel: string, fn: Handler): void => { ipcMain.handle(channel, fn as (e: IpcMainInvokeEvent, ...a: unknown[]) => unknown) }
const toImages = (list: { name: string; data: Uint8Array }[]): JobImage[] => list.map((i) => ({ name: i.name, data: i.data }))

ipcMain.on('app:version', (e) => { e.returnValue = app.getVersion() })

handle('settings:get', () => getSettings())
handle('settings:set', (_e, patch: Partial<Settings>) => saveSettings(patch))

handle('claude:status', (_e, checkSignIn: boolean) => claudeStatus(getSettings().claudePath || undefined, checkSignIn))
handle('claude:signin', async () => { const p = await findClaude(getSettings().claudePath || undefined); if (p) openSignIn(p) })
handle('claude:install', () => openWindow(installLine()))
handle('claude:structure', (_e, qp: JobImage[], ms: JobImage[]) => enqueue(structureJob(toImages(qp), toImages(ms))))
handle('claude:classify', (_e, thumbs: JobImage[]) => enqueue(classifyJob(toImages(thumbs))))
handle('claude:script', (_e, images: JobImage[], sizes: { width: number; height: number }[], structure: TestStructure, notes: string[], pages?: { total: number; sent: number[] }) => enqueue(scriptJob(toImages(images), sizes, structure, notes, pages)))
handle('claude:guide', (_e, qp: JobImage[], ms: JobImage[], insert: JobImage[], structure: TestStructure) => enqueue(guideJob(toImages(qp), toImages(ms), toImages(insert), structure)))
handle('claude:correct', (_e, images: JobImage[], sizes: { width: number; height: number }[], structure: TestStructure, guide: MarkingGuide, pages: { total: number; sent: number[] }) =>
  enqueue({ ...correctJob(toImages(images), sizes, structure, guide, pages), ...markModel(getSettings()) }))
handle('claude:roster', (_e, images: JobImage[]) => enqueue(rosterJob(toImages(images))))
handle('queue:state', () => queueState())
handle('queue:resume', () => { queue.resume?.() })

handle('library:get', () => getLibrary())
handle('library:save', (_e, l: Library) => saveLibrary(l))
handle('scripts:get', (_e, testId: string) => getScripts(testId))
handle('scripts:save', (_e, testId: string, s: Script[]) => saveScripts(testId, s))
handle('learning:get', () => getLearning())
handle('learning:save', (_e, l: Learning) => saveLearning(l))

handle('files:write', (_e, testId: string, name: string, data: Uint8Array) => writeTestFile(testId, name, data))
handle('files:read', (_e, testId: string, name: string) => readTestFile(testId, name))
handle('files:remove', (_e, testId: string, names: string[]) => removeTestFiles(testId, names))
handle('files:open', (_e, testId: string, name: string) => shell.openPath(testFilePath(testId, name)))
handle('pdf:place', (_e, testId: string, items: { id: string; from: string; name: string }[], sub?: 'Corrected') => placePdfs(testId, items, sub))
handle('test:delete', (_e, testId: string) => deleteTestFiles(testId))
handle('files:show', (_e, testId: string, name: string) => shell.showItemInFolder(testFilePath(testId, name)))
handle('pick:files', async (_e, kind: 'papers' | 'images') => {
  const filters = kind === 'images'
    ? [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png'] }]
    : [{ name: 'PDFs and images', extensions: ['pdf', 'jpg', 'jpeg', 'png'] }]
  const r = await dialog.showOpenDialog(win!, { properties: ['openFile', 'multiSelections'], filters })
  if (r.canceled) return []
  return Promise.all(r.filePaths.map(async (p) => ({ path: p, name: basename(p), ext: extname(p).toLowerCase(), bytes: new Uint8Array(await fs.readFile(p)) })))
})
handle('pick:folder', async (_e, current?: string) => {
  const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory', 'createDirectory'], defaultPath: current })
  return r.canceled ? null : r.filePaths[0]
})

handle('pdf:build', async (_e, testId: string, outName: string, pageFiles: { file: string; width: number; height: number }[], dpi: number) => {
  const pages = await Promise.all(pageFiles.map(async (p) => ({ jpeg: await readTestFile(testId, p.file), width: p.width, height: p.height, dpi })))
  const bytes = await buildPdf(pages, { title: outName.replace(/\.pdf$/i, ''), ocr: false, langs: 'eng' })
  return writeTestFile(testId, outName, bytes)
})
handle('pdf:corrected', async (_e, testId: string, outName: string, script: Script, student: string) => {
  const test = getLibrary().tests.find((t) => t.id === testId)
  if (!test) throw new Error('Test not found')
  return writeTestFile(testId, outName, await buildCorrected(script, test, student, (f) => readTestFile(testId, f)))
})
handle('ocr:orientation', (_e, jpeg: Uint8Array) => detectOrientation(jpeg))
handle('ocr:text', (_e, jpeg: Uint8Array, dpi: number) => recognizeText(jpeg, dpi, 'eng'))

let scanAbort: AbortController | null = null
handle('scanner:status', () => getScannerStatus(getSettings().scannerHost))
handle('scanner:discover', () => discoverPrinters(4000))
handle('scanner:scan', async (_e, req: EsclScanRequest) => {
  scanAbort = new AbortController()
  try {
    return await scan(getSettings().scannerHost, req, { onPage: (jpeg, index) => send('scan-page', { jpeg: new Uint8Array(jpeg), index }), onWaiting: (n) => send('scan-waiting', n) }, scanAbort.signal)
  } finally { scanAbort = null }
})
handle('scanner:cancel', () => { scanAbort?.abort() })

handle('export:excel', async (_e, testId: string) => {
  const lib = getLibrary()
  const test = lib.tests.find((t) => t.id === testId)
  const cls = lib.classes.find((c) => c.id === test?.classId)
  if (!test || !cls) throw new Error('Test not found')
  const r = await dialog.showSaveDialog(win!, { defaultPath: join(documents(), `${cls.name} - ${test.name}.xlsx`.replace(/[\\/:*?"<>|]/g, '-')), filters: [{ name: 'Excel workbook', extensions: ['xlsx'] }] })
  if (r.canceled || !r.filePath) return null
  await exportTest(r.filePath, test, cls, getScripts(testId), getSettings())
  lastExport = r.filePath
  return r.filePath
})
let lastExport: string | null = null
handle('export:open', () => { if (lastExport) void shell.openPath(lastExport) })

handle('backup:now', () => backupNow())
handle('backup:last', () => lastBackupAt())
handle('backup:folders', () => findCloudFolders())
onBackupDone((at, error) => send('backup', { at, error }))

handle('update:state', () => updateState())
handle('update:check', () => checkForUpdate())
handle('update:download', () => downloadUpdate())
handle('update:install', () => {
  if (queue.pending || scanAbort) throw new Error('MarkDock is still scanning or reading. Try again when it has finished.')
  return installUpdate()
})
onUpdateState((s) => send('update', s))

/* ------------------------------------------------------------------ app lifecycle */

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus() } })
app.on('window-all-closed', () => app.quit())
// After the windows are gone, so no script is noted as failed: it's still "reading" on disk, and offered again at the next start.
app.on('will-quit', stopClaude)
app.whenReady().then(() => { win = createWindow(); tidyUpdates(); void tidyJobs() })
