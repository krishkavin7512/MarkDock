import { useState } from 'react'
import { Camera, Check, ChevronRight, ClipboardPaste, FileText, MoreHorizontal, Pencil, Plus, Trash2, Users, X } from 'lucide-react'
import { paperTotal, percentage, stats, structureTotal } from '@shared/marks'
import type { ClassRoom, Student } from '@shared/types'
import { cleanError, needsCheck, useApp } from '../state'
import { Empty, Field, fmtDate, IconBtn, Menu, Modal, plural, Spinner } from '../components'
import { parseRoster, toStudents } from '../lib/roster'
import { pdfToJpegs } from '../lib/pipeline'

/** A class: its tests and its students. Rename and Delete sit in the ⋯ menu. */
export function ClassPage({ classId, tab: initialTab }: { classId: string; tab?: 'tests' | 'students' }): React.JSX.Element {
  const { library, updateLibrary, year, scripts, go, openNewTest, ask, deleteClass, syncPdfs, toast } = useApp()
  const cls = library.classes.find((c) => c.id === classId)
  const [tab, setTab] = useState<'tests' | 'students'>(initialTab ?? 'tests')
  const [rename, setRename] = useState<string | null>(null)
  if (!cls) return <Empty icon={<Users size={28} />} title="This class is no longer here" />
  const tests = library.tests.filter((t) => t.classId === cls.id).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.createdAt - a.createdAt)

  const doRename = async (name: string): Promise<void> => {
    await updateLibrary((l) => ({ ...l, classes: l.classes.map((c) => (c.id === cls.id ? { ...c, name } : c)) }))
    setRename(null)
    for (const t of tests) await syncPdfs(t.id)
  }
  const doDelete = async (): Promise<void> => {
    const n = tests.reduce((a, t) => a + (scripts[t.id]?.length ?? 0), 0)
    const ok = await ask({
      title: `Delete ${cls.name}?`, confirm: 'Delete class', danger: true,
      body: <>
        <p>This deletes {tests.length ? <><b style={{ color: 'var(--ink)' }}>{plural(tests.length, 'test')}</b> and <b style={{ color: 'var(--ink)' }}>{plural(n, 'script')}</b>, with their marks and PDFs, and </> : ''}its {plural(cls.students.length, 'student')}. This can’t be undone.</p>
        <p className="hint">The backup keeps a copy until it next updates.</p>
      </>
    })
    if (!ok) return
    try { await deleteClass(cls.id); toast(`${cls.name} deleted`, 'ok') } catch (e) { toast(cleanError(e), 'crit') }
  }

  return (
    <>
      <header className="ph">
        <div className="ph-row">
          <div>
            <h1>{cls.name}</h1>
            <p className="meta">{year?.name} · {plural(cls.students.length, 'student')} · {tests.length ? plural(tests.length, 'test') : 'no tests yet'}</p>
          </div>
          <div className="acts">
            <button type="button" className="btn" onClick={() => openNewTest({ classId: cls.id })}><Plus size={15} />New test</button>
            <Menu button={(t) => <IconBtn icon={<MoreHorizontal size={15} />} tip="More" left onClick={t} />} items={[
              { label: 'Rename', icon: <Pencil size={15} />, onClick: () => setRename(cls.name) },
              { label: 'Delete class', icon: <Trash2 size={15} />, danger: true, divider: true, onClick: () => void doDelete() }
            ]} />
          </div>
        </div>
        <nav className="tabs">
          <button type="button" className={`tab ${tab === 'tests' ? 'on' : ''}`} onClick={() => setTab('tests')}>Tests<span className="num-s">{tests.length}</span></button>
          <button type="button" className={`tab ${tab === 'students' ? 'on' : ''}`} onClick={() => setTab('students')}>Students<span className="num-s">{cls.students.length}</span></button>
        </nav>
      </header>

      {tab === 'tests' && (
        <div className="pane">
          {!tests.length ? (
            <Empty icon={<FileText size={28} />} title="No tests yet" action={<button type="button" className="btn pri" onClick={() => openNewTest({ classId: cls.id })}><Plus size={15} />New test</button>}>
              Create a test with its question paper and mark scheme, then scan the marked scripts.
            </Empty>
          ) : (
            <table className="t">
              <thead><tr><th>Test</th><th>Date</th><th className="r">Scripts</th><th className="r">To check</th><th className="r">Class average</th><th /></tr></thead>
              <tbody>
                {tests.map((t) => {
                  const list = scripts[t.id] ?? []
                  const check = list.filter(needsCheck).length
                  const max = structureTotal(t.structure)
                  const avg = stats(list.map((s) => percentage(paperTotal(s, t.structure), max))).average
                  return (
                    <tr key={t.id} className="click" onClick={() => go({ kind: 'test', id: t.id })}>
                      <td>{t.name}</td>
                      <td className="muted">{fmtDate(t.date) || '–'}</td>
                      <td className="num">{list.length}</td>
                      <td className={`num ${check ? 'amb' : 'faint'}`}>{check || '–'}</td>
                      <td className="num">{avg === null ? <span className="faint">–</span> : `${Math.round(avg)}%`}</td>
                      <td className="r faint" style={{ width: 40 }}><ChevronRight size={13} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
      {tab === 'students' && <Students cls={cls} />}

      {rename !== null && (
        <Modal size="sm" title="Rename class" onClose={() => setRename(null)} footer={<>
          <div className="grow" /><button type="button" className="btn ghost" onClick={() => setRename(null)}>Cancel</button>
          <button type="button" className="btn pri" disabled={!rename.trim()} onClick={() => void doRename(rename.trim())}>Rename</button>
        </>}>
          <div className="mb">
            <Field label="Class name"><input className="inp" autoFocus value={rename} onChange={(e) => setRename(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && rename.trim()) void doRename(rename.trim()) }} /></Field>
            <p className="hint">Its folder of scripts is renamed too.</p>
          </div>
        </Modal>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ students */

function Students({ cls }: { cls: ClassRoom }): React.JSX.Element {
  const { library, updateLibrary, toast, ask, syncPdfs } = useApp()
  const [paste, setPaste] = useState<string | null>(null)
  const [photo, setPhoto] = useState(false)
  const [edit, setEdit] = useState<{ id: string; roll: string; name: string } | null>(null)

  const save = (students: Student[]): Promise<unknown> => updateLibrary((l) => ({ ...l, classes: l.classes.map((c) => (c.id === cls.id ? { ...c, students } : c)) }))
  const addRows = async (rows: { name: string; roll?: string | null }[]): Promise<void> => {
    const fresh = rows.filter((r) => !cls.students.some((s) => s.name.toLowerCase() === r.name.toLowerCase()))
    await save([...cls.students, ...toStudents(fresh)])
    toast(fresh.length ? `Added ${plural(fresh.length, 'student')}` : 'They’re all in the class already', fresh.length ? 'ok' : undefined)
  }
  const saveEdit = async (): Promise<void> => {
    if (!edit || !edit.name.trim()) return
    const before = cls.students.find((s) => s.id === edit.id)
    await save(cls.students.map((s) => (s.id === edit.id ? { ...s, name: edit.name.trim(), roll: edit.roll.trim() || undefined } : s)))
    setEdit(null)
    // Her PDFs are named after the student: rename them too.
    if (before && before.name !== edit.name.trim()) for (const t of library.tests.filter((x) => x.classId === cls.id)) await syncPdfs(t.id)
  }
  const remove = async (s: Student): Promise<void> => {
    const ok = await ask({ title: `Remove ${s.name}?`, confirm: 'Remove', danger: true, body: <p>{s.name} is taken off the {cls.name} list. Scripts already filed for them stay, as Unknown student.</p> })
    if (ok) await save(cls.students.filter((x) => x.id !== s.id))
  }

  const rows = parseRoster(paste ?? '')
  return (
    <div className="pane">
      <div className="row" style={{ marginBottom: 14 }}>
        <button type="button" className="btn" onClick={() => setPaste('')}><ClipboardPaste size={15} />Paste a list</button>
        <button type="button" className="btn" onClick={() => setPhoto(true)}><Camera size={15} />From a photo of the register</button>
        <span className="grow" />
        <span className="hint">Other spellings are learned when you pick the right student for a script.</span>
      </div>
      {!cls.students.length ? (
        <Empty icon={<Users size={28} />} title="No students yet">Paste the class list, or read it from a photo of the register.</Empty>
      ) : (
        <table className="t">
          <thead><tr><th style={{ width: 90 }}>Roll</th><th>Name</th><th>Other spellings</th><th style={{ width: 80 }} /></tr></thead>
          <tbody>
            {cls.students.map((s) => edit?.id === s.id ? (
              <tr key={s.id} className="editing">
                <td><input className="inp sm" aria-label="Roll" value={edit.roll} onChange={(e) => setEdit({ ...edit, roll: e.target.value })} /></td>
                <td><input className="inp sm" aria-label="Name" autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') void saveEdit(); if (e.key === 'Escape') setEdit(null) }} /></td>
                <td className="muted">{s.aliases.join(', ') || <span className="faint">–</span>}</td>
                <td><div className="racts"><IconBtn icon={<Check size={15} />} tip="Save" left onClick={() => void saveEdit()} /><IconBtn icon={<X size={15} />} tip="Cancel" left onClick={() => setEdit(null)} /></div></td>
              </tr>
            ) : (
              <tr key={s.id}>
                <td className="num faint" style={{ textAlign: 'left' }}>{s.roll ?? ''}</td>
                <td>{s.name}</td>
                <td className="muted">{s.aliases.join(', ') || <span className="faint">–</span>}</td>
                <td><div className="racts"><IconBtn icon={<Pencil size={15} />} tip="Edit" left onClick={() => setEdit({ id: s.id, roll: s.roll ?? '', name: s.name })} /><IconBtn icon={<Trash2 size={15} />} tip="Remove" left onClick={() => void remove(s)} /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {paste !== null && (
        <Modal title="Paste the class list" onClose={() => setPaste(null)} footer={<>
          <div className="grow" /><button type="button" className="btn ghost" onClick={() => setPaste(null)}>Cancel</button>
          <button type="button" className="btn pri" disabled={!rows.length} onClick={() => { void addRows(rows); setPaste(null) }}>{rows.length ? `Add ${plural(rows.length, 'student')}` : 'Add'}</button>
        </>}>
          <div className="mb">
            <p>One student per line. Roll numbers before or after the name both work, and so do columns copied from Excel.</p>
            <textarea className="inp" rows={9} autoFocus aria-label="Class list" placeholder={'1  Anika Ravi\n2  Arjun A R\n3  Bhavana S'} value={paste} onChange={(e) => setPaste(e.target.value)} />
            <p className="hint">{rows.length ? `Found ${plural(rows.length, 'student')}.` : 'No students found yet.'}</p>
          </div>
        </Modal>
      )}
      {photo && <RegisterPhoto cls={cls} onClose={() => setPhoto(false)} onAdd={(r) => { void addRows(r); setPhoto(false) }} />}
    </div>
  )
}

/** Claude reads the names from a photo or PDF of the register; she unticks mistakes and fixes spellings. */
function RegisterPhoto({ cls, onClose, onAdd }: { cls: ClassRoom; onClose: () => void; onAdd: (rows: { name: string; roll: string | null }[]) => void }): React.JSX.Element {
  const [state, setState] = useState<'pick' | 'reading' | 'review' | 'failed'>('pick')
  const [error, setError] = useState('')
  const [rows, setRows] = useState<{ name: string; roll: string | null; on: boolean }[]>([])
  const [preview, setPreview] = useState<string | null>(null)

  const choose = async (): Promise<void> => {
    const files = await window.markdock.pickFiles('papers')
    if (!files.length) return
    setState('reading')
    try {
      const images: { name: string; data: Uint8Array }[] = []
      for (const f of files) for (const p of f.ext === '.pdf' ? await pdfToJpegs(f.bytes) : [f.bytes]) images.push({ name: `page-${String(images.length + 1).padStart(2, '0')}.jpg`, data: p })
      setPreview(URL.createObjectURL(new Blob([images[0].data.slice()], { type: 'image/jpeg' })))
      const r = await window.markdock.readRoster(images)
      if (!r.ok) throw new Error(r.message)
      setRows(r.data.students.map((s) => ({ ...s, on: !cls.students.some((x) => x.name.toLowerCase() === s.name.toLowerCase()) })))
      setState('review')
    } catch (e) { setError(cleanError(e)); setState('failed') }
  }
  const picked = rows.filter((r) => r.on && r.name.trim())

  return (
    <Modal size="wide" title="Read the register" onClose={onClose} footer={<>
      <div className="grow" /><button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
      <button type="button" className="btn pri" disabled={state !== 'review' || !picked.length} onClick={() => onAdd(picked.map(({ name, roll }) => ({ name: name.trim(), roll })))}>{picked.length ? `Add ${plural(picked.length, 'student')}` : 'Add'}</button>
    </>}>
      <div className="mb">
        {state === 'pick' && (
          <div className="drop"><Camera size={22} /><b>A photo or PDF of the register</b><span>Claude reads the names and roll numbers. You check them before they’re added.</span>
            <div style={{ marginTop: 8 }}><button type="button" className="btn" onClick={() => void choose()}>Choose files</button></div>
          </div>
        )}
        {state === 'reading' && <div className="wait"><div className="row"><Spinner />Claude is reading the register…</div><div className="prog run"><i /></div><p className="hint">Usually under a minute.</p></div>}
        {state === 'failed' && <>
          <div className="note r"><X size={15} /><div><b>Claude couldn’t read the register.</b> {error}</div></div>
          <div className="row"><button type="button" className="btn" onClick={() => void choose()}>Try another photo</button></div>
        </>}
        {state === 'review' && (
          <div style={{ display: 'grid', gridTemplateColumns: '200px minmax(0, 1fr)', gap: 20 }}>
            <div>{preview && <img src={preview} alt="The register" style={{ width: '100%', borderRadius: 2, border: '1px solid var(--line-2)' }} />}</div>
            <div className="stack" style={{ gap: 10 }}>
              <p className="muted">Claude read {plural(rows.length, 'name')}. Untick any that are wrong, and fix spellings before adding.</p>
              <table className="t">
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      <td style={{ width: 30 }}><input type="checkbox" aria-label="Include" checked={r.on} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} /></td>
                      <td className="num faint" style={{ width: 50, textAlign: 'left' }}>{r.roll ?? ''}</td>
                      <td><input className="inp sm" aria-label="Name" value={r.name} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
