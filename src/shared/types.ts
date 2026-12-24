/* MarkDock data model. Everything lives in the library folder as JSON, so a
   copy of that folder is a complete backup. */

export type Confidence = 'high' | 'medium' | 'low'

export interface Year { id: string; name: string }

export interface Student {
  id: string
  name: string
  roll?: string
  /** Other spellings seen on papers and confirmed by the teacher. */
  aliases: string[]
}

export interface ClassRoom {
  id: string
  yearId: string
  name: string
  subject?: string
  students: Student[]
}

export interface Part { id: string; label: string; max: number | null }

export interface Question {
  /** "1", "2"... */
  id: string
  label: string
  max: number | null
  parts: Part[]
  /** Extended writing (essay, letter, composition): gets line-by-line analysis in phase 2. */
  essay?: boolean
  /** What the question asks, from the question paper. */
  prompt?: string
}

export interface TestStructure {
  questions: Question[]
  total: number | null
  /** Questions where the student answers only some (e.g. "answer one of 2-5"). */
  choiceNote?: string
  confirmed: boolean
  source: 'question-paper' | 'answer-scripts' | 'manual' | 'none'
}

export interface StoredFile { file: string; pages: number; addedAt: number }

export interface Test {
  id: string
  classId: string
  name: string
  date?: string
  paperCode?: string
  questionPaper?: StoredFile
  markScheme?: StoredFile
  structure: TestStructure
  createdAt: number
  /** This test's own grade boundaries; set from the Settings defaults when the test is made. */
  gradeBoundaries?: GradeBoundary[]
}

/** A rectangle on a page image, in that image's pixels. */
export interface Box { x: number; y: number; w: number; h: number }

export interface MarkCell {
  value: number | null
  confidence: Confidence
  source: 'read' | 'teacher' | 'computed'
  page?: number
  box?: Box
  note?: string
}

export interface ScriptPage {
  /** File name inside the test's pages folder. */
  file: string
  width: number
  height: number
  blank: boolean
  /** Share of the page that is red ink (teacher's marking). */
  redInk: number
}

export type ScriptStatus = 'queued' | 'reading' | 'ok' | 'check' | 'error'

export interface Issue {
  kind: 'name' | 'sum' | 'unreadable' | 'unmarked' | 'structure' | 'limit' | 'filing' | 'other'
  message: string
  question?: string
  /** The page (0-based) it is on. For 'filing': where a second student's pages seem to start. */
  page?: number
  /** Where on that page, if Claude could point to it. */
  box?: Box
  resolved?: boolean
}

export interface Script {
  id: string
  testId: string
  batchId: string
  studentId: string | null
  readName: string | null
  nameConfidence: Confidence
  /** Where the name is written. */
  nameAt?: { page: number; box: Box }
  pages: ScriptPage[]
  /** Student's answers as one PDF, relative to the test folder. */
  pdf?: string
  /** Keys: part id ("1a"), question id ("1") or "total". */
  marks: Record<string, MarkCell>
  /** Keys: question id; teacher's written comments for that question. */
  remarks: Record<string, string>
  overallRemark: string
  status: ScriptStatus
  issues: Issue[]
  createdAt: number
  readAt?: number
  /** Questions the student attempted (for "answer one of" papers). */
  attempted?: string[]
}

export interface Library {
  version: 1
  years: Year[]
  classes: ClassRoom[]
  tests: Test[]
}

export interface GradeBoundary { grade: string; min: number }

export interface Settings {
  libraryDir: string
  backupDir: string
  scannerHost: string
  claudePath: string
  model: 'default' | 'sonnet' | 'opus'
  setupDone: boolean
  gradeBoundaries: GradeBoundary[]
  currentYearId?: string
  /** Where she was last, so the app reopens there. */
  lastView?: LastView
}

export type TestTab = 'marks' | 'scan' | 'check' | 'paper'
export interface LastView { kind: 'class' | 'test' | 'needs' | 'settings'; id?: string; tab?: TestTab }

export interface Correction {
  at: number
  testId: string
  field: string
  read: string
  correct: string
}

export interface Learning {
  corrections: Correction[]
  /** Short notes about the teacher's habits, written from her corrections. */
  notes: string[]
}

export interface ClaudeStatus {
  found: boolean
  path: string | null
  version: string | null
  signedIn: boolean | null
  message?: string
}

export interface QueueState {
  running: boolean
  pausedUntil: number | null
  pauseReason: string | null
  pending: number
  current: string | null
}
