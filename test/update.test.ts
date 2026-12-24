import { describe, expect, it } from 'vitest'
import { installerOf, isNewer } from '@shared/update'

const repo = 'someone/MarkDock', sha = 'a'.repeat(64)
const asset = { name: 'MarkDock-Setup-0.3.0.exe', size: 10, digest: `sha256:${sha}`, browser_download_url: `https://github.com/${repo}/releases/download/v0.3.0/MarkDock-Setup-0.3.0.exe` }
const release = { tag_name: 'v0.3.0', body: 'Notes', assets: [asset] }

describe('updates', () => {
  it('compares versions as numbers', () => {
    expect(isNewer('v0.2.10', '0.2.9')).toBe(true)
    expect(isNewer('1.0.0', '0.9.9')).toBe(true)
    expect(isNewer('v0.2.1', '0.2.1')).toBe(false)
    expect(isNewer('v0.2.1', '0.2.2')).toBe(false)
    expect(isNewer('nightly', '0.2.2')).toBe(false)
  })
  it('finds the installer', () => {
    expect(installerOf(release, repo)).toEqual({ version: '0.3.0', name: asset.name, url: asset.browser_download_url, size: 10, sha256: sha, notes: 'Notes' })
  })
  it('refuses an installer it can’t check', () => {
    const w = (a: object): unknown => ({ ...release, assets: [{ ...asset, ...a }] })
    expect(installerOf(w({ digest: null }), repo)).toBeNull()
    expect(installerOf(w({ browser_download_url: 'https://example.com/MarkDock-Setup-0.3.0.exe' }), repo)).toBeNull()
    expect(installerOf(w({ name: 'other.exe' }), repo)).toBeNull()
    expect(installerOf({ ...release, draft: true }, repo)).toBeNull()
    expect(installerOf(null, repo)).toBeNull()
  })
})
