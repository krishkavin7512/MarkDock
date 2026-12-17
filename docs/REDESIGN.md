# MarkDock redesign (v0.2): the agreed spec

**Status:** agreed with the owner on 16 Dec 2026, not built yet. Build it on top of v0.1.0 (Phase 1).
**Mockup:** [docs/mockup/index.html](mockup/index.html). Open it in a browser. The list on the left has every screen in every state, and the app inside is clickable. When this spec and the mockup disagree, this spec wins; tell the owner.

All Phase 1 features stay. What changes is the look, the navigation and how a test is set up. There are also a few behaviour changes that the new layout needs (section 6).

---

## 1. Why

- A test, the thing she works on, was buried three levels deep: Library → class → test → tabs.
- One test's work was spread over three places: the global **Scan papers** page (with the test picked again from a drop-down), the global **To check** page (mixing all tests), and the test's own tabs.
- The question paper was added after the test was created, in a tab, while the Scan page nagged about it.
- **Home** repeated part of the Library.
- The look was too soft: rounded buttons and pills, teal accent, shadows, a theme that followed Windows.

## 2. Decisions (all agreed)

| # | Decision |
|---|---|
| D1 | **Each test is a workspace.** Opening a test shows tabs **Marks · Scan · Check · Paper**. Scanning and checking happen inside the test. |
| D2 | **Linear-style sidebar is the whole navigation:** year switcher, **New test**, **Needs checking (n)**, classes that expand to their tests, **Settings** at the bottom. **No Home page.** The app reopens wherever she was last. |
| D3 | **Class page:** tabs **Tests** (table) and **Students**. ⋯ menu with Rename and Delete class. |
| D4 | **New test is a 4-step window:** Details → Question paper → Mark scheme → Questions, marks and grade boundaries. The papers can be skipped ("I don't have it"). Step 4 allows **Confirm later** while Claude is still reading. |
| D5 | **Grade boundaries belong to each test**, pre-filled from the defaults in Settings. |
| D6 | **Dark only.** No light theme, no theme setting. Black, white and greys, after Vercel and Linear. |
| D7 | **Colour only for meaning:** amber = unsure, red = error or danger, green = done. The box pointing at a mark on a scanned page is amber, because grey or white wouldn't show on white paper. |
| D8 | **Marks:** read by Claude = grey text; typed by her = bright white. |
| D9 | **Corners:** 4px on buttons, inputs, menus' items and badges; 6px on panels, cards, pop-ups and menus. No pill shapes; only status dots are round. |
| D10 | **Icon-only buttons are allowed** for repeated or obvious actions, each with a hover label (tooltip). Main actions keep text labels. |
| D11 | **No keyboard shortcuts or Ctrl+K search** (explicitly not wanted). Enter submits forms and Esc closes pop-ups, nothing more. |
| D12 | **Filing is automatic:** after scanning, MarkDock sorts the pages and files them under each student's name, shown grouped by student. There's no manual page shuffling, except the "Whose pages are these?" item in Check (D13). |
| D13 | **Unclear filing goes to Check** as "Whose pages are these?": no name on the first page, a name not in the class list, or pages that seem to belong to two students. She picks the student, or two students and the page where the second starts. |
| D14 | **Readable PDF folders on disk:** `<Library>\Scripts\<Year>\<Class>\<Test>\<Student>.pdf`. |
| D15 | **⋯ menus:** test (Edit details, Grade boundaries, Delete test); class (Rename, Delete class). Deleting always asks first and says what goes with it. |
| D16 | **Claude's activity** shows in a status line at the bottom of the sidebar. When Claude is paused, a thin amber bar runs across the top of the main area. The title-bar status and the big yellow banner go. |
| D17 | **Monochrome app icon:** black tile, white answer sheet, grey lines, and the red circled mark kept as the only colour. |
| D18 | **Setup wizard:** same 7 steps, new look. Its Grades step sets the defaults that new tests start from. |

## 3. Design tokens

Replace the `:root` block in `src/renderer/src/styles.css` and remove the light theme and `prefers-color-scheme` rules. In `src/main/index.ts`, set `nativeTheme.themeSource = 'dark'` and the window `backgroundColor: '#0a0a0a'`.

