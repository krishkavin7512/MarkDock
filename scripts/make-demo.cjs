// Builds a demo MarkDock library with made-up students and synthetic, hand-marked-looking pages,
// for screenshots (README, website). Run: ./node_modules/electron/dist/electron.exe scripts/make-demo.cjs <outDir>
// then: MARKDOCK_DATA=<outDir>/data ./node_modules/electron/dist/electron.exe .
const { app, BrowserWindow } = require('electron')
const fs = require('fs'), path = require('path'), crypto = require('crypto')

const out = process.argv.slice(2).filter((a) => !a.startsWith('--'))[0]
const lib = path.join(out, 'library'), data = path.join(out, 'data')
const uid = () => crypto.randomUUID()
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const pick = (a) => a[Math.floor(rnd() * a.length)]
const W = 1400, H = 1980

const year = { id: uid(), name: '2026–27' }
const mk = (names) => names.map((n, i) => ({ id: uid(), name: n, roll: String(i + 1), aliases: [] }))
const g10 = { id: uid(), yearId: year.id, name: 'Grade 10 A', students: mk(['Aarav Menon', 'Aditi Sen', 'Anika Ravi', 'Arjun Nair', 'Diya Kapoor', 'Ishaan Rao', 'Kabir Mehta', 'Kavya Iyer', 'Meera Pillai', 'Neel Shah', 'Priya Das', 'Rohan Gupta', 'Saanvi Reddy', 'Tara Joseph', 'Vikram Bose', 'Zara Khan']) }
const g9 = { id: uid(), yearId: year.id, name: 'Grade 9 B', students: mk(['Advik Jain', 'Bhavna Rao', 'Chirag Shah', 'Esha Nair', 'Farhan Ali', 'Gauri Menon', 'Hari Krishnan', 'Ira Sethi', 'Jai Mathur', 'Lina George', 'Mohan Das', 'Nila Raman']) }
const g11 = { id: uid(), yearId: year.id, name: 'Grade 11 C', students: mk(['Om Prakash', 'Riya Thomas', 'Sahil Verma', 'Tanvi Kulkarni', 'Uday Sharma', 'Vani Iyer']) }

const P = (id, label, max) => ({ id, label, max })
const structure = {
  total: 80, confirmed: true, source: 'question-paper',
  questions: [
    { id: '1', label: 'Q1', max: 15, parts: [P('1a', '1a', 1), P('1b', '1b', 2), P('1c', '1c', 2), P('1d', '1d', 3), P('1e', '1e', 3), P('1f', '1f', 4)] },
    { id: '2', label: 'Q2', max: 25, parts: [P('2a', '2a', 3), P('2b', '2b', 4), P('2c', '2c', 3), P('2d', '2d', 15)] },
    { id: '3', label: 'Q3', max: 40, essay: true, parts: [P('3R', 'R', 15), P('3W', 'W', 25)] }
  ]
}
const now = Date.parse('2026-12-17T11:05:00+05:30')
const mock = { id: uid(), classId: g10.id, name: 'November mock · Paper 1', date: '2026-11-27', paperCode: '0500/12', structure, createdAt: now - 20 * 864e5,
  // Shown as stored papers on the Paper tab (the files themselves aren't made).
  questionPaper: { file: 'papers/Question paper.pdf', pages: 4, addedAt: now - 27 * 864e5 }, markScheme: { file: 'papers/Mark scheme.pdf', pages: 6, addedAt: now - 27 * 864e5 } }
