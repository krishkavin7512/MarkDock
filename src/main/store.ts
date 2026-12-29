import { app } from 'electron'
import { existsSync, mkdirSync, promises as fs, readFileSync } from 'node:fs'
import { isPdfOf, safeName, uniquePdf } from '@shared/files'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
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

/** Documents, or her user folder when Windows can't say where Documents is (moved to a OneDrive that is gone). */
export function documents(): string {
  try { return app.getPath('documents') } catch { return app.getPath('home') }
}

export function defaultSettings(): Settings {
  return {
    libraryDir: join(documents(), 'MarkDock Library'),
    backupDir: '',
    scannerHost: '',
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

/**
 * A file named relative to a test's folder. Script PDFs live in the readable
 * Scripts folder, so their names climb out of the test folder ("../../Scripts/…");
 * they may go anywhere inside the library, never outside it.
 */
export function testFilePath(testId: string, name: string): string {
  const path = resolve(testDir(testId), name)
  const rel = relative(resolve(getSettings().libraryDir), path)
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('Bad file name')
  return path
}

/** Writes a page image, paper or PDF of a test. A corrected PDF is rewritten where it's filed, in the readable folder. */
export async function writeTestFile(testId: string, name: string, data: Uint8Array): Promise<string> {
  const path = testFilePath(testId, name)
  await fs.mkdir(dirname(path), { recursive: true })
  await fs.writeFile(path, data)
  markChanged()
  return path
}

export async function readTestFile(testId: string, name: string): Promise<Uint8Array> {
  return new Uint8Array(await fs.readFile(testFilePath(testId, name)))
}

export async function removeTestFiles(testId: string, names: string[]): Promise<void> {
  const dirs = new Set<string>()
  for (const n of names) {
    const p = testFilePath(testId, n)
    dirs.add(dirname(p))
    await fs.rm(p, { force: true }).catch(() => undefined)
  }
  for (const d of dirs) await pruneEmpty(d)
  markChanged()
}

/* ------------------------------------------------------------------ readable script PDFs */

/** <Library>\Scripts\<Year>\<Class>\<Test>: where a test's script PDFs are kept, one per student. */
export function readableDir(testId: string): string | null {
  const l = getLibrary()
  const t = l.tests.find((x) => x.id === testId)
  if (!t) return null
  const c = l.classes.find((x) => x.id === t.classId)
  const y = l.years.find((x) => x.id === c?.yearId)
  return lib('Scripts', safeName(y?.name ?? 'Year'), safeName(c?.name ?? 'Class'), safeName(t.name))
}

/** Removes a folder and its parents while they are empty, stopping at the library folder. */
async function pruneEmpty(dir: string): Promise<void> {
  const root = resolve(getSettings().libraryDir)
  let d = resolve(dir)
  while (d.length > root.length && d.toLowerCase().startsWith(root.toLowerCase())) {
    const entries = await fs.readdir(d).catch(() => null)
    if (!entries || entries.length) return
    await fs.rmdir(d).catch(() => undefined)
    d = dirname(d)
  }
}

/**
 * Puts each script's PDF at <readable folder>\<Student>.pdf, with " (2)" for a
 * second script of the same student. Files already in the right place stay;
 * the rest move. Returns each script's PDF name relative to the test folder.
 * Corrected copies go through here too, into the folder's Corrected folder.
 */
export async function placePdfs(testId: string, items: { id: string; from: string; name: string }[], sub?: 'Corrected'): Promise<Record<string, string>> {
  const base = readableDir(testId)
  if (!base) return {}
  const dir = sub ? join(base, sub) : base
  await fs.mkdir(dir, { recursive: true })
  const td = testDir(testId)
  const out: Record<string, string> = {}
  const relOf = (abs: string): string => relative(td, abs).split(sep).join('/')
  const list = items.map((it) => ({ ...it, abs: testFilePath(testId, it.from), base: safeName(it.name) }))
  const taken = new Set<string>()
  const movers: typeof list = []
  for (const it of list) {
    const fits = dirname(it.abs).toLowerCase() === dir.toLowerCase() && isPdfOf(basename(it.abs), it.base)
    if (fits && !taken.has(basename(it.abs).toLowerCase())) { taken.add(basename(it.abs).toLowerCase()); out[it.id] = relOf(it.abs) } else movers.push(it)
  }
  // Files nobody here owns (a PDF she put there herself) are never overwritten.
  const owned = new Set(list.map((it) => it.abs.toLowerCase()))
  for (const f of await fs.readdir(dir).catch(() => [] as string[])) if (!owned.has(join(dir, f).toLowerCase())) taken.add(f.toLowerCase())
  // Move in two steps so two scripts can swap names.
  const staged: { it: (typeof list)[number]; tmp: string }[] = []
  for (const it of movers) {
    if (!existsSync(it.abs)) { out[it.id] = it.from; continue }
    const tmp = join(dir, `.moving-${it.id}.pdf`)
    await fs.rename(it.abs, tmp)
    staged.push({ it, tmp })
  }
  const sources = new Set<string>()
  for (const { it, tmp } of staged) {
    const name = uniquePdf(it.base, taken)
    await fs.rename(tmp, join(dir, name))
    sources.add(dirname(it.abs))
    out[it.id] = relOf(join(dir, name))
  }
  for (const d of sources) await pruneEmpty(d)
  if (staged.length) markChanged()
  return out
}

/** Deletes a test's folder (pages, papers, marks) and its readable PDF folder. */
export async function deleteTestFiles(testId: string): Promise<void> {
  const readable = readableDir(testId)
  await fs.rm(testDir(testId), { recursive: true, force: true })
  if (readable) { await fs.rm(readable, { recursive: true, force: true }); await pruneEmpty(dirname(readable)) }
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
