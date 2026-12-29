import { applyCorrection, guideKey, missingForMarking, pagesToMark } from '@shared/correcting'
import type { ClassRoom, MarkingGuide, Script, Test } from '@shared/types'
import { resized } from './imaging'
import { paperImages, readPapers, toStructure } from './papers'

/** Marking scripts nobody has marked: the test's marking guide, then one script at a time. */

const SEND_WIDTH = 1100
const GUIDE = 'papers/guide.json'

/** The guide written out from the papers: the stored one while the papers are the same, otherwise made again. */
export async function markingGuide(test: Test, patchTest: (p: Partial<Test>) => Promise<void>): Promise<MarkingGuide> {
  if (missingForMarking(test).length) throw new Error(`the ${missingForMarking(test).join(' and the ')} isn’t there. Add it on the Paper tab.`)
  const madeFor = guideKey(test)
  const stored = await window.markdock.readFile(test.id, GUIDE).then((b) => JSON.parse(new TextDecoder().decode(b)) as MarkingGuide).catch(() => null)
  if (stored?.madeFor === madeFor) return stored
  const res = await window.markdock.makeGuide(
    await paperImages(test.id, 'questionPaper', test.questionPaper!.pages), await paperImages(test.id, 'markScheme', test.markScheme!.pages),
    await paperImages(test.id, 'insert', test.insert?.pages ?? 0), test.structure)
  if (!res.ok) throw new Error(`the mark scheme couldn’t be read. ${res.message}`)
  if (!res.data.questions.some((q) => q.criteria.length)) throw new Error('no marking criteria were found in the mark scheme. Check the file on the Paper tab.')
  const guide: MarkingGuide = { ...res.data, madeFor }
  await window.markdock.writeFile(test.id, GUIDE, new TextEncoder().encode(JSON.stringify(guide)))
  await patchTest({ needsInsert: guide.questions.filter((q) => q.needsTexts).map((q) => q.id) })
  return guide
}

/**
 * What marking needs, from the library as it is now: the questions (read from
 * the papers here if that hasn't happened yet) and the marking guide.
 */
export async function readyToMark(testId: string, patchTest: (p: Partial<Test>) => Promise<void>): Promise<{ test: Test; guide: MarkingGuide }> {
  let test = (await window.markdock.library()).tests.find((t) => t.id === testId)
  if (!test) throw new Error('This test is no longer in the library.')
  if (!test.structure.questions.length && !missingForMarking(test).length) {
    const r = await readPapers(testId, test.questionPaper!.pages, test.markScheme!.pages)
    if (!r.ok) throw new Error(`the questions couldn’t be read from the paper. ${r.message}`)
    const patch = { structure: toStructure(r.data), needsInsert: r.data.needsInsert }
    await patchTest(patch)
    test = { ...test, ...patch }
  }
  return { test, guide: await markingGuide(test, patchTest) }
}

export async function correctScript(sc: Script, test: Test, cls: ClassRoom, guide: MarkingGuide): Promise<Script> {
  const idx = pagesToMark(sc.pages)
  const images = await Promise.all(idx.map(async (i, k) => {
    const r = await resized(await window.markdock.readFile(test.id, sc.pages[i].file), SEND_WIDTH, 0.82)
    return { name: `page-${String(k + 1).padStart(2, '0')}.jpg`, data: r.data, width: r.width, height: r.height }
  }))
  const res = await window.markdock.correctScript(images.map(({ name, data }) => ({ name, data })), images.map(({ width, height }) => ({ width, height })), test.structure, guide, { total: sc.pages.length, sent: idx.map((i) => i + 1) })
  if (!res.ok) throw new Error(res.message)
  return applyCorrection(sc, res.data, idx, idx.map((i, k) => sc.pages[i].width / images[k].width), test.structure, cls)
}
