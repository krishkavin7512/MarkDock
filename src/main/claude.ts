import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { existsSync, promises as fs, realpathSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomBytes } from 'node:crypto'
import { openWindow, signInLine } from './terminal'
import { classify } from '@shared/limits'
import type { ClaudeStatus } from '@shared/types'
import type { ClaudeResult } from '@shared/ai'

export type { ClaudeResult }

/**
 * Runs Claude Code (the teacher's own `claude` command, signed in with her
 * Claude subscription) in print mode. Every job runs in --restricted mode in
 * a fresh folder that holds only that job's page images: Claude can read
 * those files and nothing else, cannot run commands, and answers through a
 * JSON schema so the reply is machine-readable.
 */

export interface JobImage { name: string; data: Uint8Array }

export interface ClaudeJob {
  title: string
  prompt: string
  images: JobImage[]
  schema: object
  model?: string
  /** Tried once if this Claude plan or Claude Code version doesn't have the model. */
  spareModel?: string
  /** How hard Claude thinks; its own default when left out. */
  effort?: 'low' | 'medium' | 'high'
  /** Standing instructions added to MarkDock's own (a test's marking guide). The same text again is read from Claude's cache, which costs far less. */
  system?: string
  timeoutMs?: number
}

const SYSTEM = [
  'You are the reading engine inside MarkDock, a teacher\'s app for her exam papers.',
  'The image files named in the request are scans of exam pages. Open each one with the Read tool before answering.',
  'Report only what is on the pages. When something cannot be read with confidence, say so with a low confidence instead of guessing.',
  'Answer only through the structured output.'
].join(' ')

const SYSTEM_FILE = 'instructions.txt'

/* ------------------------------------------------------------------ locating claude */

function where(cmd: string): Promise<string | null> {
  return new Promise((resolve) => execFile('where.exe', [cmd], { windowsHide: true, timeout: 8000 }, (err, out) => resolve(err ? null : out.split(/\r?\n/).find((l) => l.trim())?.trim() ?? null)))
}

export async function findClaude(preferred?: string): Promise<string | null> {
  const home = process.env.USERPROFILE ?? ''
  const candidates = [preferred, join(home, '.local', 'bin', 'claude.exe'), await where('claude.exe'), await where('claude'), join(process.env.APPDATA ?? '', 'npm', 'claude.cmd')]
  return candidates.find((p): p is string => !!p && existsSync(p)) ?? null
}

/** Keep what Claude caches for five minutes, not an hour: jobs follow each other quickly, and it costs her plan less. */
const CACHE = { FORCE_PROMPT_CACHING_5M: '1' }

/**
 * How to start Claude Code from a path. The native installer gives claude.exe;
 * an npm install gives claude.cmd, whose JavaScript entry point is run with
 * Electron's own Node (ELECTRON_RUN_AS_NODE) so arguments with quotes in them
 * (the JSON schema) reach it intact.
 */
function launcher(path: string): { cmd: string; pre: string[]; env: NodeJS.ProcessEnv } {
  if (/\.cmd$/i.test(path)) {
    const cli = join(dirname(path), 'node_modules', '@anthropic-ai', 'claude-code', 'cli.js')
    if (existsSync(cli)) return { cmd: process.execPath, pre: [cli], env: { ...process.env, ...CACHE, ELECTRON_RUN_AS_NODE: '1' } }
  }
  return { cmd: path, pre: [], env: { ...process.env, ...CACHE } }
}

/* ------------------------------------------------------------------ errors */

const NO_MODEL = /model.{0,60}(not (found|exist|available|supported)|may not exist|no access|don't have access)|unknown model|invalid model/i

/* ------------------------------------------------------------------ running */

/**
 * Where page images wait for Claude. Windows often reports the temp folder in
 * its short 8.3 form (C:\Users\ABCDEF~1\...), and Claude Code refuses to read
 * from such paths, so the folder name is expanded to its full form first.
 */
function jobsRoot(): string {
  let base = tmpdir()
  try { base = realpathSync.native(base) } catch { /* keep as is */ }
  return join(base, 'markdock-jobs')
}

/** The jobs under way, each with its folder. */
const running = new Map<ChildProcess, string>()
let closing = false

/** MarkDock is closing: Claude stops too. Nobody would read the answer, and it would still use her plan. */
export function stopClaude(): void {
  closing = true
  for (const [child, dir] of running) {
    child.kill()
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }) } catch { /* tidied at the next start */ }
  }
}

/** Page images of jobs that were cut off (a crash, a power cut) don't stay in the temp folder. A job lasts ten minutes at most. */
export async function tidyJobs(): Promise<void> {
  const root = jobsRoot()
  for (const name of await fs.readdir(root).catch(() => [])) {
    const at = /^(\d{13})-[0-9a-f]{6}$/.exec(name)
    if (at && Date.now() - Number(at[1]) > 15 * 60_000) await fs.rm(join(root, name), { recursive: true, force: true }).catch(() => undefined)
  }
}