const unit2 = { id: uid(), classId: g10.id, name: 'Unit test 2 · Comprehension', date: '2026-10-14', structure: { total: 25, confirmed: true, source: 'manual', questions: [{ id: '1', label: 'Q1', max: 10, parts: [] }, { id: '2', label: 'Q2', max: 15, parts: [] }] }, createdAt: now - 60 * 864e5 }
const unit1 = { id: uid(), classId: g10.id, name: 'Unit test 1 · Summary', date: '2026-08-21', structure: { total: 20, confirmed: true, source: 'manual', questions: [{ id: '1', label: 'Q1', max: 20, parts: [] }] }, createdAt: now - 110 * 864e5 }
const g9test = { id: uid(), classId: g9.id, name: 'Narrative writing', date: '2026-12-02', structure: { total: 40, confirmed: true, source: 'manual', questions: [{ id: '1', label: 'Q1', max: 40, essay: true, parts: [P('1C', 'C', 16), P('1S', 'S', 24)] }] }, createdAt: now - 15 * 864e5 }

const ANS = [
  'The keeper climbs the tower each evening because the lamp is his only company.',
  'He notices the storm before the fishermen do, which shows his long experience.',
  'The writer uses the word "restless" to suggest the sea is almost alive.',
  'His hands are described as rough and patient, like the rocks around him.',
  'The light is a promise to the boats that someone is still watching.',
  'When the radio fails he feels both afraid and strangely free.',
  'The short sentences make the reader feel the tension of the night.',
  'Salt has worn the paint from the railings, so the tower looks old and tired.',
  'He keeps a diary so the long winters do not blur into one another.',
  'The final image of dawn shows that his work was worth the waiting.',
  'Gulls circle the gallery as if they too are guarding the coast.',
  'Even in calm weather he checks the lens twice before he sleeps.'
]
const ESSAY = [
  'Every town has a place that remembers more than its people do. In ours it is the old',
  'market by the river, where the stalls open before the sun and close long after it.',
  'As a child I followed my grandmother through its narrow lanes, holding the edge of',
  'her sari so I would not be lost among the baskets of mangoes and bright marigolds.',
  'The sellers called out prices like songs, and the smell of cardamom drifted from a',
  'tea stall that has stood there, people say, for over sixty years. Today the market',
  'is quieter. New shops with glass doors line the main road, and many families buy',
  'their vegetables in plastic trays. Yet on Sunday mornings the lanes still fill, and',
  'for a few hours the town feels like itself again. I think places like this matter',
  'because they hold our memories for us, long after we have stopped noticing them.'
]
const REMARKS = ['Good inference, quote the text.', 'Explain the effect, not just the meaning.', 'Clear and well supported.', 'Use your own words.', 'Strong vocabulary.', 'Develop the second point.']
const OVERALL = ['A confident paper. Keep explaining the writer’s effects in more detail.', 'Good reading of the passage; the essay needs clearer paragraphs.', 'Well organised writing with a lively voice. Check your commas.', 'Solid work. Look again at the summary: keep to the word limit.', 'Some careful answers. Read each question twice before you start.']

const cell = (value, extra = {}) => ({ value, confidence: 'high', source: 'read', ...extra })
const scriptsOf = []
// Ability per student, 0.45..0.95
const ability = g10.students.map(() => 0.45 + rnd() * 0.5)
const batchA = uid(), batchB = uid()
const tasks = [] // pages to render

function marksFor(k, s) {
  const a = ability[k]
  const m = {}
  for (const q of structure.questions) for (const p of q.parts) m[p.id] = Math.max(0, Math.min(p.max, Math.round(p.max * (a + (rnd() - 0.5) * 0.35))))
  return m
}

