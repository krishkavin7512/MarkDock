import type { MarkingGuide, Settings, TestStructure } from '@shared/types'
import type { ClaudeJob, JobImage } from './claude'

/**
 * Marking scripts the teacher hasn't marked. Once per test, the question paper,
 * mark scheme and insert are written out as a marking guide. Each script is
 * then marked from that text, so the papers' pages aren't sent again for
 * every student.
 */

/**
 * Measured on real scripts (29 Dec 2026). Opus 5.6 at low effort finds the most
 * mistakes and puts them on the right words; Sonnet 5.6 costs about half as
 * much and is sometimes a word off. Haiku missed most mistakes. The names are
 * exact because "opus" can mean an older version in the installed Claude Code;
 * the short name is only tried when the exact one isn't available.
 */
const MODELS = { opus: ['claude-opus-5-6', 'opus'], sonnet: ['claude-sonnet-5-6', 'sonnet'] } as const
export const markModel = (s: Settings): Pick<ClaudeJob, 'model' | 'spareModel' | 'effort'> => { const [model, spareModel] = MODELS[s.markModel ?? 'opus']; return { model, spareModel, effort: 'low' } }

type Size = { width: number; height: number }
const conf = { type: 'string', enum: ['high', 'medium', 'low'] }
const boxOf = { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } }, required: ['x', 'y', 'w', 'h'] }
const boxOrNull = { ...boxOf, type: ['object', 'null'] }
const obj = (properties: Record<string, object>): object => ({ type: 'object', properties, required: Object.keys(properties) })
const list = (items: object): object => ({ type: 'array', items })
const str = { type: 'string' }, strOrNull = { type: ['string', 'null'] }, num = { type: 'number' }, int = { type: 'integer' }

const structureText = (s: TestStructure): string => [
  ...s.questions.map((q) => `- ${q.id}: ${q.label}${q.max !== null ? `, max ${q.max}` : ''}${q.parts.length ? `; marked in parts ${q.parts.map((p) => `${p.id} = ${p.label}${p.max !== null ? ` (max ${p.max})` : ''}`).join(', ')}` : ''}`),
  s.total !== null ? `- Paper total: ${s.total}` : '', s.choiceNote ? `- Choice: ${s.choiceNote}` : ''
].filter(Boolean).join('\n')

/* ------------------------------------------------------------------ the marking guide */

export function guideJob(qp: JobImage[], ms: JobImage[], insert: JobImage[], structure: TestStructure): ClaudeJob {
  const names = (l: JobImage[]): string => l.map((f) => f.name).join(', ')
  return {
    title: 'Read the mark scheme',
    images: [...qp, ...ms, ...insert],
    model: MODELS.sonnet[0], spareModel: MODELS.sonnet[1], effort: 'low',
    schema: obj({
      rules: str, texts: str,
      questions: list(obj({ id: str, task: str, criteria: list(obj({ key: str, label: str, max: { type: ['number', 'null'] }, levels: str })), notes: str, needsTexts: { type: 'boolean' } }))
    }),
    prompt: [
      'Write out a marking guide for this exam. An examiner who never sees these pages will mark every student from your guide alone, so nothing that decides a mark may be missing.',
      `Question paper pages: ${names(qp)}.`, `Mark scheme pages: ${names(ms)}.`,
      insert.length ? `Insert (reading texts) pages: ${names(insert)}.` : 'No insert was given.',
      `The test's questions, with the ids to use:\n${structureText(structure)}`,
      'questions: one entry per question id above.',
      '- task: what the student is asked to do, in full: the instructions, every bullet point, the form and audience, the word count, and any words that must be included.',
      '- criteria: one entry per thing that gets its own mark. key = the part id ("1a", "1r"), or the question id when the question has no parts. levels = everything the mark scheme says about awarding it: for a level or band table, every level with its mark range and its complete descriptor; for point marking, every acceptable answer, alternatives, what to reject, and how many marks each is worth. When several questions share a table, write it in full once and in the others say "As for <key>".',
      '- notes: the rest of the guidance for that question: indicative content, common errors, limits such as "no more than 6 marks if ...", what to do with short or irrelevant answers.',
      '- needsTexts: true when the question can only be marked fully by someone who knows the insert or a reading text that is not printed on the question paper.',
      'rules: the marking principles that apply to the whole paper and change what mark is given (positive marking, best fit, how to choose within a level). Leave out administration.',
      insert.length ? 'texts: for each text in the insert, its title and then every idea, fact, opinion and implied attitude a student could use, as short numbered points in your own words, in order. Include anything a question refers to by line or paragraph.' : 'texts: an empty string.'
    ].join('\n')
  }
}

