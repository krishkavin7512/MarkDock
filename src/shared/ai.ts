import type { Confidence } from './types'

/** Shapes of Claude's answers, shared by the main process (which asks) and the window (which uses them). */

export type ClaudeResult<T> =
  | { ok: true; data: T; seconds: number }
  | { ok: false; kind: 'missing' | 'auth' | 'limit' | 'timeout' | 'error'; message: string; resetAt?: number }

export interface StructureAnswer {
  paperTitle: string | null
  paperCode: string | null
  total: number | null
  choiceNote: string | null
  questions: { id: string; label: string; max: number | null; essay: boolean; prompt: string | null; parts: { id: string; label: string; max: number | null }[] }[]
}

export interface PageInfo { index: number; kind: 'first-page' | 'answer' | 'blank' | 'question-paper' | 'other'; studentName: string | null; upsideDown: boolean; printedPage: number | null }

export interface ScriptAnswer {
  studentName: string | null
  nameConfidence: Confidence
  nameAt?: { page: number; box: { x: number; y: number; w: number; h: number } } | null
  attempted: string[]
  marks: { key: string; value: number | null; max: number | null; page: number; box: { x: number; y: number; w: number; h: number } | null; confidence: Confidence; note: string | null }[]
  remarks: { question: string | null; text: string; page: number }[]
  summary: string
  problems: { text: string; page: number | null; box: { x: number; y: number; w: number; h: number } | null }[]
}

export interface RosterAnswer { students: { name: string; roll: string | null }[] }