g10.students.forEach((st, k) => {
  const id = uid()
  const m = marksFor(k, st)
  const marks = {}
  // Page boxes: page 0 has Q1, page 1 has Q2, page 2 has Q3 and the total.
  const q1 = structure.questions[0].parts, q2 = structure.questions[1].parts
  q1.forEach((p, i) => (marks[p.id] = cell(m[p.id], { page: 0, box: { x: 1235, y: 330 + i * 250 - 50, w: 110, h: 100 } })))
  q2.forEach((p, i) => (marks[p.id] = cell(m[p.id], { page: 1, box: { x: 1235, y: [330, 610, 890, 1170][i] - 50, w: 110, h: 100 } })))
  marks['3R'] = cell(m['3R'], { page: 2, box: { x: 760, y: 1640, w: 150, h: 110 } })
  marks['3W'] = cell(m['3W'], { page: 2, box: { x: 930, y: 1640, w: 150, h: 110 } })
  const total = Object.values(m).reduce((a, b) => a + b, 0)
  marks.total = cell(total, { page: 2, box: { x: 1110, y: 1620, w: 210, h: 150 } })
  const remarks = {}
  if (rnd() > 0.35) remarks['1'] = pick(REMARKS)
  if (rnd() > 0.5) remarks['2'] = pick(REMARKS)
  remarks['3'] = pick(['Vivid details. Vary your sentence openings.', 'Good structure; watch tense changes.', 'Lively and personal. Paragraph more.', 'Some lovely images. Proofread for spelling.'])
  const sc = { id, testId: mock.id, batchId: k < 8 ? batchA : batchB, studentId: st.id, readName: st.name, nameConfidence: 'high', pages: [], marks, remarks, overallRemark: pick(OVERALL), status: 'ok', issues: [], createdAt: now - (k < 8 ? 40 : 15) * 60000 + k * 9000, readAt: now - (k < 8 ? 30 : 5) * 60000 + k * 20000, attempted: ['1', '2', '3'] }
  let written = { name: st.name, m, total, q2written: null, badD: false }
  if (st.name === 'Tara Joseph') { sc.studentId = null; sc.readName = 'T. Josef'; sc.nameConfidence = 'low'; sc.status = 'check'; sc.issues = [{ kind: 'name', message: 'The name on the script, “T. Josef”, is not in the class list.' }]; written.name = 'T. Josef' }
  if (st.name === 'Rohan Gupta') {
    const parts = q2.reduce((a, p) => a + m[p.id], 0)
    marks['2'] = cell(parts + 2, { page: 1, box: { x: 1060, y: 1540, w: 260, h: 130 } })
    sc.status = 'check'; sc.issues = [{ kind: 'sum', question: '2', message: `Q2: the parts add up to ${parts}, but ${parts + 2} is written as the question total.` }]
    written.q2written = parts + 2
  }
  if (st.name === 'Kavya Iyer') {
    marks['1d'] = { ...marks['1d'], confidence: 'low', note: 'Could be a 2 or a 3' }
    sc.status = 'check'; sc.issues = [{ kind: 'unreadable', question: '1d', message: '1d is hard to read.' }]
    written.badD = true
  }
  // A few cells typed by her, and a few Claude was unsure about but she approved.
  if (k === 2) marks['2d'] = { ...marks['2d'], source: 'teacher' }
  if (k === 5) marks['1f'] = { ...marks['1f'], source: 'teacher' }
  if (k === 9) marks['3W'] = { ...marks['3W'], confidence: 'medium' }
  sc.pages = [0, 1, 2].map((n) => ({ file: `pages/${id}-0${n + 1}.jpg`, width: W, height: H, blank: false, redInk: 0.01 + rnd() * 0.01 }))
  tasks.push(...[0, 1, 2].map((n) => ({ file: path.join(lib, 'tests', mock.id, 'pages', `${id}-0${n + 1}.jpg`), page: n, w: written })))
  scriptsOf.push(sc)
})

// Older tests: marks only.
const simple = (test, qs) => g10.students.map((st, k) => {
  const marks = {}
  let t = 0
  for (const q of qs) { const v = Math.max(0, Math.min(q.max, Math.round(q.max * (ability[k] + (rnd() - 0.5) * 0.3)))); marks[q.id] = cell(v); t += v }
  marks.total = cell(t)
  return { id: uid(), testId: test.id, batchId: test.id, studentId: st.id, readName: st.name, nameConfidence: 'high', pages: [], marks, remarks: {}, overallRemark: '', status: 'ok', issues: [], createdAt: test.createdAt + 864e5 }
})

