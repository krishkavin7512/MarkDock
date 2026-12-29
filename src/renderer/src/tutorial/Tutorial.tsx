import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, X } from 'lucide-react'
import type { Learning, QueueState, Settings } from '@shared/types'
import { IconBtn, plural } from '../components'
import { ScanCtx, type RunBatch, type ScanState } from '../scan'
import { AppCtx, useApp, type AppState, type View } from '../state'
import { ADITI, CLASS, DIYA, doneScripts, halfScripts, NEW_ID, PAPERS, STRUCTURE, TEST, TWO, YEAR } from './sample'

/**
 * The tutorial: MarkDock's own screens with a made-up class, one thing lit up
 * at a time beside a card that says what to do and what appears where. The
 * screens run on sample data (AppCtx and ScanCtx below), so they always look
 * like the app does, and nothing here is saved, scanned or sent to Claude.
 */

type Scripts = 'none' | 'half' | 'done'
interface Screen { view: View; scripts?: Scripts; newTest?: number; turn?: boolean; paused?: boolean }
interface Step {
  title: string
  body: ReactNode
  on: Screen
  /** What to light up. Nothing: the card stands in the middle. */
  at?: (root: HTMLElement) => Element | null | undefined
  /** Pressed once when the step opens, to show what a click does. */
  press?: (root: HTMLElement) => Element | null | undefined
}

const q = (sel: string, n = 0) => (r: HTMLElement): Element | undefined => r.querySelectorAll(sel)[n]
const has = (sel: string, text: string) => (r: HTMLElement): Element | undefined => [...r.querySelectorAll(sel)].find((e) => e.textContent?.includes(text))
const up = (sel: string, text: string, box: string) => (r: HTMLElement): Element | null | undefined => has(sel, text)(r)?.closest(box)

const classPage: Screen = { view: { kind: 'class', id: CLASS.id } }
const test = (tab: 'marks' | 'scan' | 'check' | 'paper', scriptId?: string): View => ({ kind: 'test', id: TEST.id, tab, scriptId })
const scan: Screen = { view: test('scan'), scripts: 'none' }
const aditi: Screen = { view: test('check', ADITI) }

