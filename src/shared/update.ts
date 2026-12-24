/** What the Updates section in Settings shows. */
export interface UpdateState {
  state: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'installing' | 'error'
  /** The newer version, once one is found. */
  version?: string
  /** What changed, from the release notes (Markdown). */
  notes?: string
  done?: number
  total?: number
  error?: string
}

export interface Installer { version: string; name: string; url: string; size: number; sha256: string; notes: string }

const parts = (v: string): number[] | null => { const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim()); return m ? m.slice(1).map(Number) : null }

/** Is version a newer than version b? Anything that isn't x.y.z is never newer. */
export function isNewer(a: string, b: string): boolean {
  const x = parts(a), y = parts(b)
  if (!x || !y) return false
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!
  return false
}

/** The installer in a GitHub release, or null if it can't be trusted: wrong name, not from this repository, or no checksum to compare with. */
export function installerOf(release: unknown, repo: string): Installer | null {
  const r = release as { tag_name?: string; draft?: boolean; prerelease?: boolean; body?: string; assets?: { name?: string; size?: number; digest?: string | null; browser_download_url?: string }[] } | null
  if (!r?.tag_name || r.draft || r.prerelease || !parts(r.tag_name)) return null
  const version = r.tag_name.replace(/^v/, ''), name = `MarkDock-Setup-${version}.exe`
  const a = r.assets?.find((x) => x.name === name)
  const sha256 = /^sha256:([0-9a-f]{64})$/i.exec(a?.digest ?? '')?.[1]?.toLowerCase()
  const url = `https://github.com/${repo}/releases/download/${r.tag_name}/${name}`
  if (!a?.size || !sha256 || a.browser_download_url !== url) return null
  return { version, name, url, size: a.size, sha256, notes: r.body ?? '' }
}