const write = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1)) }
write(path.join(lib, 'library.json'), { version: 1, years: [year], classes: [g10, g9, g11], tests: [unit1, unit2, mock, g9test] })
write(path.join(lib, 'tests', mock.id, 'scripts.json'), scriptsOf)
write(path.join(lib, 'tests', unit2.id, 'scripts.json'), simple(unit2, unit2.structure.questions))
write(path.join(lib, 'tests', unit1.id, 'scripts.json'), simple(unit1, unit1.structure.questions))
write(path.join(lib, 'tests', g9test.id, 'scripts.json'), [])
write(path.join(lib, 'learning.json'), {
  corrections: [
    ...Array.from({ length: 4 }, () => ({ at: now, testId: mock.id, field: '1d', read: '7', correct: '1' })),
    ...Array.from({ length: 2 }, () => ({ at: now, testId: mock.id, field: '2d', read: '4', correct: '9' })),
    { at: now, testId: mock.id, field: '3W', read: '13', correct: '18' }
  ],
  notes: ['I write the question total in a circle at the end of each answer.', 'R and W on essays are the reading and writing marks.']
})
write(path.join(data, 'settings.json'), {
  libraryDir: lib, backupDir: '', scannerHost: '192.168.1.14', claudePath: '', model: 'default', setupDone: true,
  gradeBoundaries: [{ grade: 'A*', min: 90 }, { grade: 'A', min: 80 }, { grade: 'B', min: 70 }, { grade: 'C', min: 60 }, { grade: 'D', min: 50 }, { grade: 'E', min: 40 }, { grade: 'U', min: 0 }],
  currentYearId: year.id, lastView: { kind: 'test', id: mock.id, tab: 'marks' }
})
write(path.join(out, 'ids.json'), { mock: mock.id, g10: g10.id, g9: g9.id, unit2: unit2.id })

