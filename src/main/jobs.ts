import type { Question, TestStructure } from '@shared/types'
import type { PageInfo, RosterAnswer, ScriptAnswer, StructureAnswer } from '@shared/ai'
import type { ClaudeJob, JobImage } from './claude'

/**
 * The jobs MarkDock gives Claude, each with the exact shape of answer it
 * expects back. Page images are numbered page-01.jpg, page-02.jpg... and the
 * prompt states their size, so returned boxes are in those images' pixels.
 */

export type { PageInfo, RosterAnswer, ScriptAnswer, StructureAnswer }

const conf = { type: 'string', enum: ['high', 'medium', 'low'] }
const box = { type: ['object', 'null'], properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } }, required: ['x', 'y', 'w', 'h'] }

const pageList = (images: JobImage[], sizes: { width: number; height: number }[]): string =>
  images.map((im, i) => `${im.name} (${sizes[i]?.width ?? '?'}x${sizes[i]?.height ?? '?'} px)`).join(', ')

export const pageName = (i: number): string => `page-${String(i + 1).padStart(2, '0')}.jpg`

/* ------------------------------------------------------------------ test structure */

export function structureJob(qp: JobImage[], ms: JobImage[]): ClaudeJob {
  const files = [...qp, ...ms]
  return {
    title: 'Read the question paper',
    images: files,
    schema: {
      type: 'object',
      properties: {
        paperTitle: { type: ['string', 'null'] }, paperCode: { type: ['string', 'null'] }, total: { type: ['number', 'null'] },
        choiceNote: { type: ['string', 'null'] }, needsInsert: { type: 'array', items: { type: 'string' } },
        questions: { type: 'array', items: { type: 'object', properties: {
          id: { type: 'string' }, label: { type: 'string' }, max: { type: ['number', 'null'] }, essay: { type: 'boolean' }, prompt: { type: ['string', 'null'] },
          parts: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, label: { type: 'string' }, max: { type: ['number', 'null'] } }, required: ['id', 'label', 'max'] } }
        }, required: ['id', 'label', 'max', 'essay', 'prompt', 'parts'] } }
      },
      required: ['paperTitle', 'paperCode', 'total', 'choiceNote', 'needsInsert', 'questions']
    },
    prompt: [
      `These are an exam's question paper${ms.length ? ' and mark scheme' : ''}.`,
      qp.length ? `Question paper pages: ${qp.map((f) => f.name).join(', ')}.` : '',
      ms.length ? `Mark scheme pages: ${ms.map((f) => f.name).join(', ')}.` : '',
      'Work out the marking structure: every question, its parts (a, b, i, ii...), and the maximum marks for each, usually printed in brackets like [2] or stated in the instructions or mark scheme.',
      'Use ids like "1", "2" for questions and "1a", "1b", "2ai" for parts. Give the paper total.',
      'Mark essay-type questions (extended writing such as an essay, letter, article, speech, story or composition) with essay = true and put the task in prompt.',
      'When the mark scheme splits a question\'s marks into assessment components instead of parts (for example 15 for Reading and 25 for Writing, or 16 for Content and Structure and 24 for Style and Accuracy), make each component a part: id = question id + a short lowercase code from the component\'s first letter ("1r", "1w", "2c", "2s"), label = the component\'s name, max = its marks.',
      'If candidates answer only some questions (for example "answer one question from Section B"), say so in choiceNote and use the per-question maximum.',
      'needsInsert = ids of the questions that send candidates to a separate insert or reading booklet whose text is not printed on these pages; an empty list if none.',
      'Use null for any maximum you cannot find.'
    ].filter(Boolean).join('\n')
  }
}

export const toStructure = (a: StructureAnswer, source: TestStructure['source']): TestStructure => ({
  total: a.total, choiceNote: a.choiceNote ?? undefined, confirmed: false, source,
  questions: a.questions.map((q): Question => ({ id: q.id, label: q.label || `Q${q.id}`, max: q.max, essay: q.essay, prompt: q.prompt ?? undefined, parts: q.parts.map((p) => ({ id: p.id, label: p.label || p.id, max: p.max })) }))
})

/* ------------------------------------------------------------------ sorting a batch into students */

export function classifyJob(thumbs: JobImage[]): ClaudeJob {
  return {
    title: 'Sort pages into students',
    images: thumbs,
    schema: { type: 'object', properties: { pages: { type: 'array', items: { type: 'object', properties: {
      index: { type: 'integer' }, kind: { type: 'string', enum: ['first-page', 'answer', 'blank', 'question-paper', 'other'] },
      studentName: { type: ['string', 'null'] }, upsideDown: { type: 'boolean' }, printedPage: { type: ['integer', 'null'] }, handwriting: { type: 'boolean' }
    }, required: ['index', 'kind', 'studentName', 'upsideDown', 'printedPage', 'handwriting'] } } }, required: ['pages'] },
    prompt: [
      `These ${thumbs.length} small images are scanned pages of several students' answer scripts, in scan order: ${thumbs.map((t, i) => `${i + 1} = ${t.name}`).join(', ')}.`,
      'For each page give: its index (1-based, in the order listed); kind: "first-page" if it starts a student\'s script (a cover or first page with the candidate\'s name, or the first answer page where a name is written), "answer" for other written pages, "blank", "question-paper" for printed question pages, or "other";',
      'studentName: the handwritten name if one appears on that page, else null; upsideDown: true if the page is upside down; printedPage: the page number printed on the booklet (not handwritten), else null; handwriting: true if the student wrote anything on the page, even a few faint lines, false if there is only printing or empty ruled lines.'
    ].join('\n')
  }
}