```css
:root {
  color-scheme: dark;
  --bg: #0a0a0a;        /* window and main area */
  --panel: #111111;     /* side panel, pop-ups, cards, selected rows */
  --raised: #1a1a1a;    /* hover, selected sidebar item */
  --hover: #1f1f1f;
  --line: #262626;      /* dividers, table rules */
  --line-2: #333333;    /* control borders */
  --ink: #ededed;       /* main text, primary button fill */
  --muted: #a1a1a1;     /* secondary text, marks read by Claude */
  --faint: #666666;     /* labels, hints, column headers */
  --amber: #f5a524;  --amber-tint: rgba(245,165,36,.12);  --amber-ink: #f7c76b;
  --red:   #e5484d;  --red-tint:   rgba(229,72,77,.12);   --red-ink:   #f08b8e;
  --green: #3fb950;  --green-tint: rgba(63,185,80,.12);
  --r-ctl: 4px;   /* buttons, inputs, badges, menu items */
  --r-box: 6px;   /* panels, cards, pop-ups, menus */
  --font: 'Geist', 'Segoe UI', system-ui, sans-serif;
  --mono: 'Geist Mono', 'Cascadia Mono', Consolas, monospace;
}
```

- **Fonts:** Geist and Geist Mono (SIL Open Font License), bundled with the app. Add `@fontsource/geist-sans` and `@fontsource/geist-mono` (weights 400, 500, 600) and import them in `main.tsx`. Don't load fonts from the internet.
- **Type scale:** body 13px; secondary 12–12.5px; column headers and labels 12px in `--faint`, sentence case; page title (h1) 20px/600; pop-up title 15px/600; setup headings 18px/600. Numbers in tables and totals use Geist Mono with `font-variant-numeric: tabular-nums`, right-aligned.
- **Spacing:** 4px grid. Page padding 24px; header 18px top; rows 32px tall in the marks sheet, 40px in other tables.
- **Borders, not shadows:** 1px `--line` dividers everywhere. No `box-shadow` except the 1px focus ring.
- **Focus:** `outline: 1px solid var(--ink); outline-offset: 1px` on keyboard focus.
- **Motion:** only spinners, the progress shimmer and the turn-the-pile animation; all off under `prefers-reduced-motion`.
- **Icons:** lucide-react, 15px, stroke 1.6, `currentColor`.

## 4. Components

| Component | Look |
|---|---|
| Primary button | `--ink` fill, `--bg` text, 28px tall (32px in pop-up footers), radius `--r-ctl`, 500 weight. One per view. |
| Secondary button | Transparent, 1px `--line-2` border, `--ink` text; hover `--raised`. |
| Ghost button | No border, `--muted` text; hover `--raised` and `--ink`. |
| Danger button | `--red` fill, white text. Only inside a delete confirmation. |
| Icon button | 28×28 ghost button with a tooltip (`data-tip`). |
| Input / select | 32px, `--bg` fill, 1px `--line-2` border, radius `--r-ctl`; focus border `--ink`. |
| Tabs | Text only, `--muted`; current tab `--ink` with a 1px `--ink` underline sitting on the header's bottom rule. A count shows as a small mono number after the label. |
| Count badge | Mono 11px in a 4px-radius box, `--hover` fill, `--line-2` border. |
| Status dot | 7px circle: green done, amber to check, red error, grey idle. A spinning 13px ring means working. |
| Table | Header 12px `--faint`, 1px rules between rows, no zebra striping; hover row `--panel`; clickable rows show a chevron at the end. |
| Notice | 6px box: neutral (`--panel`, `--line-2`), amber (`--amber-tint`, amber border at 35%), red (`--red-tint`). Icon + one sentence + optional action button on the right. |
| Pop-up (modal) | Centred over a 60% black overlay; `--panel`, 1px `--line-2`, radius `--r-box`; header 15px/600 with an × icon button; footer right-aligned buttons over a top rule. |
| Menu (⋯, year switcher) | `--panel`, 1px `--line-2`, radius `--r-box`, 4px padding; items 30px with a 15px icon; destructive items in `--red`; dividers 1px `--line`. |
| Side panel | Slides over the right of the main area, 460px, `--panel`, left border `--line-2`; header with the student's name, status and an × icon button. |
| Toast | Bottom right, 340px, `--panel`, `--line-2` border; status dot or icon, one line, an optional action button. 4 seconds, or until clicked for errors. |
| Paused bar | 34px strip at the top of the main area: `--amber-tint`, amber text, one sentence plus Try now / Sign in / Resume. |
| Page thumbnail | The scanned page at 62px wide (strip) or full width (viewer); 1px `--line-2` border, 2px radius; skipped blank pages at 35% opacity with "blank". |
| Mark highlight | 2px `--amber` rectangle around the mark on the page image, 6px padding. |
| Empty state | Centred 32px icon in `--faint`, a 15px title, one sentence, one button. |