const CHAPTERS: { title: string; what: string; steps: Step[] }[] = [
  {
    title: 'Getting around', what: 'Years, classes, students and tests',
    steps: [
      { on: classPage, title: 'How this works', body: <>Each step lights up one part of MarkDock and says what it’s for. The class, students and marks you see here are made up. Nothing is saved, scanned or sent to Claude.</> },
      { on: classPage, at: q('.sb'), title: 'The left side takes you everywhere', body: <>Your classes and their tests are listed here. Click a test to open it. An amber dot beside a test means some of its scripts need you.</> },
      { on: classPage, at: q('.yr'), title: 'The school year', body: <>Each year keeps its own classes. Click here to look at another year or to start a new one.</> },
      { on: { view: { kind: 'class', id: CLASS.id, tab: 'students' } }, at: q('.pane'), title: 'Students', body: <>Add the class list first: open the class, then <b>Students</b>. Paste the names, or read them from a photo of the register. MarkDock matches the name on each script to this list.</> }
    ]
  },
  {
    title: 'Make a test', what: 'The question paper and the mark scheme',
    steps: [
      { on: classPage, at: has('.sb .btn', 'New test'), title: 'Start with New test', body: <>Do this before you scan. It takes four short steps.</> },
      { on: { ...classPage, newTest: 0 }, at: q('.modal'), title: '1. Details', body: <>Choose the class and type a name for the test. The paper code is optional.</> },
      { on: { ...classPage, newTest: 1 }, at: q('.modal'), title: '2. Question paper', body: <>Add it as a PDF or photos. If the paper has a separate booklet of reading texts, add that too, in the <b>Insert</b> row.</> },
      { on: { ...classPage, newTest: 2 }, at: q('.modal'), title: '3. Mark scheme', body: <>Claude marks from this and nothing else, so add the one for this exact paper.</> },
      { on: { ...classPage, newTest: 3 }, at: q('.modal'), title: '4. Questions and marks', body: <>Claude reads the questions and their marks from the papers, in about a minute. Look them over, change anything that’s wrong, then press <b>Create test</b>. The test opens on <b>Scan</b>.</> }
    ]
  },
  {
    title: 'Scan the scripts', what: 'The feeder, both sides, and where the pages go',
    steps: [
      { on: scan, at: q('.scanner'), title: 'Is the scanner ready?', body: <>Put the scripts in the feeder on top of the printer. The dot turns green when MarkDock sees the paper. If you already have a scan, press <b>Import a scanned PDF</b> instead.</> },
      { on: scan, at: q('.step', 0), title: 'Scan the fronts', body: <>Scripts face up, top edge first, up to 35 sheets. Only put in whole students: don’t split one student between two piles. Then press <b>Scan fronts</b>.</> },
      { on: { ...scan, turn: true }, at: q('.turn'), title: 'Turn the pile', body: <>The printer scans one side at a time. Turn the pile around as the drawing shows, put it back and press <b>Scan backs</b>. If the backs are empty, press <b>Only one side has writing</b>.</> },
      { on: { view: test('scan'), scripts: 'half' }, at: q('.batch'), title: 'MarkDock does the rest', body: <>It sorts the pages, puts each student’s together and finds the names. Then it takes the students one by one, about a minute each. If you marked a script in red, Claude reads your marks. If not, Claude marks and corrects it.</> },
      { on: { view: test('scan'), scripts: 'half' }, at: q('.sb-st'), title: 'What Claude is doing now', body: <>This line shows it on every page. You can scan the next pile or do something else meanwhile.</> }
    ]
  },
  {
    title: 'Check Claude’s marking', what: 'Corrections, marks, remarks and names',
    steps: [
      { on: aditi, at: q('.ck-l'), title: 'Scripts that need you', body: <>Open <b>Check</b> in a test. Everything Claude has marked waits here until you have looked at it. Click a student to open their script.</> },
      { on: aditi, at: q('.ck-page .pageview'), title: 'Corrections on the page', body: <>Red lines are mistakes. Dashed amber lines are right but could be better. Click a number to read about it. Click the page to see it full size.</> },
      { on: aditi, at: q('.cx.on'), press: q('.cx', 1), title: 'The same corrections in a list', body: <>What the student wrote, what it should be, and why. Click one and it lights up on the page. If you don’t agree with one, point at it and press the × to take it out.</> },
      { on: aditi, at: q('.mk-q'), title: 'Marks and reasons', body: <>Each part has its mark and the reason from the mark scheme. To change a mark, type over it. The totals change by themselves.</> },
      { on: aditi, at: q('.mk-q .remark'), title: 'Remarks', body: <>There’s a remark for each question and one for the whole paper, written to the student. Click a remark to change the words.</> },
      { on: aditi, at: has('.ck-acts .btn', 'Looks right'), title: 'Looks right', body: <>Press this when you’re happy with the script. It leaves this list and counts as checked by you.</> },
      { on: aditi, at: has('.ck-acts .btn', 'Corrected PDF'), title: 'The corrected copy', body: <>Opens the student’s pages with the marks and corrections written on them, ready to print. The scan itself isn’t changed. When you change a mark or a remark, this copy is made again.</> },
      { on: { view: test('check', DIYA) }, at: up('.ck-side .field', 'Who is this?', '.field'), title: 'A name MarkDock doesn’t know', body: <>Choose the student from the list, or add a new one. MarkDock remembers this spelling next time.</> },
      { on: { view: test('check', TWO) }, at: q('.whose'), title: 'Whose pages are these?', body: <>When two students’ pages seem to be together, MarkDock asks before it marks them. Click the page where the second student starts, choose both names and press <b>File these pages</b>.</> }
    ]
  },
  {
    title: 'The marks sheet', what: 'Changing marks, remarks and Excel',
    steps: [
      { on: { view: test('marks') }, at: q('.sheet'), title: 'Every student in one table', body: <>Rows fill in as each script is done, with totals, %, grade and rank. Grey marks are from Claude, white ones you typed, amber ones it wasn’t sure of. Double-click a mark to change it.</> },
      { on: { view: test('marks', ADITI) }, at: q('.panel'), title: 'One student', body: <>Click a name and that student opens here, with the pages, marks and remarks. <b>See the corrections</b> opens the marked script again.</> },
      { on: { view: test('marks') }, at: up('.tbar .check', 'Show remarks', '.check'), title: 'Show remarks', body: <>Tick this to see the remarks in the table too. Double-click one to change it.</> },
      { on: { view: test('marks') }, at: has('.acts .btn', 'Export to Excel'), title: 'Export to Excel', body: <>Saves the whole table as an Excel file, with the remarks and who marked each script.</> }
    ]
  },
  {
    title: 'Papers, and when something stops', what: 'Missing papers, pauses and settings',
    steps: [
      { on: { view: test('paper') }, at: q('.files'), title: 'The papers of a test', body: <>If you skipped a paper when you made the test, add it here. Scripts that are waiting to be marked then get a <b>Mark them all</b> button.</> },
      { on: { view: { kind: 'needs' } }, at: q('.main .pane'), title: 'Needs checking', body: <>Every script that needs you, from all your tests. Press <b>Check</b> to go straight to one.</> },
      { on: { view: test('scan'), scripts: 'half', paused: true }, at: q('.bar'), title: 'If Claude pauses', body: <>Your Claude plan has a usage limit. When it’s reached, this bar says when Claude carries on by itself. If you’re signed out, it shows <b>Sign in</b> and <b>Resume</b>. Nothing is lost, and you don’t need to scan again.</> },
      { on: classPage, at: has('.sb-i', 'Settings'), title: 'Settings', body: <>The scanner, your library folder and backup, default grade boundaries, which Claude model marks the scripts, and updates.</> },
      { on: classPage, at: has('.sb-i', 'Tutorial'), title: 'That’s everything', body: <>To start, add a class and its students, then press <b>New test</b>. Open this tutorial from here whenever you need it.</> }
    ]
  }
]
const ALL = CHAPTERS.flatMap((c, chapter) => c.steps.map((s, i) => ({ ...s, chapter, i, of: c.steps.length })))
const startOf = (chapter: number): number => ALL.findIndex((s) => s.chapter === chapter)