/* ------------------------------------------------------------------ reading a marked script */

export function scriptJob(images: JobImage[], sizes: { width: number; height: number }[], structure: TestStructure, notes: string[], pages?: { total: number; sent: number[] }): ClaudeJob {
  const known = structure.questions.length
    ? structure.questions.map((q) => `${q.id}${q.max !== null ? ` (max ${q.max})` : ''}${q.parts.length ? `: parts ${q.parts.map((p) => `${p.id}${p.max !== null ? ` (max ${p.max})` : ''}`).join(', ')}` : ''}`).join('; ')
    : ''
  return {
    title: 'Read the marks',
    images,
    schema: {
      type: 'object',
      properties: {
        studentName: { type: ['string', 'null'] }, nameConfidence: conf,
        nameAt: { type: ['object', 'null'], properties: { page: { type: 'integer' }, box: { ...box, type: 'object' } }, required: ['page', 'box'] },
        attempted: { type: 'array', items: { type: 'string' } },
        marks: { type: 'array', items: { type: 'object', properties: {
          key: { type: 'string' }, value: { type: ['number', 'null'] }, max: { type: ['number', 'null'] }, page: { type: 'integer' }, box, confidence: conf, note: { type: ['string', 'null'] }
        }, required: ['key', 'value', 'max', 'page', 'box', 'confidence', 'note'] } },
        remarks: { type: 'array', items: { type: 'object', properties: { question: { type: ['string', 'null'] }, text: { type: 'string' }, page: { type: 'integer' } }, required: ['question', 'text', 'page'] } },
        summary: { type: 'string' },
        problems: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, page: { type: ['integer', 'null'] }, box }, required: ['text', 'page', 'box'] } }
      },
      required: ['studentName', 'nameConfidence', 'nameAt', 'attempted', 'marks', 'remarks', 'summary', 'problems']
    },
    prompt: [
      `These are pages of ONE student's answer script that the teacher has marked by hand, usually in red: ${pageList(images, sizes)}.`,
      pages && pages.sent.length < pages.total ? `The script has ${pages.total} pages. You are shown only the first page and the pages with her marking on them (script pages ${pages.sent.join(', ')}, in that order). The pages left out have no red ink on them, so do not report them as missing.` : '',
      known ? `The test's questions are: ${known}. Use exactly these ids as keys.` : 'The marking structure is not known yet: use ids like "1", "2" for questions and "1a", "1b" for parts, as written on the script, and report any maximum you can see (e.g. "/15" or "[15]").',
      'The teacher writes marks as numbers, often circled, in the margin next to each part or question and/or at the end of an answer. She may write a mark for each part AND a circled total for the whole question (for example a circled 1 by 1a, a circled 1 by 1b and a circled 2 for question 1), or only the question total. Report every mark she wrote:',
      '- key = the part id ("1a") for a part mark, the question id ("1") for a mark that covers the whole question, and "total" for an overall total on the script. Do not add up marks yourself; report only what is written.',
      '- On essay questions she may write a mark per assessment component (for example "R 11" and "W 19", or "C 12" and "S 18", sometimes as 11/15). Report each as its matching part (e.g. "1r", "1w", "2c", "2s").',
      '- Ignore printed marks such as [2] or "/25" on the question paper, and ticks or crosses without a number.',
      '- page = the 1-based page number in the list above; box = a rectangle around the written mark in that page image\'s pixels (x, y from the top-left corner, w, h), or null.',
      '- confidence: "high" only when the digit is clearly legible; note anything odd (crossed out and rewritten, half marks, a tick without a number).',
      'Also give: the student\'s name as written, and nameAt = where it is written (page and box as above, or null); attempted = the questions the student answered; remarks = each comment the teacher wrote in words, such as "Thesis is too straightforward" (her exact words, with the question it belongs to, or null if it is about the whole script; leave out single-word spelling or grammar corrections and ticks); summary = one or two sentences for the teacher\'s records on how the student did, based on her marks and comments; problems = anything that needs the teacher\'s attention (an answered question with no mark, an unreadable mark, pages that seem to be missing), each with its text, and the page and box of the place it is about (as above; null if it is not about one place). In the text, call pages by their script page number.',
      'Keep problems for things she has to act on; an empty list is normal. Do NOT list: a question or component without separate part marks when the question has its own total (many teachers write only the total); questions the student did not choose; a mark written as a sum such as "18+2" when the result is clear; word counts, stray lines or corrections you could not read; a mark you already gave "low" confidence (it is flagged by itself). Do list a mark that was written over when it could be two different numbers.',
      notes.length ? `Notes from this teacher's earlier corrections (follow them):\n- ${notes.join('\n- ')}` : ''
    ].filter(Boolean).join('\n')
  }
}

/* ------------------------------------------------------------------ class list from a photo */

export function rosterJob(images: JobImage[]): ClaudeJob {
  return {
    title: 'Read the class list',
    images,
    schema: { type: 'object', properties: { students: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, roll: { type: ['string', 'null'] } }, required: ['name', 'roll'] } } }, required: ['students'] },
    prompt: `These images show a class list or register: ${images.map((i) => i.name).join(', ')}. List every student's full name exactly as written, with their roll or admission number if there is one, in the order shown. Skip headings, teachers' names and totals.`
  }
}