## 5. Layout and screens

### 5.1 Window

- Custom title bar, 34px: app icon + "MarkDock" in `--muted` at the left; Windows controls on the right. Nothing else.
- Below it: the sidebar (232px) and the main area. Pop-ups and toasts cover the whole window below the title bar.

### 5.2 Sidebar (all screens except setup)

Top to bottom:
1. **Year switcher** (e.g. "2026–27 ▾"). Its menu lists the years with a tick on the current one, then **New year…**.
2. **New test**: a full-width primary button. It opens the New test window with the class pre-selected if a class or test is open.
3. **Needs checking**: shows a count of scripts with status `check` or `error` across all tests of the year; hidden count when 0.
4. "Classes" label, then one row per class (chevron, name). The open class expands to list its tests; a test with scripts to check shows an amber dot. The selected item has a `--raised` background.
5. Spacer, then **Settings**.
6. **Claude status line** (bottom, above a top rule):
   - idle: grey dot "Claude ready";
   - working: spinner, "Reading 3 of 14 · Grade 10 A", or "Sorting pages · Grade 10 A", or "Reading the question paper";
   - paused: amber dot "Paused until 4:30 pm" or "Signed out".

  When there are no classes yet: "No classes yet" and an **Add class** button in place of the list.

### 5.3 Where the app opens

The last place she was: a class, a test tab, Needs checking or Settings. Store it as `settings.lastView` (`{ kind: 'class' | 'test' | 'needs' | 'settings', id?, tab? }`). With nothing stored, open the first class of the current year.

### 5.4 Needs checking

A page listing, grouped by test (test name, class), every script to check: dot, student (or "Unknown student"), reason, and a **Check** button that opens that test's Check tab on that script. When nothing is left: the empty state "Nothing to check. Every script MarkDock read is done."

### 5.5 Class page

- Header: class name; meta line "2026–27 · 32 students · 3 tests"; actions **New test** (secondary) and ⋯ (Rename, Delete class).
- **Tests** tab: table with Test, Date, Scripts, To check (amber number when above 0), Class average, and a chevron. Clicking a row opens the test. Empty: "No tests yet. Create a test with its question paper and mark scheme." with **New test**.
- **Students** tab: actions **Paste a list** and **From a photo of the register** (both are the existing features, in pop-ups); table with Roll, Name, Other spellings (aliases), plus icon buttons for edit and remove on hover.
- **Rename** is a small pop-up with one field. **Delete class** confirms: "Delete Grade 10 A? This deletes its 3 tests and 89 scripts with their marks and PDFs. This can't be undone."

### 5.6 New test window (D4)

A 760px pop-up: a step list on the left (Details, Question paper, Mark scheme, Questions and marks; done steps get a tick) and the step on the right. Footer: Cancel or Back at the left; Next, Create test or Confirm later at the right.

