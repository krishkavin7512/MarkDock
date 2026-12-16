# MarkDock: notes for Claude

MarkDock is a Windows desktop app for one English teacher (Cambridge IGCSE, e.g. First Language English 0500 Paper 2). She marks answer scripts by hand in red ink. MarkDock scans the marked scripts on her Canon PIXMA G4780, has Claude read her marks and comments, and keeps a library of classes, tests, scripts and marks with a live, editable marks sheet and Excel export.

It was built by her son (the repo owner) in a long Claude Code session; this file is the handover so work can continue on her laptop. The user-facing walkthrough of every screen and scenario is [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md): keep it up to date when behaviour changes.

## How the AI part works (important)

- **No API key.** MarkDock drives the **Claude Code CLI** installed on her laptop, signed in with her own **Claude Pro** plan (same idea as the owner's earlier app "Echo"). Never switch this to the Anthropic API or ask for a key.
- Each job: write page images to `%TEMP%\markdock-jobs\<id>\`, run in that folder:
  `claude -p --restricted --tools Read --strict-mcp-config --no-session-persistence --output-format json --json-schema <schema> --append-system-prompt <SYSTEM> [--model sonnet|opus]`, prompt on stdin. The answer is `structured_output` in the JSON; errors come as `is_error` with text in `result`.
- `src/main/claude.ts`: finding claude.exe (or an npm `claude.cmd`, run through `process.execPath` with `ELECTRON_RUN_AS_NODE=1`), running jobs, classifying failures (`auth` / `limit` / `timeout` / `error`), sign-in check, opening `claude auth login`.
- `src/main/jobs.ts`: the four jobs and their prompts/schemas: `structureJob` (question paper + mark scheme → questions, parts, maxima, essay flags), `classifyJob` (thumbnails → which page starts which student, upside-down, printed page number), `scriptJob` (one student's marked pages → marks with boxes, remarks, summary, problems), `rosterJob` (register photo → names).
- One job at a time (queue in `src/main/index.ts`). Usage limit → pause until the parsed reset time (or 30 min), auto-retry, Windows notification. Signed out → pause until she signs in and presses Resume. Nothing is lost while paused.

### Gotchas already hit (don't reintroduce)
1. **Windows 8.3 temp paths.** `os.tmpdir()` can return `C:\Users\ABCDEF~1\...`; Claude Code refuses to Read from such paths (permission denial) and then answers without seeing the pages. Fixed by `realpathSync.native(tmpdir())` in `jobsRoot()`. Also: any `permission_denials` in the CLI's JSON now fails the job.
2. **A pile can go in back to front.** `bestStack` in `src/shared/order.ts` scores the scan order and its reverse (and every duplex interleaving) by printed page numbers and where the name pages fall.
3. **Only marked pages are sent** (red-ink detection + the first page, max 14) to save her Pro usage. The prompt must say which script pages were left out, otherwise Claude reports "pages missing". `readScript(..., pages: { total, sent })` does this.
4. Remarks = her written comments only, not one-word spelling corrections.
5. The Scan page stays mounted (hidden) so scans/batches survive page switches; it is created before the library loads, so its chosen test falls back to the newest test.
6. PowerShell 5.1 mangles JSON passed as an argument; always spawn from Node.

## Stack and commands

Electron 45 + electron-vite 6 + React 19 + TypeScript 7, same stack as the owner's PrintDock app (github.com/krishkavin7512/PrintDock). `.npmrc` has `legacy-peer-deps=true`.

```
npm install                      # if Electron's binary is missing: node node_modules/electron/install.js
npm run dev                      # dev app (add -w via `npx electron-vite dev -w` to restart main on changes)
npm run typecheck                # node + web tsconfigs
npm test                         # vitest: test/*.test.ts
npm run dist                     # release/MarkDock-Setup-<version>.exe (NSIS, per-user, unsigned)
node scripts/make-icons.mjs      # redraws build/icon.ico, build/icon.png, renderer icon
```
`npm run prepare-assets` (runs before dev/build) downloads Tesseract models (eng fast + osd) into `resources/tessdata` and copies pdf.js assets; both are git-ignored.

## Layout

- `src/shared/`: code both sides use. `types.ts` (Library, Test, TestStructure, Script, MarkCell, Issue, Learning, Settings…), `ai.ts` (Claude answer shapes), `marks.ts` (question mark = written total else sum of parts; paper total; sum checks; %, grades, ranks, stats), `names.ts` (fuzzy name match, aliases), `reading.ts` (Claude answer → Script: key normalising, remarks grouping, issues, structure growth, learning notes), `order.ts` (pairing two feeder passes by printed page numbers), `escl.ts` (scanner protocol).
- `src/main/`: `index.ts` (window, IPC, Claude queue, scanner, export, backup), `claude.ts`, `jobs.ts`, `store.ts` (settings in userData; library JSON in her library folder; backup mirror), `excel.ts` (exceljs export), `scanner/` (eSCL client + discovery, from PrintDock), `services/pdf.ts` (PDF building + Tesseract OCR).
- `src/preload/`: `window.markdock` API (`api.d.ts` is the contract).
- `src/renderer/src/`: `App.tsx` (shell, nav, Claude pause banner), `state.tsx` (context: settings, library, scripts cache, learning, queue, nav, toasts), `pages/` (Setup, Home, Library, TestPage, Scan, Check, Settings), `MarksSheet.tsx`, `PageView.tsx` (page + highlight box), `FeederGuide.tsx` (turn-the-stack animation), `Viewer.tsx`, `lib/pipeline.ts` (batch → students → marks), `lib/review.ts` (re-check after edits, approve, read again), `lib/roster.ts`, `lib/imaging.ts`, `lib/document.ts`.

## Data on disk (her laptop)

- Settings: `%APPDATA%\markdock\settings.json` (library folder, backup folder, scanner IP, model, grade boundaries, setupDone, current year).
- Library folder (default `Documents\MarkDock Library`): `library.json` (years, classes with students + aliases, tests with structure and paper files), `learning.json` (her corrections + notes), `tests\<testId>\scripts.json`, `pages\`, `scripts\<Student>.pdf`, `papers\` (question paper / mark scheme JPEGs + PDFs), `batches\<batchId>\raw-*.jpg` (raw scans kept so nothing needs rescanning).
- Backup: a mirror of the library folder in `<backup>\MarkDock Backup`, one minute after any change (new/changed files only).
- Student data never leaves the laptop except page images sent to Claude under her own account. Never commit sample papers or library data.

## Scanner facts (Canon PIXMA G4780)

eSCL over HTTPS at a fixed IP (default 192.168.1.14; "Find printer" uses Bonjour). ADF on top, takes 35 sheets, **no duplex**: double-sided scripts are scanned twice (fronts, then she turns the stack around as the animation shows and scans the backs). `duplexCandidates` + printed page numbers pick the right interleaving. Pages come out at 200 dpi A4; stored at 1400 px wide; sent to Claude at 1100 px (~2,200 image tokens each).

## Status (December 2026)

Phase 1 is done and was tested in the dev app on the owner's laptop:
- setup wizard, library, tests, the question-paper reading screen, scan flow (scanner reached, feeder status), PDF import, To check, marks sheet, settings;
- a 48-page sample pile (12 students, fed back to front) split into 12 four-page scripts in the right order, with names read;
- Claude read her red comment on a marked sample and matched the name to the class list;
- 19 unit tests; the installer builds.

**Not yet tested:** real scans of scripts with numeric marks (circled question marks, R/W component marks, totals). The samples available were mostly unmarked. The first thing to do on her laptop: scan 3 to 5 scripts she has marked, compare the marks sheet with her paper totals, and tune the `scriptJob` prompt in `src/main/jobs.ts` if needed. Two-pass scanning through the real feeder is also untested end to end; the pairing logic has unit tests only.

## NEXT: build the redesign (v0.2)

The owner agreed a full UI/UX redesign on 16 Dec 2026. **Build it next, before Phase 2.**
- Spec: [docs/REDESIGN.md](docs/REDESIGN.md). Decisions D1 to D18, tokens, components, every screen, behaviour and data-model changes, build order, done-when list.
- Mockup: [docs/mockup/index.html](docs/mockup/index.html). Open it in a browser; the list on the left has all 72 screens and states (setup, classes, new test, marks, scan, check, paper, settings, Claude paused, errors) with sample data.
- In short: dark only (Vercel palette, Geist fonts), flat with 4px/6px corners and no pills, colour only for status (amber unsure, red error, green done); a Linear-style sidebar (year, New test, Needs checking, classes and their tests, Settings) with no Home page; each test is a workspace with tabs Marks, Scan, Check, Paper; New test is a 4-step window that asks for the question paper and mark scheme up front; per-test grade boundaries; pages filed automatically under each student; unclear filing goes to Check as "Whose pages are these?"; readable PDF folders; no keyboard shortcuts.
- After building, update docs/HOW-IT-WORKS.md for the new navigation.

## Roadmap (agreed with the owner)

- **Phase 2**
  - Essay analysis: for essay questions (structure `essay: true`), a line-by-line analysis against the Cambridge standard for that paper (e.g. 0500 Paper 2 band descriptors), with corrections and suggestions; shown per script and summarised in the remarks columns.
  - Reports: class summary, student progress across tests, ranks and grades, printable report slips.
  - Chat assistant: a panel that answers questions about her library ("who dropped most since the mock?") using Claude Code with a small local read-only MCP tool over the library JSON.
- **Phase 3**
  - AI marking of unmarked scripts against the mark scheme, calibrated on 3–5 scripts she marks first, always shown as suggestions for her to accept.
  - Validation of her own marking (spot additions, inconsistencies between similar answers).

## Working with the owner

- He likes being asked questions before big features and given suggestions; explain in plain words.
- Test for real (run the app, drive it, check the files it writes) before saying something works; say plainly what wasn't tested.
- Never type or store passwords; he or his mom runs logins (`claude auth login`) themselves.
- Driving the dev app with computer use: native file dialogs take the foreground and block background typing until the user clicks away; type the full path into the File name box with `app_type` by coordinate and press Return with `app_key`.