/** The guide as the examiner's standing instructions (the same for every script, so Claude caches it). */
export function guideText(g: MarkingGuide, s: TestStructure): string {
  return [
    'You are also the examiner for the test below. This is its marking guide.',
    `# The test\n${structureText(s)}`,
    g.rules ? `# Marking principles\n${g.rules}` : '',
    g.texts ? `# Reading texts the students had\n${g.texts}` : '',
    ...g.questions.map((q) => [
      `# Question ${q.id}`, q.task,
      ...q.criteria.map((c) => `## ${c.key}: ${c.label}${c.max !== null ? `, out of ${c.max}` : ''}\n${c.levels}`),
      q.notes ? `## Notes\n${q.notes}` : ''
    ].filter(Boolean).join('\n'))
  ].filter(Boolean).join('\n\n')
}

/* ------------------------------------------------------------------ marking one script */

export function correctJob(images: JobImage[], sizes: Size[], structure: TestStructure, guide: MarkingGuide, pages: { total: number; sent: number[] }): ClaudeJob {
  return {
    title: 'Mark a script',
    images,
    system: guideText(guide, structure),
    schema: obj({
      studentName: strOrNull, nameConfidence: conf, nameAt: { ...obj({ page: int, box: boxOf }), type: ['object', 'null'] },
      attempted: list(str),
      fixes: list(obj({ question: str, page: int, box: { type: 'array', items: int, minItems: 4, maxItems: 4 }, wrote: str, better: str, why: str, kind: { type: 'string', enum: ['error', 'improve'] } })),
      marks: list(obj({ key: str, reason: str, mark: num, confidence: conf })),
      remarks: list(obj({ question: str, text: str, endPage: int, endY: int })),
      overall: str,
      problems: list(obj({ text: str, page: { type: ['integer', 'null'] }, box: boxOrNull }))
    }),
    prompt: [
      `These are pages of ONE student's answer script. Nobody has marked it yet: ${images.map((im, i) => `${im.name} (${sizes[i].width}x${sizes[i].height} px)`).join(', ')}.`,
      pages.sent.length < pages.total ? `The script has ${pages.total} pages. You are shown script pages ${pages.sent.join(', ')}, in that order; the others have no handwriting on them.` : '',
      'Mark it from the marking guide, and correct it line by line. Read every handwritten line first. Text the student crossed out is not part of the answer.',
      '',
      'fixes: go through every line, in reading order, and list what needs correcting.',
      '- kind "error": spelling, punctuation, capital letters, grammar, tense, wrong word, missing word, sentence boundaries; and in short-answer questions, a wrong or incomplete answer.',
      '- kind "improve": correct but weak where a change would earn marks (vague or repeated wording, an undeveloped idea, a clumsy sentence). Choose the most useful few on each page, not every sentence.',
      '- Correct lines get no entry. Do not invent errors: if you cannot read a word, or it may just be untidy handwriting, leave it out. British and American spellings are both fine.',
      '- wrote = the exact words on the page, mistake included, as few as make the point (usually 1 to 6). better = what replaces exactly those words. why = the reason in a few plain words for the student ("comma splice: two full sentences").',
      '- page = the 1-based page in the list above. box = [x, y, w, h], a tight rectangle around just those words in that page image\'s pixels, x and y from the top-left corner. When the words run over the end of a line, box only the part on the first line.',
      '',
      'marks: a mark for every criterion of every question the student answered, using the keys in the guide. Give question totals only for questions without parts; MarkDock adds up the rest.',
      '- Give the reason before the mark: name the level that fits best and the evidence in this answer that puts it there rather than one level higher or lower. One or two sentences.',
      '- Judge the whole answer against the descriptors, as the guide says. Give credit for what is there. Do not take marks off per mistake unless the guide does, and use the full range of marks.',
      '- If the paper asks for one of several questions, mark the one the student chose. A question they did not attempt gets no marks and no remark.',
      '- confidence: "low" when the handwriting or the guide leaves you unsure by more than a mark or two.',
      '',
      'remarks: for each question answered, two or three sentences to the student ("You ..."): what works, naming something they wrote, then the one or two things that would raise the mark most. endPage and endY = the page and height (y, in pixels) of the last line of that answer. overall = the same for the whole script. Warm, plain and specific.',
      'attempted = ids of the questions answered. studentName = the name as written, nameAt = where it is, or null.',
      'problems = only what the teacher must look at: an answer you could not read, pages that seem to be missing or belong to someone else, a question answered twice. Call pages by their script page number. An empty list is normal.'
        + (!guide.texts && guide.questions.some((q) => q.needsTexts) ? ' The teacher knows you were not given the reading texts: do not mention it.' : '')
    ].filter((l, i, a) => l || a[i - 1]).join('\n')
  }
}