export async function runClaude<T>(claudePath: string | null, job: ClaudeJob): Promise<ClaudeResult<T>> {
  if (!claudePath) return { ok: false, kind: 'missing', message: 'Claude Code was not found on this computer.' }
  if (closing) return { ok: false, kind: 'error', message: 'MarkDock is closing.' }
  const dir = join(jobsRoot(), `${Date.now()}-${randomBytes(3).toString('hex')}`)
  await fs.mkdir(dir, { recursive: true })
  const t0 = Date.now()
  try {
    for (const img of job.images) await fs.writeFile(join(dir, img.name), img.data)
    if (job.system) await fs.writeFile(join(dir, SYSTEM_FILE), `${SYSTEM}\n\n${job.system}`)
    const { cmd, pre, env } = launcher(claudePath)
    const args = [...pre, '-p', '--restricted', '--tools', 'Read', '--strict-mcp-config', '--no-session-persistence',
      '--output-format', 'json', '--json-schema', JSON.stringify(job.schema),
      // A marking guide is longer than a Windows command line may be, so it goes in a file.
      ...(job.system ? ['--append-system-prompt-file', join(dir, SYSTEM_FILE)] : ['--append-system-prompt', SYSTEM]),
      ...(job.effort ? ['--effort', job.effort] : []),
      ...(job.model && job.model !== 'default' ? ['--model', job.model] : [])]
    const out = await new Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }>((resolve) => {
      const child = spawn(cmd, args, { cwd: dir, env, windowsHide: true })
      running.set(child, dir)
      let stdout = '', stderr = '', timedOut = false
      const timer = setTimeout(() => { timedOut = true; child.kill() }, job.timeoutMs ?? 10 * 60_000)
      child.stdout.on('data', (d) => { stdout += d })
      child.stderr.on('data', (d) => { stderr += d })
      child.on('error', (e) => { stderr += String(e) })
      child.on('close', (code) => { clearTimeout(timer); running.delete(child); resolve({ code, stdout, stderr, timedOut }) })
      child.stdin.end(job.prompt)
    })
    if (out.timedOut) return { ok: false, kind: 'timeout', message: `Claude took too long on "${job.title}".` }
    let parsed: { is_error?: boolean; result?: string; structured_output?: T; permission_denials?: { tool_name?: string }[] } | null = null
    try { parsed = JSON.parse(out.stdout) } catch { /* not JSON: an error printed as text */ }
    const text = `${parsed?.result ?? ''}\n${out.stderr}\n${parsed ? '' : out.stdout}`
    if (!parsed || parsed.is_error || parsed.structured_output === undefined) {
      if (job.spareModel && job.model !== job.spareModel && NO_MODEL.test(text)) return await runClaude<T>(claudePath, { ...job, model: job.spareModel })
      const c = classify(text)
      const message = c.kind === 'auth'
        ? 'Claude needs signing in again.'
        : c.kind === 'limit' ? 'Claude usage limit reached for now.' : (text.trim().split('\n')[0] || 'Claude did not answer.').slice(0, 300)
      return { ok: false, kind: c.kind, message, resetAt: c.resetAt }
    }
    // An answer given without being able to open the pages is not a reading.
    if (parsed.permission_denials?.length) {
      return { ok: false, kind: 'error', message: `Claude Code was not allowed to open the page images (${parsed.permission_denials.map((d) => d.tool_name ?? 'tool').join(', ')}).` }
    }
    return { ok: true, data: parsed.structured_output, seconds: (Date.now() - t0) / 1000 }
  } finally {
    void fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}

/** Installed? Which version? Signed in? (The sign-in check is a tiny, nearly free request.) */
export async function claudeStatus(preferred?: string, checkSignIn = true): Promise<ClaudeStatus> {
  const path = await findClaude(preferred)
  if (!path) return { found: false, path: null, version: null, signedIn: null, message: 'Claude Code is not installed.' }
  const { cmd, pre, env } = launcher(path)
  const version = await new Promise<string | null>((resolve) => execFile(cmd, [...pre, '--version'], { env, windowsHide: true, timeout: 20000 }, (err, out) => resolve(err ? null : out.trim().replace(/\s*\(Claude Code\)/i, ''))))
  if (!checkSignIn) return { found: true, path, version, signedIn: null }
  const r = await runClaude<{ ok: boolean }>(path, { title: 'sign-in check', prompt: 'Reply with ok set to true.', images: [], schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] }, timeoutMs: 90_000 })
  if (r.ok) return { found: true, path, version, signedIn: true }
  // The plan's limit is only reached by someone who is signed in. Anything else (no internet, no answer) says nothing about it.
  return { found: true, path, version, signedIn: r.kind === 'auth' ? false : r.kind === 'limit' ? true : null, message: r.message }
}

/** Opens a terminal where the teacher signs in to Claude Code with her browser. */
export function openSignIn(path: string): void {
  openWindow(signInLine(path))
}