1. **Details:** Class (select, pre-filled), Test name, Date (today), Paper code (optional, e.g. 0500/12).
2. **Question paper:** a dashed drop area ("Drop the question paper here: a PDF or photos of the pages") with **Choose files**. Once added: the file name, page count, a thumbnail strip, Replace and Remove. A small link **I don't have it** skips the step.
3. **Mark scheme:** the same. If skipped, step 4 says the maximum marks come from the question paper.
4. **Questions and marks:**
   - while Claude reads: a spinner, "Claude is reading the question paper and mark scheme", and a thin progress line. **Confirm later** creates the test now; the Paper tab then shows a Confirm badge until she confirms.
   - when read: the editable table (Question, Label, Parts as `1a: 2, 1b: 2`, Max, Essay) and **Grade boundaries for this test** (pre-filled from Settings). **Create test** saves everything with `structure.confirmed = true`.
   - if both papers were skipped: a short note ("MarkDock will learn the questions from the first scripts") and the grade boundaries only.
   - if reading fails: a red notice with the reason and **Try again** / **Enter them myself** (an empty table).
   - if Claude is paused: an amber notice with the resume time; **Confirm later** stays available.

After creating, the test opens on its **Scan** tab.

### 5.7 Test workspace

- Header: breadcrumb (class name, clickable), the test name (h1), a meta line ("2 Dec 2026 · 28 scripts · 7 to check · class average 61%"), and actions **Export to Excel** and ⋯ (Edit details, which reopens the New test window at step 1; Grade boundaries; Delete test).
- Tabs: **Marks · Scan · Check (n) · Paper** (Paper shows an amber "Confirm" badge while the questions are unconfirmed).
- It opens on **Marks**, or on **Scan** when the test has no scripts yet.
- **Delete test** confirms: "Delete November mock · Paper 1? Its 28 scripts, their marks and PDFs are deleted. This can't be undone."

### 5.8 Marks tab

- The existing sheet, restyled: sticky # and Student columns; per question its part columns then the question mark; then Total, %, Grade, Rank. A **Remarks** toggle in the tab's toolbar shows or hides the per-question remark columns and Overall remarks (hidden by default, to keep the sheet narrow). The class average is in the footer row.
- Before each name: a status dot (green done, amber to check, red error, spinner reading). Rows still being read show skeleton bars in the mark cells.
- Cell colours: read marks `--muted`; typed marks bright white, 600 weight; unsure marks amber text on an amber tint; the Total column `--ink` 500.
- Click a cell: it gets a 1px `--ink` outline and the side panel opens on that student, scrolled to the page with the amber box around that mark. Double-click, Enter or typing a digit edits in place (Enter saves, Esc cancels). Learning from corrections works as before.
- Click a student's name: the side panel opens.
- **Side panel:** the name, status and "written as …"; pages grouped (thumbnail strip, click to enlarge, the shown page with the highlight); marks per question with her remark under each; Overall remark; actions **Change student** (select, which saves an alias), **Read again**, **Open PDF**, and **Delete script** (confirmed).
- Empty: "No scripts yet. Scan the marked scripts and the marks fill in here." with **Go to Scan**.
- Export shows a toast with the file path and **Open**.

### 5.9 Scan tab

- **Scanner line:** printer icon, "Canon G4780 · 192.168.1.14", then a status: green "Paper in the feeder" / red "No paper in the feeder" / red "Can't reach the scanner" with a **Settings** link. Polled every 3 seconds as now.
- **Three steps in one bordered strip:** (1) Scan the fronts, (2) Turn the pile and scan the backs, (3) MarkDock files them. The current step has a `--panel` fill and a filled number box; done steps show a tick.
  - Step 1: "Scripts face up, top edge first. Whole students only, up to 35 sheets." **Scan fronts**, disabled while the feeder is empty. While scanning: "Scanning… 14 pages" with **Stop**.
  - Step 2: the existing turn-the-pile animation (FeederGuide), restyled in greys with the TOP label in white. **Scan backs** and **Only one side has writing**. While scanning: "Scanning backs… 9 of 14".
  - Step 3: text only.
