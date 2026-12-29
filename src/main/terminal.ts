import { spawn } from 'node:child_process'

/**
 * Windows she uses herself: installing Claude Code, and signing in to it.
 * The command line is written out here and passed on as it is. Node's own
 * quoting turns "start"'s window title into \"Sign in…\", and Windows then
 * looks for a program called "in".
 */
const inWindow = (title: string, program: string): string => `/d /s /c "start "${title}" ${program}"`

/** `claude`: claude.exe, or the claude.cmd of an npm install. */
export const signInLine = (claude: string): string => inWindow('Sign in to Claude', `cmd.exe /d /k ""${claude}" auth login"`)

/** Anthropic's own installer. It puts claude.exe in %USERPROFILE%\.local\bin, where findClaude looks first. */
export const INSTALL = 'irm https://claude.ai/install.ps1 | iex'
export const installLine = (command = INSTALL): string => inWindow('Install Claude Code', `powershell.exe -NoProfile -NoExit -Command "${command}"`)

export function openWindow(line: string): void {
  spawn('cmd.exe', [line], { detached: true, windowsHide: true, windowsVerbatimArguments: true, stdio: 'ignore' }).unref()
}
