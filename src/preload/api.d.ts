import type { EsclScanRequest, EsclStatus } from '../shared/escl'
import type { ClaudeStatus, Learning, Library, MarkingGuide, QueueState, Script, Settings, TestStructure } from '../shared/types'
import type { UpdateState } from '../shared/update'
import type { ClaudeResult, PageInfo, RosterAnswer, ScriptAnswer, StructureAnswer, CorrectionAnswer, GuideAnswer } from '../shared/ai'

export interface JobImageIn { name: string; data: Uint8Array }
export interface PickedFile { path: string; name: string; ext: string; bytes: Uint8Array }

export interface MarkDockApi {
  version: string
  settings(): Promise<Settings>
  saveSettings(patch: Partial<Settings>): Promise<Settings>

  claudeStatus(checkSignIn: boolean): Promise<ClaudeStatus>
  claudeSignIn(): Promise<void>
  /** Opens a window that runs Anthropic's installer for Claude Code. */
  claudeInstall(): Promise<void>
  readStructure(qp: JobImageIn[], ms: JobImageIn[]): Promise<ClaudeResult<StructureAnswer>>
  classifyPages(thumbs: JobImageIn[]): Promise<ClaudeResult<{ pages: PageInfo[] }>>
  /** pages: how many pages the script has and which of them (1-based) are being sent. */
  readScript(images: JobImageIn[], sizes: { width: number; height: number }[], structure: TestStructure, notes: string[], pages?: { total: number; sent: number[] }): Promise<ClaudeResult<ScriptAnswer>>
  /** Writes the mark scheme out once per test, to mark every script from. */
  makeGuide(qp: JobImageIn[], ms: JobImageIn[], insert: JobImageIn[], structure: TestStructure): Promise<ClaudeResult<GuideAnswer>>
  /** Marks and corrects a script that has no marking on it. */
  correctScript(images: JobImageIn[], sizes: { width: number; height: number }[], structure: TestStructure, guide: MarkingGuide, pages: { total: number; sent: number[] }): Promise<ClaudeResult<CorrectionAnswer>>
  readRoster(images: JobImageIn[]): Promise<ClaudeResult<RosterAnswer>>
  queueState(): Promise<QueueState>
  resumeQueue(): Promise<void>

  library(): Promise<Library>
  saveLibrary(l: Library): Promise<void>
  scripts(testId: string): Promise<Script[]>
  saveScripts(testId: string, s: Script[]): Promise<void>
  learning(): Promise<Learning>
  saveLearning(l: Learning): Promise<void>

  writeFile(testId: string, name: string, data: Uint8Array): Promise<string>
  readFile(testId: string, name: string): Promise<Uint8Array>
  removeFiles(testId: string, names: string[]): Promise<void>
  openFile(testId: string, name: string): Promise<string>
  showFile(testId: string, name: string): Promise<void>
  /** Files each script's PDF under Scripts\\<Year>\\<Class>\\<Test>\\<name>.pdf; returns the new names, relative to the test folder. */
  placePdfs(testId: string, items: { id: string; from: string; name: string }[], sub?: 'Corrected'): Promise<Record<string, string>>
  /** Deletes a test's folder and its readable PDF folder (call before removing it from the library). */
  deleteTest(testId: string): Promise<void>
  pickFiles(kind: 'papers' | 'images'): Promise<PickedFile[]>
  pickFolder(current?: string): Promise<string | null>

  /** The script's pages with the marks and corrections written on them. */
  buildCorrected(testId: string, outName: string, script: Script, student: string): Promise<string>
  buildPdf(testId: string, outName: string, pages: { file: string; width: number; height: number }[], dpi: number): Promise<string>
  orientation(jpeg: Uint8Array): Promise<{ degrees: number; confidence: number }>
  ocrText(jpeg: Uint8Array, dpi: number): Promise<string>

  scannerStatus(): Promise<EsclStatus>
  discoverScanners(): Promise<{ host: string; name: string; model: string }[]>
  scan(req: EsclScanRequest): Promise<number>
  cancelScan(): Promise<void>

  exportExcel(testId: string): Promise<string | null>
  openExport(): Promise<void>
  backupNow(): Promise<number>
  lastBackup(): Promise<number>
  cloudFolders(): Promise<{ label: string; path: string }[]>

  updateState(): Promise<UpdateState>
  checkForUpdate(): Promise<UpdateState>
  downloadUpdate(): Promise<UpdateState>
  /** Closes MarkDock, installs the downloaded version and opens it. Refused while scanning or reading. */
  installUpdate(): Promise<UpdateState>

  on(event: 'queue', cb: (q: QueueState) => void): () => void
  on(event: 'scan-page', cb: (p: { jpeg: Uint8Array; index: number }) => void): () => void
  on(event: 'scan-waiting', cb: (n: number) => void): () => void
  on(event: 'update', cb: (s: UpdateState) => void): () => void
  on(event: 'backup', cb: (b: { at: number; error?: string }) => void): () => void
}

declare global {
  interface Window { markdock: MarkDockApi }
}