/* ------------------------------------------------------------------ the screens, on sample data */

const nothing = async (): Promise<void> => undefined
const NO_LEARNING: Learning = { corrections: [], notes: [] }

function Sample({ screen, settings, children }: { screen: Screen; settings: Settings; children: ReactNode }): React.JSX.Element {
  const app = useMemo((): AppState => {
    const list = screen.scripts === 'none' ? [] : screen.scripts === 'half' ? halfScripts() : doneScripts()
    const library = { version: 1 as const, years: [YEAR], classes: [CLASS], tests: [TEST] }
    const queue: QueueState = { running: screen.scripts === 'half', pausedUntil: screen.paused ? Date.now() + 90 * 60_000 : null, pauseReason: null, pending: 0, current: null }
    return {
      sample: true, settings: { ...settings, currentYearId: YEAR.id, scannerHost: settings.scannerHost || '192.168.1.14' }, library, learning: NO_LEARNING, scripts: { [TEST.id]: list }, queue,
      view: screen.view, year: YEAR, classes: [CLASS], toasts: [], asking: null, paperReading: {}, tutorial: false,
      newTest: screen.newTest === undefined ? null : { classId: CLASS.id, sample: { id: NEW_ID, step: screen.newTest, name: 'December test · Paper 2', date: '2026-12-11', papers: PAPERS, draft: STRUCTURE } },
      saveSettings: nothing, updateLibrary: async () => library, updateLearning: nothing, loadScripts: async () => list, updateScripts: async () => list,
      go: () => undefined, toast: () => undefined, dismissToast: () => undefined, ask: async () => false, openNewTest: () => undefined, syncPdfs: nothing,
      writeCorrected: async () => false, touchCorrected: () => undefined, deleteTest: nothing, deleteClass: nothing, setPaperReading: () => undefined, setTutorial: () => undefined
    }
  }, [screen, settings])
  const scanning = useMemo((): ScanState => {
    const half = screen.scripts === 'half'
    const batch: RunBatch = { id: 'sample-batch', testId: TEST.id, raw: [], pages: 18, at: TEST.createdAt, state: 'working', progress: { stage: 'Marking scripts', done: 2, total: 6, message: '' } }
    return {
      scanTestId: screen.turn ? TEST.id : null, phase: screen.turn ? 'flip' : 'idle', scanning: false, waiting: false, counts: { front: screen.turn ? 18 : 0, back: 0 },
      runPass: nothing, stop: () => undefined, finish: () => undefined, importPdf: nothing, opening: null, batches: half ? [batch] : [], retry: () => undefined,
      activity: half ? `Marking 3 of 6 · ${CLASS.name}` : null
    }
  }, [screen])
  return <AppCtx.Provider value={app}><ScanCtx.Provider value={scanning}>{children}</ScanCtx.Provider></AppCtx.Provider>
}

/* ------------------------------------------------------------------ the light and the card */

interface Rect { x: number; y: number; w: number; h: number }
const GAP = 14, EDGE = 16

/** Beside the lit part where there's room, else inside its lower right corner. */
function place(t: Rect | null, card: { w: number; h: number }, room: { w: number; h: number }): { left: number; top: number } {
  const clamp = (v: number, max: number): number => Math.max(EDGE, Math.min(v, max - EDGE))
  if (!t) return { left: (room.w - card.w) / 2, top: Math.max(EDGE, (room.h - card.h) / 2) }
  const top = clamp(t.y, room.h - card.h), left = clamp(t.x, room.w - card.w)
  if (t.x + t.w + GAP + card.w + EDGE <= room.w) return { left: t.x + t.w + GAP, top }
  if (t.x - GAP - card.w >= EDGE) return { left: t.x - GAP - card.w, top }
  if (t.y + t.h + GAP + card.h + EDGE <= room.h) return { left, top: t.y + t.h + GAP }
  if (t.y - GAP - card.h >= EDGE) return { left, top: t.y - GAP - card.h }
  return { left: clamp(t.x + t.w - card.w - EDGE, room.w - card.w), top: clamp(t.y + t.h - card.h - EDGE, room.h - card.h) }
}

