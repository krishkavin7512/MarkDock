import { app } from 'electron'
import { existsSync, mkdirSync, promises as fs, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { DEFAULT_BOUNDARIES } from '@shared/marks'
import type { Learning, Library, Script, Settings } from '@shared/types'

/**
 * Settings live in %APPDATA%\MarkDock. Everything she works on lives in the
 * library folder (her choice, Documents\MarkDock Library by default), so
 * copying that one folder is a complete backup.
 */

const appFile = (name: string): string => join(app.getPath('userData'), name)

function readJson<T>(path: string, fallback: T): T {
  try { return JSON.parse(readFileSync(path, 'utf8')) as T } catch { return fallback }
}

const queues = new Map<string, Promise<void>>()
/** Atomic, one-at-a-time write: a crash mid-write never leaves a half file. */
export function writeJson(path: string, data: unknown): Promise<void> {
  const prev = queues.get(path) ?? Promise.resolve()
  const next = prev.then(async () => {
    await fs.mkdir(dirname(path), { recursive: true })
    const tmp = `${path}.tmp`
    await fs.writeFile(tmp, JSON.stringify(data, null, 1), 'utf8')
    await fs.rename(tmp, path)
    markChanged()
  }).catch(() => undefined)
  queues.set(path, next)
  return next
}

/* ------------------------------------------------------------------ settings */

let settings: Settings | null = null

export function defaultSettings(): Settings {
  return {
    libraryDir: join(app.getPath('documents'), 'MarkDock Library'),
    backupDir: '',
    scannerHost: '192.168.1.14',
    claudePath: '',
    model: 'default',
    setupDone: false,
    gradeBoundaries: DEFAULT_BOUNDARIES
  }
}

export function getSettings(): Settings {
  if (!settings) {
    mkdirSync(app.getPath('userData'), { recursive: true })
    settings = { ...defaultSettings(), ...readJson<Partial<Settings>>(appFile('settings.json'), {}) }
  }
  return settings
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  settings = { ...getSettings(), ...patch }
  await writeJson(appFile('settings.json'), settings)
  return settings
}

/* ------------------------------------------------------------------ library */

const lib = (...p: string[]): string => join(getSettings().libraryDir, ...p)
export const testDir = (testId: string): string => lib('tests', testId)

export function getLibrary(): Library {
  return readJson<Library>(lib('library.json'), { version: 1, years: [], classes: [], tests: [] })
}

export const saveLibrary = (l: Library): Promise<void> => writeJson(lib('library.json'), l)

export function getScripts(testId: string): Script[] {
  return readJson<Script[]>(join(testDir(testId), 'scripts.json'), [])
}

export const saveScripts = (testId: string, scripts: Script[]): Promise<void> => writeJson(join(testDir(testId), 'scripts.json'), scripts)

export function getLearning(): Learning {
  return readJson<Learning>(lib('learning.json'), { corrections: [], notes: [] })
}

export const saveLearning = (l: Learning): Promise<void> => writeJson(lib('learning.json'), l)

/** Writes a file inside a test's folder (page images, PDFs, papers). Paths can't escape it. */
export async function writeTestFile(testId: string, name: string, data: Uint8Array): Promise<string> {
  const path = join(testDir(testId), name)
  if (relative(testDir(testId), path).startsWith('..')) throw new Error('Bad file name')
  await fs.mkdir(dirname(path), { recursive: true })
  await fs.writeFile(path, data)
  markChanged()
  return path
}

export async function readTestFile(testId: string, name: string): Promise<Uint8Array> {
  const path = join(testDir(testId), name)
  if (relative(testDir(testId), path).startsWith('..')) throw new Error('Bad file name')
  return new Uint8Array(await fs.readFile(path))
}

export const testFilePath = (testId: string, name: string): string => join(testDir(testId), name)

export async function removeTestFiles(testId: string, names: string[]): Promise<void> {
  for (const n of names) await fs.rm(join(testDir(testId), n), { force: true }).catch(() => undefined)
  markChanged()
}

/* ------------------------------------------------------------------ backup */

let backupTimer: NodeJS.Timeout | null = null
let lastBackup = 0
let onBackup: ((at: number, error?: string) => void) | null = null

export function onBackupDone(cb: (at: number, error?: string) => void): void { onBackup = cb }
export const lastBackupAt = (): number => lastBackup

/** Any change schedules a backup a minute later, so a burst of saves makes one copy. */
function markChanged(): void {
  if (!getSettings().backupDir) return
  if (backupTimer) clearTimeout(backupTimer)
  backupTimer = setTimeout(() => { void backupNow() }, 60_000)
}

/** Mirrors the library folder into the backup folder, copying only new or changed files. */
export async function backupNow(): Promise<number> {
  const { libraryDir, backupDir } = getSettings()
  if (!backupDir || !existsSync(libraryDir)) return 0
  const target = join(backupDir, 'MarkDock Backup')
  let copied = 0
  const walk = async (rel: string): Promise<void> => {
    for (const e of await fs.readdir(join(libraryDir, rel), { withFileTypes: true })) {
      const r = join(rel, e.name)
      if (e.isDirectory()) { await walk(r); continue }
      if (e.name.endsWith('.tmp')) continue
      const src = join(libraryDir, r), dst = join(target, r)
      const [s, d] = await Promise.all([fs.stat(src), fs.stat(dst).catch(() => null)])
      if (d && d.size === s.size && d.mtimeMs >= s.mtimeMs) continue
      await fs.mkdir(dirname(dst), { recursive: true })
      await fs.copyFile(src, dst)
      copied++
    }
  }
  try {
    await walk('')
    lastBackup = Date.now()
    onBackup?.(lastBackup)
  } catch (e) {
    onBackup?.(Date.now(), (e as Error).message)
  }
  return copied
}

/** Google Drive and OneDrive folders on this PC, to offer as backup places. */
export async function findCloudFolders(): Promise<{ label: string; path: string }[]> {
  const home = app.getPath('home')
  const out: { label: string; path: string }[] = []
  for (const [label, p] of [['OneDrive', process.env.OneDrive ?? join(home, 'OneDrive')], ['Google Drive', join(home, 'Google Drive')], ['Google Drive (My Drive)', 'G:\\My Drive']] as const) {
    if (p && existsSync(p)) out.push({ label, path: p })
  }
  return out
}
