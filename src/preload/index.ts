import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

const invoke = (channel: string, ...args: unknown[]): Promise<unknown> => ipcRenderer.invoke(channel, ...args)

const api = {
  version: ipcRenderer.sendSync('app:version') as string,
  settings: () => invoke('settings:get'),
  saveSettings: (patch: unknown) => invoke('settings:set', patch),

  claudeStatus: (checkSignIn: boolean) => invoke('claude:status', checkSignIn),
  claudeSignIn: () => invoke('claude:signin'),
  claudeInstall: () => invoke('claude:install'),
  readStructure: (qp: unknown, ms: unknown) => invoke('claude:structure', qp, ms),
  classifyPages: (thumbs: unknown) => invoke('claude:classify', thumbs),
  readScript: (images: unknown, sizes: unknown, structure: unknown, notes: unknown, pages?: unknown) => invoke('claude:script', images, sizes, structure, notes, pages),
  makeGuide: (qp: unknown, ms: unknown, insert: unknown, structure: unknown) => invoke('claude:guide', qp, ms, insert, structure),
  correctScript: (images: unknown, sizes: unknown, structure: unknown, guide: unknown, pages: unknown) => invoke('claude:correct', images, sizes, structure, guide, pages),
  readRoster: (images: unknown) => invoke('claude:roster', images),
  queueState: () => invoke('queue:state'),
  resumeQueue: () => invoke('queue:resume'),

  library: () => invoke('library:get'),
  saveLibrary: (l: unknown) => invoke('library:save', l),
  scripts: (testId: string) => invoke('scripts:get', testId),
  saveScripts: (testId: string, s: unknown) => invoke('scripts:save', testId, s),
  learning: () => invoke('learning:get'),
  saveLearning: (l: unknown) => invoke('learning:save', l),

  writeFile: (testId: string, name: string, data: Uint8Array) => invoke('files:write', testId, name, data),
  readFile: (testId: string, name: string) => invoke('files:read', testId, name),
  removeFiles: (testId: string, names: string[]) => invoke('files:remove', testId, names),
  openFile: (testId: string, name: string) => invoke('files:open', testId, name),
  showFile: (testId: string, name: string) => invoke('files:show', testId, name),
  placePdfs: (testId: string, items: unknown, sub?: string) => invoke('pdf:place', testId, items, sub),
  deleteTest: (testId: string) => invoke('test:delete', testId),
  pickFiles: (kind: string) => invoke('pick:files', kind),
  pickFolder: (current?: string) => invoke('pick:folder', current),

  buildPdf: (testId: string, outName: string, pages: unknown, dpi: number) => invoke('pdf:build', testId, outName, pages, dpi),
  buildCorrected: (testId: string, outName: string, script: unknown, student: string) => invoke('pdf:corrected', testId, outName, script, student),
  orientation: (jpeg: Uint8Array) => invoke('ocr:orientation', jpeg),
  ocrText: (jpeg: Uint8Array, dpi: number) => invoke('ocr:text', jpeg, dpi),

  scannerStatus: () => invoke('scanner:status'),
  discoverScanners: () => invoke('scanner:discover'),
  scan: (req: unknown) => invoke('scanner:scan', req),
  cancelScan: () => invoke('scanner:cancel'),

  exportExcel: (testId: string) => invoke('export:excel', testId),
  openExport: () => invoke('export:open'),
  backupNow: () => invoke('backup:now'),
  lastBackup: () => invoke('backup:last'),
  cloudFolders: () => invoke('backup:folders'),

  updateState: () => invoke('update:state'),
  checkForUpdate: () => invoke('update:check'),
  downloadUpdate: () => invoke('update:download'),
  installUpdate: () => invoke('update:install'),

  on: (event: string, cb: (payload: unknown) => void) => {
    const listener = (_e: IpcRendererEvent, payload: unknown): void => cb(payload)
    ipcRenderer.on(`event:${event}`, listener)
    return () => ipcRenderer.removeListener(`event:${event}`, listener)
  }
}

contextBridge.exposeInMainWorld('markdock', api)
