# MarkDock

A Windows app for a teacher who marks answer scripts by hand. Scan the marked scripts, and MarkDock reads her marks and comments, works out the totals, matches each script to the right student, and fills in a marks sheet she can edit and export to Excel. She only checks what it was unsure about.

- **Reads with Claude Code** on her own Claude Pro plan. No API key, no extra cost.
- **Scans straight from the Canon PIXMA G4780** feeder (35 sheets a go), double-sided piles included: scan the fronts, turn the pile round, scan the backs. MarkDock sorts out which page is which.
- **Library** by year, class and test. **New test** asks for the question paper and mark scheme up front; Claude reads the questions and maximum marks from them.
- **Files pages under each student by itself**, and asks only when it can't tell whose pages they are. Every script is also saved as a PDF in `Scripts\Year\Class\Test\Student.pdf`.
- **Marks sheet** with per-question remarks, totals, percentages, grades, ranks and class averages; click any mark to see where it was read on the page.
- **Needs checking**: only scripts where a name, a mark or an addition was unsure, each shown beside its page.
- **Dark, quiet design**: one sidebar, each test a workspace with Marks, Scan, Check and Paper tabs.
- **Everything stays on the laptop**, with an automatic copy to Google Drive or OneDrive. Only the marked pages are sent to Claude, under her own account.

**How to use it, screen by screen:** [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md)

## Install (on her laptop)

1. Install **Claude Code** and sign in with the Claude Pro account: open PowerShell and run `irm https://claude.ai/install.ps1 | iex`, then `claude auth login`.
2. Run `MarkDock-Setup-<version>.exe` from the latest release. Windows SmartScreen may warn because the installer isn't signed: **More info → Run anyway**.
3. MarkDock opens a short setup: Claude, scanner, folders, classes and grades.

## Develop

Needs Node 22+ and Windows.

```powershell
npm install
npm run dev          # the app with live reload (npx electron-vite dev -w also restarts the main process)
npm test             # unit tests
npm run typecheck
npm run dist         # release\MarkDock-Setup-<version>.exe
```

Working on this with Claude Code? Start with [CLAUDE.md](CLAUDE.md): how it works, where things are, what's been tested and what comes next.

## Roadmap

- **Phase 2:** line-by-line essay feedback to the Cambridge standard, class and student reports with report slips, a chat assistant for questions about her classes.
- **Phase 3:** AI marking of unmarked scripts (calibrated on a few she marks first), and checks of her own marking.
