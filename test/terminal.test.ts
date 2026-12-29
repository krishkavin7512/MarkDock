import { describe, expect, it } from 'vitest'
import { installLine, signInLine } from '../src/main/terminal'

describe('windows opened for her', () => {
  it('gives "start" its title in plain quotes', () => {
    expect(signInLine("C:\\Users\\A B's\\.local\\bin\\claude.exe")).toBe(`/d /s /c "start "Sign in to Claude" cmd.exe /d /k ""C:\\Users\\A B's\\.local\\bin\\claude.exe" auth login""`)
  })
  it('keeps the installer’s pipe inside quotes', () => {
    expect(installLine()).toBe('/d /s /c "start "Install Claude Code" powershell.exe -NoProfile -NoExit -Command "irm https://claude.ai/install.ps1 | iex""')
  })
})