/* ---------------- page drawing ---------------- */
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
const tick = (x, y, s = 1) => `<svg style="position:absolute;left:${x}px;top:${y}px" width="${60 * s}" height="${50 * s}" viewBox="0 0 60 50"><path d="M4 26 L22 44 L56 4" fill="none" stroke="#d3242c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const circ = (cx, cy, txt, r = 42) => `<div style="position:absolute;left:${cx - r}px;top:${cy - r}px;width:${2 * r}px;height:${2 * r}px;border:4px solid #d3242c;border-radius:50%;transform:rotate(-6deg);display:grid;place-items:center;font:46px 'Ink Free';color:#d3242c">${txt}</div>`
const red = (x, y, txt, size = 40, rot = -2) => `<div style="position:absolute;left:${x}px;top:${y}px;font:${size}px 'Ink Free';color:#d3242c;transform:rotate(${rot}deg);white-space:nowrap">${esc(txt)}</div>`
const hand = (x, y, txt, size = 31) => `<div style="position:absolute;left:${x}px;top:${y}px;font:${size}px 'Segoe Print';color:#1d2a66;white-space:nowrap">${esc(txt)}</div>`
function pageHtml(t) {
  const { w, page } = t
  let body = ''
  // ruling
  for (let y = 300; y < 1880; y += 56) body += `<div style="position:absolute;left:60px;right:60px;top:${y}px;border-top:1.5px solid #c9d6e6"></div>`
  body += `<div style="position:absolute;top:240px;bottom:90px;left:170px;border-left:2px solid #e7a9a9"></div><div style="position:absolute;top:240px;bottom:90px;left:1215px;border-left:1.5px solid #d9d9d9"></div>`
  body += `<div style="position:absolute;left:80px;top:60px;font:600 24px Arial;color:#333">Cambridge IGCSE · First Language English 0500/12</div>`
  body += `<div style="position:absolute;left:80px;top:110px;font:22px Arial;color:#555">Candidate name</div><div style="position:absolute;left:280px;top:150px;width:700px;border-top:1.5px solid #888"></div>`
  body += `<div style="position:absolute;right:80px;top:110px;font:22px Arial;color:#555">Centre 0471 · Candidate 0${(page + 3) * 17 % 90 + 10}</div>`
  if (page === 0) body += hand(300, 88, w.name, 40)
  body += `<div style="position:absolute;left:0;right:0;bottom:40px;text-align:center;font:22px Arial;color:#555">${page + 1}</div>`
  let li = 0
  const cut = (t, n) => (t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n)))
  const line = (y, txt, x = 190, size = 31) => { body += hand(x, y - 46 + (31 - size), cut(txt, size < 31 ? 74 : 56), size); li++ }
  if (page === 0 || page === 1) {
    const parts = page === 0 ? ['1a', '1b', '1c', '1d', '1e', '1f'] : ['2a', '2b', '2c', '2d']
    const ys = page === 0 ? parts.map((_, i) => 330 + i * 250) : [330, 610, 890, 1170]
    parts.forEach((p, i) => {
      const y0 = ys[i]
      body += hand(70, y0 - 46, p.replace(/^(\d)/, '$1(') + ')', 28)
      const n = p === '2d' ? 7 : page === 0 ? 3 : 4
      for (let j = 0; j < n; j++) line(y0 + 6 + j * 56, ANS[(i * 3 + j + page * 5 + w.name.length) % ANS.length])
      body += tick(1000 + (i % 3) * 40, y0 + 40, 0.9)
      const v = w.m[p]
      if (p === '1d' && w.badD) body += circ(1290, y0, '<span style="display:inline-block;transform:skewX(-14deg)">2</span>')
      else body += circ(1290, y0, v)
    })
    if (page === 1 && w.q2written !== null) body += red(1080, 1560, 'Q2 = ' + w.q2written, 52)
    if (page === 1) body += red(250, 1660, 'Good, but explain the effect more.', 40)
  } else {
    body += hand(70, 284, '3', 30)
    for (let j = 0; j < ESSAY.length; j++) line(330 + j * 56, ESSAY[j], 190, 27)
    for (let j = 0; j < 8; j++) line(330 + (ESSAY.length + j) * 56, ESSAY[(j + w.name.length) % ESSAY.length], 190, 27)
    body += red(240, 1420, 'Vivid details. Vary your sentence openings.', 42)
    body += circ(835, 1695, '<span style="font-size:38px">R ' + w.m['3R'] + '</span>', 64) + circ(1005, 1695, '<span style="font-size:38px">W ' + w.m['3W'] + '</span>', 64)
    body += `<div style="position:absolute;left:1120px;top:1630px;width:190px;height:130px;border:4px solid #d3242c;border-radius:50%;transform:rotate(-4deg);display:grid;place-items:center;font:44px 'Ink Free';color:#d3242c">${w.total}/80</div>`
    body += tick(600, 1000, 1.1) + tick(900, 700, 1)
  }
  return `<div style="position:relative;width:${W}px;height:${H}px;background:#fbfbf7;overflow:hidden">${body}</div>`
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: W, height: H, useContentSize: true, enableLargerThanScreen: true, webPreferences: { offscreen: true, zoomFactor: 1 } })
  win.setContentSize(W, H)
  await win.loadURL('data:text/html,<html><body style="margin:0;overflow:hidden"></body></html>')
  for (const t of tasks) {
    await win.webContents.executeJavaScript(`document.body.innerHTML = ${JSON.stringify(pageHtml(t))}; document.fonts.ready.then(() => 1)`)
    await new Promise((r) => setTimeout(r, 60))
    const img = await win.webContents.capturePage()
    fs.mkdirSync(path.dirname(t.file), { recursive: true })
    fs.writeFileSync(t.file, img.resize({ width: W, height: H }).toJPEG(85))
  }
  console.log(JSON.stringify({ pages: tasks.length, mock: mock.id }))
  app.quit()
})