- **Import a scanned PDF** sits at the right of the scanner line (secondary button). While a PDF opens: a batch row "Opening Mock papers.pdf…".
- **No question paper** (skipped at creation): a neutral notice above the steps, "No question paper for this test. MarkDock learns the questions from the scripts." with **Add it** (opens the Paper tab).
- **Batches:** newest first. Each batch is a bordered box:
  - header: "Batch 2 · 28 pages · 10:42", the stage text and a thin progress line while working ("Sorting pages", "Filing under students", "Reading marks · student 3 of 7"), then a summary when done ("7 students filed · 2 to check");
  - one row per student, **pages grouped under the name** (D12): dot, name (or "Unknown student" in amber), "written as …" when it differs, the page thumbnails (blank backs faint), and at the right the total ("54 / 80") or the reason it needs checking, linking to Check;
  - failed: red text "Stopped: <reason>. The scanned pages are kept." and **Try again**;
  - waiting on Claude: "Waiting for Claude: carries on at 4:30 pm".
- "No pages came through. Check the papers are pushed into the feeder." is a warning toast.

### 5.10 Check tab

- Two columns, like an email inbox. **Left (300px):** the scripts to check: dot, student (or "Unknown student"), and the reason in one line. **Right:** the selected script.
- **Right side:** the page viewer (large page, the amber box on the mark in question, page switcher thumbnails above) and, beside it (320px), the reason as a notice, the fix controls, and **Looks right** (primary) / **Read again** / **Open in Marks**.
- Fix controls by reason:
  - **Name not matched:** "Written as 'Ish. Rao'"; a student select with the best guesses first; "The spelling is remembered for next time."
  - **Doesn't add up:** that question's part inputs and the written total, with the sum shown live.
  - **Hard to read:** the mark input, Claude's reading and its alternative ("read as 18, could be 13").
  - **No marking found:** **Type the marks** (opens the marks grid) or **Remove from this test**.
  - **Couldn't read:** the red reason, **Read again**.
  - **Claude's note:** the note text; Looks right.
  - **Whose pages are these?** (D13): all the pages in a strip. Choice: **One student** (select) or **Two students**: click the page where the second student starts (a vertical marker appears), then a select for each. Then **File these pages**, which refiles them, renames the PDFs and re-reads if needed.
- Reading again shows a spinner over the right side.
- After **Looks right** or a fix, the next script is selected.
- Empty: "Nothing to check. All 28 scripts are done." with **Open Marks**.

### 5.11 Paper tab

- Two rows, Question paper and Mark scheme: name, pages, **Open**, **Replace** (or **Add** when missing).
- **Questions and marks** table, read-only, with **Edit**. Editing switches to inputs with **Save** / **Undo changes**. While unconfirmed: an amber notice "Check the questions and marks Claude read, then confirm." and **Confirm questions and marks**.
- **Grade boundaries for this test:** a row of grade/minimum % inputs.
- With no papers: a neutral notice "No question paper. These questions were learned from the scripts so far." plus **Add question paper**.

### 5.12 Settings

Linear-style sections, each with a label column (title + one-line help) at the left and the controls at the right, separated by rules:
1. **Claude:** status row (green "Claude Code 2.1.330 · signed in", or amber "Signed out" with **Sign in**); **Check again**; Model for reading scripts as a segmented control (Default / Sonnet / Opus) with a one-line explanation.
2. **Library and backup:** Library folder (path, **Change**: confirms that the current library stays where it is), Backup folder (path, **Change**), **Back up now** with "Last backup 2 minutes ago".
3. **Scanner:** printer address, **Find printer**, status.
4. **Default grade boundaries:** grade/minimum % inputs; "New tests start with these."
5. **What MarkDock has learned:** its corrections (e.g. "Read 7, was 1 · 3 times") and her notes, with an input to add a note and a remove icon per note.
6. **About:** version, a link to the repo.

### 5.13 Setup wizard (first start)

Full window under the title bar, no sidebar. A step rail across the top (Welcome, Claude, Scanner, Folders, Classes, Grades, Done) and a 620px card with the step, Back/Continue in its footer. The steps and their states are as today: Claude checking / found / not installed / signed out ("Continue anyway"), scanner found / not reached ("Skip for now"), folders with Google Drive / OneDrive choices, year and classes with pasted lists, default grade boundaries, done → opens the first class.

## 6. Behaviour changes

