import { useState } from 'react'
import { boundariesFor } from '@shared/marks'
import type { ClassRoom, GradeBoundary, Script, Test, TestStructure } from '@shared/types'
import { cleanError, useApp } from './state'
import { toStudents } from './lib/roster'
import { refreshIssues, rereadScript, splitScript } from './lib/review'

/** What the test tabs do to a test and its scripts. */
export interface TestOps {
  test: Test
  cls: ClassRoom
  list: Script[]
  boundaries: GradeBoundary[]
  busy: Record<string, boolean>
  patchTest: (patch: Partial<Test>) => Promise<void>
  saveStructure: (s: TestStructure) => Promise<void>
  /** Changes a script and works out again what needs checking. */
  patchScript: (id: string, fn: (s: Script) => Script) => Promise<void>
  /** Changes a script as it is (Looks right). */
  patchScriptRaw: (id: string, fn: (s: Script) => Script) => Promise<void>
  editMark: (scriptId: string, key: string, value: number | null) => void
  setStudent: (sc: Script, studentId: string | null) => Promise<void>
  /** Puts a new student on the class list (or finds the one with that name) and gives their id. */
  addStudent: (name: string) => Promise<string>
  reread: (sc: Script) => Promise<void>
  refile: (sc: Script, parts: { studentId: string | null; fromPage: number }[]) => Promise<void>
  deleteScript: (sc: Script) => Promise<void>
}

export function useTestOps(testId: string): TestOps | null {
  const { library, scripts, settings, updateLibrary, updateScripts, updateLearning, learning, syncPdfs, toast, ask } = useApp()
  const [busy, setBusy] = useState<Record<string, boolean>>({})
  const test = library.tests.find((t) => t.id === testId)
  const cls = library.classes.find((c) => c.id === test?.classId)
  if (!test || !cls || !settings) return null
  const list = scripts[testId] ?? []
  const mark = (id: string, on: boolean): void => setBusy((b) => ({ ...b, [id]: on }))

  const patchTest = async (patch: Partial<Test>): Promise<void> => { await updateLibrary((l) => ({ ...l, tests: l.tests.map((t) => (t.id === testId ? { ...t, ...patch } : t)) })) }
  const saveStructure = (s: TestStructure): Promise<void> => patchTest({ structure: s })
  const patchScript = async (id: string, fn: (s: Script) => Script): Promise<void> => {
    await updateScripts(testId, (all) => all.map((s) => (s.id === id ? refreshIssues(fn(s), test.structure, cls) : s)))
  }

  const patchScriptRaw = async (id: string, fn: (s: Script) => Script): Promise<void> => {
    await updateScripts(testId, (all) => all.map((s) => (s.id === id ? fn(s) : s)))
  }

  const editMark = (scriptId: string, key: string, value: number | null): void => {
    const sc = list.find((s) => s.id === scriptId)
    const prev = sc?.marks[key]
    if (prev && prev.value === value) return
    // Her corrections teach MarkDock how she writes (sent with every script).
    if (prev?.source === 'read' && prev.value !== value) void updateLearning((l) => ({ ...l, corrections: [...l.corrections, { at: Date.now(), testId, field: `mark:${key}`, read: String(prev.value), correct: String(value) }].slice(-500) }))
    void patchScript(scriptId, (s) => ({ ...s, marks: { ...s.marks, [key]: { ...(prev ?? {}), value, confidence: 'high', source: 'teacher' } } }))
  }

  const setStudent = async (sc: Script, studentId: string | null): Promise<void> => {
    // The spelling on the script is remembered for next time.
    if (studentId && sc.readName) {
      await updateLibrary((l) => ({ ...l, classes: l.classes.map((c) => (c.id === cls.id ? { ...c, students: c.students.map((st) => (st.id === studentId && st.name !== sc.readName && !st.aliases.includes(sc.readName!) ? { ...st, aliases: [...st.aliases, sc.readName!] } : st)) } : c)) }))
    }
    await patchScript(sc.id, (s) => ({ ...s, studentId }))
    await syncPdfs(testId)
  }

  const addStudent = async (name: string): Promise<string> => {
    const [fresh] = toStudents([{ name: name.trim() }])
    let id = fresh.id
    await updateLibrary((l) => ({ ...l, classes: l.classes.map((c) => {
      if (c.id !== cls.id) return c
      const there = c.students.find((s) => s.name.toLowerCase() === fresh.name.toLowerCase())
      if (there) { id = there.id; return c }
      return { ...c, students: [...c.students, fresh] }
    }) }))
    return id
  }

  const readOne = async (sc: Script, keepStudent: boolean): Promise<void> => {
    mark(sc.id, true)
    await updateScripts(testId, (all) => all.map((s) => (s.id === sc.id ? { ...s, status: 'reading' } : s)))
    try {
      const lib = await window.markdock.library()
      const fresh = lib.tests.find((t) => t.id === testId) ?? test
      let next = await rereadScript(sc, fresh, cls, learning, saveStructure)
      if (keepStudent) next = refreshIssues({ ...next, studentId: sc.studentId }, fresh.structure, cls)
      next = { ...next, readAt: Date.now() }
      await updateScripts(testId, (all) => all.map((s) => (s.id === sc.id ? next : s)))
    } catch (e) {
      await updateScripts(testId, (all) => all.map((s) => (s.id === sc.id ? { ...sc, status: 'error', issues: [{ kind: 'other', message: `Claude couldn’t read this script: ${cleanError(e)}` }] } : s)))
      toast('Claude couldn’t read the script.', 'crit', { sub: cleanError(e) })
    } finally { mark(sc.id, false) }
  }

  const reread = async (sc: Script): Promise<void> => {
    await readOne(sc, false)
    await syncPdfs(testId)
  }

  const refile = async (sc: Script, parts: { studentId: string | null; fromPage: number }[]): Promise<void> => {
    const made = splitScript(sc, parts)
    // A PDF per student: the old one held everyone's pages.
    if (sc.pdf) await window.markdock.removeFiles(testId, [sc.pdf])
    for (const p of made) { p.pdf = `scripts/${p.id}.pdf`; await window.markdock.buildPdf(testId, p.pdf, p.pages, 170) }
    await updateScripts(testId, (all) => all.flatMap((s) => (s.id === sc.id ? made : [s])))
    await syncPdfs(testId)
    for (const p of made) await readOne(p, true)
    await syncPdfs(testId)
  }

  const deleteScript = async (sc: Script): Promise<void> => {
    const who = cls.students.find((s) => s.id === sc.studentId)?.name ?? 'this script'
    const ok = await ask({ title: `Delete ${who === 'this script' ? 'this script' : `${who}’s script`}?`, confirm: 'Delete script', danger: true, body: <p>Its pages, marks and PDF are deleted. This can’t be undone.</p> })
    if (!ok) return
    await updateScripts(testId, (all) => all.filter((s) => s.id !== sc.id))
    await window.markdock.removeFiles(testId, [...sc.pages.map((p) => p.file), ...(sc.pdf ? [sc.pdf] : [])])
    toast('Script deleted', 'ok')
  }

  return {
    test, cls, list, boundaries: boundariesFor(test, settings.gradeBoundaries), busy,
    patchTest, saveStructure, patchScript, patchScriptRaw, editMark, setStudent, addStudent, reread, refile, deleteScript
  }
}