/** `screens` draws the sidebar and the page; the key makes a page start afresh when the screen changes. */
export function Tutorial({ screens }: { screens: (key: string) => ReactNode }): React.JSX.Element | null {
  const { settings, setTutorial } = useApp()
  const [n, setN] = useState<number | null>(null) // null: the list of chapters
  const root = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null), next = useRef<HTMLButtonElement>(null)
  const [lit, setLit] = useState<Rect | null>(null)
  const [at, setAt] = useState({ left: -9999, top: 0 })
  const step = n === null ? null : ALL[n]
  const screen = step?.on ?? ALL[0].on
  const key = JSON.stringify(screen)
  const close = (): void => setTutorial(false)

  // Esc closes it, and nothing under it hears the key.
  useEffect(() => {
    const k = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close() } }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [])
  useEffect(() => { next.current?.focus() }, [n])

  // Follows the lit part: pages load and scroll after the step opens.
  useLayoutEffect(() => {
    let pressed = false, seen: Element | null | undefined
    const look = (): void => {
      const r = root.current, s = stage.current, c = card.current
      if (!r || !s) return
      if (step?.press && !pressed) { const b = step.press(s); if (b instanceof HTMLElement) { b.click(); pressed = true } }
      const el = step?.at?.(s)
      if (el && el !== seen) { seen = el; el.scrollIntoView({ block: el.clientHeight > 460 ? 'start' : 'center', inline: 'nearest' }) }
      const o = r.getBoundingClientRect(), b = el?.getBoundingClientRect()
      let box: Rect | null = null
      if (b && b.width) {
        // Only the part that shows: a page taller than the window is lit down to its edge.
        const x = Math.max(b.left - o.left - 5, 1), y = Math.max(b.top - o.top - 5, 1)
        box = { x, y, w: Math.min(b.right - o.left + 5, o.width - 1) - x, h: Math.min(b.bottom - o.top + 5, o.height - 1) - y }
      }
      setLit((was) => (JSON.stringify(was) === JSON.stringify(box) ? was : box))
      if (c) {
        const p = place(box, { w: c.offsetWidth, h: c.offsetHeight }, { w: o.width, h: o.height })
        setAt((was) => (was.left === p.left && was.top === p.top ? was : p))
      }
    }
    look()
    const t = setInterval(look, 100)
    return () => clearInterval(t)
  }, [n])

  if (!settings) return null
  const forward = (): void => { if (n === null) setN(0); else if (n === ALL.length - 1) close(); else setN(n + 1) }

  return (
    <div className="tut" ref={root} role="dialog" aria-modal="true" aria-label="Tutorial">
      <div className="tut-app" ref={stage} inert><Sample screen={screen} settings={settings}>{screens(key)}</Sample></div>
      <div className={`tut-dim ${lit ? '' : 'all'}`} />
      {lit && <div className="tut-lit" style={{ left: lit.x, top: lit.y, width: lit.w, height: lit.h }} onClick={forward} />}
      <div className={`tut-card ${step ? '' : 'list'}`} ref={card} style={at}>
        {!step ? <>
          <div className="tut-h"><b>Tutorial</b><IconBtn sm left icon={<X size={14} />} tip="Close" onClick={close} /></div>
          <p>What to do, and where things appear. Start at the beginning or choose a part.</p>
          <div className="tut-l">
            {CHAPTERS.map((c, i) => (
              <button type="button" key={c.title} onClick={() => setN(startOf(i))}><i>{i + 1}</i><span><b>{c.title}</b><small>{c.what}</small></span><em>{plural(c.steps.length, 'step')}</em><ChevronRight size={13} /></button>
            ))}
          </div>
          <div className="row"><span className="grow" /><button type="button" className="btn pri" ref={next} onClick={forward}>Start</button></div>
        </> : <>
          <div className="tut-h"><small>{CHAPTERS[step.chapter].title} · {step.i + 1} of {step.of}</small><IconBtn sm left icon={<X size={14} />} tip="Close" onClick={close} /></div>
          <b>{step.title}</b>
          <p aria-live="polite">{step.body}</p>
          <div className="prog"><i style={{ width: `${((n! + 1) / ALL.length) * 100}%` }} /></div>
          <div className="row">
            <button type="button" className="lnk" onClick={() => setN(null)}>All parts</button><span className="grow" />
            <button type="button" className="btn ghost" onClick={() => setN(n === 0 ? null : n! - 1)}>Back</button>
            <button type="button" className="btn pri" ref={next} onClick={forward}>{n === ALL.length - 1 ? 'Done' : 'Next'}</button>
          </div>
        </>}
      </div>
    </div>
  )
}
