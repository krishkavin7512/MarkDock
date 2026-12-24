import { app, net } from 'electron'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, promises as fs } from 'node:fs'
import { join } from 'node:path'
import { installerOf, isNewer, type Installer, type UpdateState } from '@shared/update'

/**
 * Updates from the GitHub releases: check, download, then install and reopen.
 * The installer isn't code-signed, so a download only runs if it matches the
 * SHA-256 GitHub lists for it, checked again just before it starts.
 */
const REPO = 'krishkavin7512/MarkDock'
const folder = (): string => join(app.getPath('temp'), 'markdock-update')

let state: UpdateState = { state: 'idle' }
let found: Installer | null = null
let push: (s: UpdateState) => void = () => undefined
const set = (s: UpdateState): UpdateState => { state = s; push(s); return s }

export const onUpdateState = (cb: (s: UpdateState) => void): void => { push = cb }
export const updateState = (): UpdateState => state

const offline = 'Couldn’t reach GitHub. Check the internet connection and try again.'

export async function checkForUpdate(): Promise<UpdateState> {
  if (['checking', 'downloading', 'ready', 'installing'].includes(state.state)) return state
  set({ state: 'checking' })
  let release: unknown
  try {
    const r = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store', signal: AbortSignal.timeout(20_000) })
    if (!r.ok) return set({ state: 'error', error: r.status === 403 || r.status === 429 ? 'GitHub is busy. Try again in an hour.' : `GitHub answered with an error (${r.status}). Try again later.` })
    release = await r.json()
  } catch { return set({ state: 'error', error: offline }) }
  const tag = (release as { tag_name?: string }).tag_name ?? ''
  if (!isNewer(tag, app.getVersion())) return set({ state: 'latest' })
  found = installerOf(release, REPO)
  if (!found) return set({ state: 'error', error: `${tag} is out, but its installer isn’t ready yet. Try again later.` })
  return set({ state: 'available', version: found.version, notes: found.notes })
}

async function matches(file: string, i: Installer): Promise<boolean> {
  try {
    if ((await fs.stat(file)).size !== i.size) return false
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(file)) hash.update(chunk as Buffer)
    return hash.digest('hex') === i.sha256
  } catch { return false }
}

export async function downloadUpdate(): Promise<UpdateState> {
  if (!found || ['downloading', 'ready', 'installing'].includes(state.state)) return state
  const i = found, base = { version: i.version, notes: i.notes }, file = join(folder(), i.name)
  set({ ...base, state: 'downloading', done: 0, total: i.size })
  const stop = new AbortController()
  let stalled: NodeJS.Timeout | undefined
  const alive = (): void => { clearTimeout(stalled); stalled = setTimeout(() => stop.abort(), 60_000) }
  try {
    await fs.rm(folder(), { recursive: true, force: true })
    await fs.mkdir(folder(), { recursive: true })
    alive()
    const r = await net.fetch(i.url, { signal: stop.signal })
    if (!r.ok || !r.body) throw new Error(String(r.status))
    const out = await fs.open(file, 'w')
    try {
      let done = 0, told = 0
      const reader = r.body.getReader()
      for (;;) {
        const { done: end, value } = await reader.read()
        if (end) break
        alive()
        await out.writeFile(value)
        done += value.length
        if (done > i.size) throw new Error('too big')
        if (Date.now() - told > 200) { told = Date.now(); set({ ...base, state: 'downloading', done, total: i.size }) }
      }
    } finally { await out.close() }
  } catch {
    return set({ ...base, state: 'error', error: 'The download stopped. Check the internet connection and try again.' })
  } finally { clearTimeout(stalled) }
  if (await matches(file, i)) return set({ ...base, state: 'ready' })
  await fs.rm(folder(), { recursive: true, force: true }).catch(() => undefined)
  return set({ ...base, state: 'error', error: 'The download doesn’t match the one on GitHub, so it was thrown away. Try again.' })
}

/** Starts the installer quietly and closes MarkDock; the installer opens the new version when it is done. */
export async function installUpdate(): Promise<UpdateState> {
  if (!found || state.state !== 'ready') return state
  if (!app.isPackaged) throw new Error('Updates install only in the installed app.')
  const i = found, base = { version: i.version, notes: i.notes }, file = join(folder(), i.name)
  set({ ...base, state: 'installing' })
  if (!(await matches(file, i))) return set({ ...base, state: 'error', error: 'The downloaded file has changed, so it wasn’t installed. Try again.' })
  return new Promise((resolve) => {
    const p = spawn(file, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' })
    p.once('error', () => resolve(set({ ...base, state: 'error', error: 'Windows didn’t let the installer start. Try again.' })))
    p.once('spawn', () => { p.unref(); resolve(state); app.quit() })
  })
}

/** Removes the installer a past update left behind. */
export function tidyUpdates(): void {
  setTimeout(() => { if (['idle', 'latest'].includes(state.state)) void fs.rm(folder(), { recursive: true, force: true }).catch(() => undefined) }, 30_000)
}