1. **New test window** (D4) replaces the New test modal; it reuses `readStructure` and the structure table from `TestPage.tsx`.
2. **Per-test grade boundaries** (D5): `Test.gradeBoundaries?: GradeBoundary[]`, set at creation from `settings.gradeBoundaries`. `marks.ts` and `excel.ts` use `test.gradeBoundaries ?? settings.gradeBoundaries`.
3. **Delete test / Rename and delete class** (D15): new IPC handlers that remove `tests/<id>` (and the readable PDFs, D14), and update `library.json`.
4. **Readable PDFs** (D14): after `buildPdf`, also write (or move) the PDF to `Scripts\<Year>\<Class>\<Test>\<Student name>.pdf`. When the student changes, move it. Two scripts for the same student get " (2)". With no student yet: `Unknown student (ab12).pdf`. Keep `Script.pdf` pointing at it. Sanitise names for Windows (`<>:"/\|?*`). Renaming a class or test, or editing a student's name, renames the matching folder or file and updates `Script.pdf`. The backup mirrors the whole library folder, so these are backed up too.
5. **Filing issue** (D13): add `Issue.kind = 'filing'`. Raise it when the first page has no readable name, or when the classify step's answer shows a page sequence that looks like two scripts (two `first-page`-like pages, page numbers restarting). The Check fix calls a new `refileScript(script, splits: { studentId, fromPage }[])` that splits the pages into new scripts, rebuilds the PDFs and reads each again.
6. **Needs checking** (D2): computed from the scripts cache across the current year's tests.
7. **Reopen where she was** (5.3): `settings.lastView`.
8. **Dark only** (D6): remove the theme code and the `prefers-color-scheme` block.
9. **Icon** (D17): change `scripts/make-icons.mjs` (tile #0a0a0a, sheet #f4f4f4, lines #9a9a9a, keep the red mark #e5484d) and rerun it.
10. **Removed:** Home page, the global Scan papers and To check pages, the Scripts tab, the title-bar Claude status, the big yellow pause banner. Nothing they did is lost: each piece moved as described above.

## 7. Data model changes (src/shared/types.ts)

```ts
export interface Test {
  // ...existing fields
  gradeBoundaries?: GradeBoundary[]   // D5
}
export interface Issue {
  kind: 'name' | 'sum' | 'unreadable' | 'unmarked' | 'structure' | 'limit' | 'filing' | 'other'  // + 'filing' (D13)
  // ...
}
export interface Settings {
  // ...existing fields
  lastView?: { kind: 'class' | 'test' | 'needs' | 'settings'; id?: string; tab?: 'marks' | 'scan' | 'check' | 'paper' }
}
```

Old libraries load unchanged: every new field is optional.

## 8. Build order

Do it in this order and run `npm run typecheck` and `npm test` after each step:

1. Tokens, fonts, dark only, base components (buttons, inputs, tabs, tables, notices, pop-up, menu, toast, side panel, status dot). Restyle everything with the new tokens before moving anything.
2. New shell: title bar, sidebar (with the status line and paused bar), `lastView`. Remove Home, global Scan and To check pages.
3. Class page (Tests, Students, menus, rename, delete).
4. Test workspace header and tabs; move the Scan page into the Scan tab and the Check page into the Check tab (filtered to the test); fold the Scripts tab into the side panel.
5. New test window and per-test grade boundaries.
6. Batches grouped by student in the Scan tab; readable PDF folders; delete test.
7. The filing issue and "Whose pages are these?".
8. Settings layout, setup wizard restyle, icon.
9. Update `docs/HOW-IT-WORKS.md` for the new navigation (same scenarios, new clicks) and `CLAUDE.md`.
10. Run the app and walk through every state in the mockup's list; then build the installer.

## 9. Done when

- Every state listed in the mockup can be reached in the app and looks like the mockup.
- No pill shapes, no shadows, no teal; only amber, red and green as colours.
- A test can be created with both papers, with one, and with none; Confirm later works.
- A double-sided pile scans, files under each student, and shows grouped rows; a pile with an unnamed script produces "Whose pages are these?" and it can be filed.
- Deleting a test removes its folder and PDFs; renaming a class renames its readable PDF folder.
- Typecheck and tests pass; the installer builds.
