import { useState } from 'react'
import { Camera, FileText, Loader2, Plus, Trash2, Users } from 'lucide-react'
import type { ClassRoom, Student } from '@shared/types'
import { cleanError, uid, useApp } from '../state'
import { Empty, Field, Modal, timeAgo } from '../components'
import { parseRoster, toStudents } from '../lib/roster'
import { pdfToJpegs } from '../lib/pipeline'

/** Year → Class → Test. The class view has the class list and the class's tests. */
export function LibraryPage(): React.JSX.Element {
  const { library, updateLibrary, settings, saveSettings, scripts, go, toast } = useApp()
  const year = library.years.find((y) => y.id === settings?.currentYearId) ?? library.years.at(-1)
  const classes = library.classes.filter((c) => c.yearId === year?.id)
  const [classId, setClassId] = useState<string | null>(classes[0]?.id ?? null)
  const cls = classes.find((c) => c.id === classId) ?? classes[0]
  const [tab, setTab] = useState<'tests' | 'students'>('tests')
  const [newClass, setNewClass] = useState<string | null>(null)
  const [newYear, setNewYear] = useState<string | null>(null)
  const [newTest, setNewTest] = useState<{ name: string; date: string } | null>(null)

  const addClass = async (name: string): Promise<void> => {
    if (!year) return
    const c: ClassRoom = { id: uid(), yearId: year.id, name, students: [] }
    await updateLibrary((l) => ({ ...l, classes: [...l.classes, c] }))
    setClassId(c.id); setNewClass(null); setTab('students')
  }
  const addYear = async (name: string): Promise<void> => {
    const id = uid()
    await updateLibrary((l) => ({ ...l, years: [...l.years, { id, name }] }))
    await saveSettings({ currentYearId: id })
    setNewYear(null)
  }
  const addTest = async (): Promise<void> => {
    if (!cls || !newTest?.name.trim()) return
    const id = uid()
    await updateLibrary((l) => ({ ...l, tests: [...l.tests, { id, classId: cls.id, name: newTest.name.trim(), date: newTest.date || undefined, structure: { questions: [], total: null, confirmed: false, source: 'none' }, createdAt: Date.now() }] }))
    setNewTest(null)
    toast('Test created. Add its question paper, then scan the scripts.', 'ok')
    go({ page: 'test', testId: id })
  }

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Library</h1><p>Every class, its students and its tests, with marks, papers and scripts.</p></div>
        <div className="row">
          <select className="select" style={{ width: 160 }} value={year?.id ?? ''} onChange={(e) => void saveSettings({ currentYearId: e.target.value })}>
            {library.years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
          </select>
          <button className="btn" onClick={() => setNewYear('')}><Plus size={15} />New year</button>
        </div>
      </div>

      <div className="lib">
        <aside className="card" style={{ padding: 10 }}>
          <div className="list">
            {classes.map((c) => (
              <button key={c.id} className={cls?.id === c.id ? 'on' : ''} onClick={() => setClassId(c.id)}>
                <Users size={16} />{c.name}<span className="meta">{c.students.length}</span>
              </button>
            ))}
          </div>
          <button className="btn ghost" style={{ width: '100%', marginTop: 6 }} onClick={() => setNewClass('')}><Plus size={15} />Add class</button>
        </aside>

        <section className="stack">
          {!cls ? (
            <div className="card"><Empty icon={<Users size={30} />} title="No classes in this year">Add a class to get started.</Empty></div>
          ) : (
            <div className="card stack">
              <div className="card-head" style={{ marginBottom: 0 }}>
                <h2>{cls.name}</h2>
                {tab === 'tests' && <button className="btn primary" onClick={() => setNewTest({ name: '', date: new Date().toISOString().slice(0, 10) })}><Plus size={15} />New test</button>}
              </div>
              <div className="tabs">
                <button className={tab === 'tests' ? 'on' : ''} onClick={() => setTab('tests')}>Tests</button>
                <button className={tab === 'students' ? 'on' : ''} onClick={() => setTab('students')}>Students ({cls.students.length})</button>
              </div>
              {tab === 'tests' ? <TestList cls={cls} /> : <Roster cls={cls} />}
            </div>
          )}
        </section>
      </div>

      {newClass !== null && (
        <Modal title="Add a class" onClose={() => setNewClass(null)}>
          <Field label="Class name"><input className="input" autoFocus placeholder="e.g. Grade 10 A" value={newClass} onChange={(e) => setNewClass(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newClass.trim()) void addClass(newClass.trim()) }} /></Field>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={() => setNewClass(null)}>Cancel</button><button className="btn primary" disabled={!newClass.trim()} onClick={() => void addClass(newClass.trim())}>Add</button></div>
        </Modal>
      )}
      {newYear !== null && (
        <Modal title="New academic year" onClose={() => setNewYear(null)}>
          <Field label="Year"><input className="input" autoFocus placeholder="e.g. 2027-28" value={newYear} onChange={(e) => setNewYear(e.target.value)} /></Field>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={() => setNewYear(null)}>Cancel</button><button className="btn primary" disabled={!newYear.trim()} onClick={() => void addYear(newYear.trim())}>Create</button></div>
        </Modal>
      )}
      {newTest && (
        <Modal title={`New test for ${cls?.name}`} onClose={() => setNewTest(null)}>
          <Field label="Name"><input className="input" autoFocus placeholder="e.g. November mock, Paper 2" value={newTest.name} onChange={(e) => setNewTest({ ...newTest, name: e.target.value })} /></Field>
          <Field label="Date"><input className="input" type="date" value={newTest.date} onChange={(e) => setNewTest({ ...newTest, date: e.target.value })} /></Field>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={() => setNewTest(null)}>Cancel</button><button className="btn primary" disabled={!newTest.name.trim()} onClick={() => void addTest()}>Create test</button></div>
        </Modal>
      )}
    </div>
  )

  function TestList({ cls }: { cls: ClassRoom }): React.JSX.Element {
    const tests = library.tests.filter((t) => t.classId === cls.id).sort((a, b) => b.createdAt - a.createdAt)
    if (!tests.length) return <Empty icon={<FileText size={30} />} title="No tests yet">Create a test, add its question paper and mark scheme, then scan the marked scripts.</Empty>
    return (
      <table className="table">
        <thead><tr><th>Test</th><th>Date</th><th>Question paper</th><th>Scripts</th><th>To check</th><th>Created</th></tr></thead>
        <tbody>
          {tests.map((t) => (
            <tr key={t.id} className="click" onClick={() => go({ page: 'test', testId: t.id })}>
              <td><b>{t.name}</b></td>
              <td>{t.date ?? '–'}</td>
              <td>{t.questionPaper ? (t.structure.confirmed ? 'Added, confirmed' : 'Added') : <span className="muted">Not yet</span>}</td>
              <td>{scripts[t.id]?.length ?? 0}</td>
              <td>{scripts[t.id]?.filter((s) => s.status === 'check').length || '–'}</td>
              <td className="muted">{timeAgo(t.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  function Roster({ cls }: { cls: ClassRoom }): React.JSX.Element {
    const [paste, setPaste] = useState<string | null>(null)
    const [reading, setReading] = useState(false)
    const save = (students: Student[]): Promise<unknown> => updateLibrary((l) => ({ ...l, classes: l.classes.map((c) => (c.id === cls.id ? { ...c, students } : c)) }))
    const addRows = async (rows: { name: string; roll?: string | null }[]): Promise<void> => {
      const fresh = rows.filter((r) => !cls.students.some((s) => s.name.toLowerCase() === r.name.toLowerCase()))
      await save([...cls.students, ...toStudents(fresh)])
      toast(`Added ${fresh.length} student${fresh.length === 1 ? '' : 's'}`, 'ok')
    }
    const fromPhoto = async (): Promise<void> => {
      const files = await window.markdock.pickFiles('papers')
      if (!files.length) return
      setReading(true)
      try {
        const images: { name: string; data: Uint8Array }[] = []
        for (const f of files) {
          const pages = f.ext === '.pdf' ? await pdfToJpegs(f.bytes) : [f.bytes]
          pages.forEach((p) => images.push({ name: `page-${String(images.length + 1).padStart(2, '0')}.jpg`, data: p }))
        }
        const r = await window.markdock.readRoster(images)
        if (!r.ok) throw new Error(r.message)
        await addRows(r.data.students)
      } catch (e) { toast(cleanError(e), 'crit') } finally { setReading(false) }
    }
    return (
      <div className="stack">
        <div className="row">
          <button className="btn" onClick={() => setPaste('')}><Plus size={15} />Paste a list</button>
          <button className="btn" disabled={reading} onClick={() => void fromPhoto()}>{reading ? <Loader2 size={15} className="spin" /> : <Camera size={15} />}From a photo or PDF of the register</button>
        </div>
        {cls.students.length === 0 ? <Empty icon={<Users size={30} />} title="No students yet">Paste the class list or read it from a photo of the register.</Empty> : (
          <table className="table">
            <thead><tr><th style={{ width: 90 }}>Roll</th><th>Name</th><th>Also written as</th><th /></tr></thead>
            <tbody>
              {cls.students.map((s) => (
                <tr key={s.id}>
                  <td><input className="input" defaultValue={s.roll ?? ''} onBlur={(e) => void save(cls.students.map((x) => (x.id === s.id ? { ...x, roll: e.target.value || undefined } : x)))} /></td>
                  <td><input className="input" defaultValue={s.name} onBlur={(e) => { if (e.target.value.trim()) void save(cls.students.map((x) => (x.id === s.id ? { ...x, name: e.target.value.trim() } : x))) }} /></td>
                  <td className="muted small">{s.aliases.join(', ') || '–'}</td>
                  <td style={{ width: 40 }}><button className="btn ghost icon" title="Remove" onClick={() => void save(cls.students.filter((x) => x.id !== s.id))}><Trash2 size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {paste !== null && (
          <Modal title={`Add students to ${cls.name}`} onClose={() => setPaste(null)}>
            <textarea className="input" rows={12} autoFocus placeholder={'One student per line, e.g.\n1  Anika Ravi\n2  Arjun A R\nor copy the two columns from Excel.'} value={paste} onChange={(e) => setPaste(e.target.value)} />
            <span className="small muted">{parseRoster(paste).length} students found</span>
            <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={() => setPaste(null)}>Cancel</button><button className="btn primary" disabled={!parseRoster(paste).length} onClick={() => { void addRows(parseRoster(paste)); setPaste(null) }}>Add</button></div>
          </Modal>
        )}
      </div>
    )
  }
}
