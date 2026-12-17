<p align="center">
  <img src="build/icon.png" width="104" alt="MarkDock icon">
</p>

<h1 align="center">MarkDock</h1>

<p align="center">
  <b>Scan the marked scripts. The marks sheet fills itself.</b><br>
  A Windows app for teachers who mark answer scripts by hand. It reads the marks and remarks off the scanned pages,<br>
  files every page under the right student, and builds a marks sheet you can check, edit and export to Excel.
</p>

<p align="center">
  <a href="https://github.com/krishkavin7512/MarkDock/releases/download/v0.2.0/MarkDock-Setup-0.2.0.exe"><img src="https://img.shields.io/badge/Download_for_Windows-v0.2.0-e5484d?style=for-the-badge&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0id2hpdGUiPjxwYXRoIGQ9Ik0zIDNoOC41djguNUgzem05LjUgMEgyMXY4LjVoLTguNXpNMyAxMi41aDguNVYyMUgzem05LjUgMEgyMVYyMWgtOC41eiIvPjwvc3ZnPg==" alt="Download MarkDock for Windows"></a>
  &nbsp;
  <a href="https://krishkavin7512.github.io/MarkDock/"><img src="https://img.shields.io/badge/Website-krishkavin7512.github.io%2FMarkDock-1a1a1a?style=for-the-badge" alt="MarkDock website"></a>
</p>

<p align="center">
  <a href="https://github.com/krishkavin7512/MarkDock/releases/latest"><img src="https://img.shields.io/github/v/release/krishkavin7512/MarkDock?style=flat-square&label=release&color=ededed&labelColor=1a1a1a" alt="Latest release"></a>
  <a href="https://github.com/krishkavin7512/MarkDock/releases"><img src="https://img.shields.io/github/downloads/krishkavin7512/MarkDock/total?style=flat-square&color=ededed&labelColor=1a1a1a" alt="Downloads"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%C2%B7%2011-ededed?style=flat-square&labelColor=1a1a1a" alt="Windows 10 and 11">
  <img src="https://img.shields.io/badge/reads%20with-Claude%20Code-d97757?style=flat-square&labelColor=1a1a1a" alt="Reads with Claude Code">
  <img src="https://img.shields.io/badge/Electron%20%C2%B7%20React%20%C2%B7%20TypeScript-ededed?style=flat-square&labelColor=1a1a1a&logo=electron&logoColor=ededed" alt="Electron, React, TypeScript">
</p>

<br>

<p align="center">
  <img src="docs/images/marks.png" alt="The marks sheet for a class, with one student's script open beside it and the mark it was read from outlined on the page" width="100%">
</p>
<p align="center"><sub>Click any mark and the page opens at the spot it was read from. Every name, mark and page in these screenshots is made up.</sub></p>

<br>

## From a pile of paper to a marks sheet

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>1 · Scan</h3>
      Put the marked pile in the printer's feeder and press <b>Scan</b>. Written on both sides? Turn the pile round and scan the backs. Or import a PDF from any scanner.
    </td>
    <td width="33%" valign="top">
      <h3>2 · Claude reads</h3>
      Blank pages are dropped, upside-down pages turned, the pile split into one script per student. Every red mark, total and remark is read and matched to the class list.
    </td>
    <td width="33%" valign="top">
      <h3>3 · Check and export</h3>
      Anything unsure waits in <b>Check</b>, shown beside its page. Everything else is already in the marks sheet, ready for <b>Export to Excel</b>.
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/images/script-page-1.jpg" width="31%" alt="A made-up marked answer script: short answers with ticks and circled marks">
  &nbsp;
  <img src="docs/images/script-page.jpg" width="31%" alt="A made-up marked essay page: a red remark and circled reading, writing and total marks">
</p>
<p align="center"><sub>A demo script. MarkDock reads the red ink: circled marks, question totals, the paper total and the remarks.</sub></p>

<br>

## A closer look

### Check only what it wasn't sure about
Every script MarkDock couldn't be certain about lands in **Check**, oldest first, with the page open and the doubtful spot outlined: a mark that's hard to read, a question whose parts don't add up to the written total, a name that isn't on the class list, pages it can't place. Fix it in one box, or press **Looks right**.

<img src="docs/images/check.png" alt="The Check tab: three scripts to check, a page with a hard-to-read mark outlined, and a box to confirm it">

### Scanning that files itself
Scan up to 35 sheets at a time straight from a **Canon PIXMA G4780** on the same Wi-Fi. MarkDock sorts the pages, works out where each student's script begins, and files the pages under each name. When it can't tell whose pages they are, it asks. Each script is also saved as a readable PDF in `Scripts\Year\Class\Test\Student.pdf`.

<img src="docs/images/scan.png" alt="The Scan tab: scanner status, the three scanning steps, and a batch of scripts filed under each student with their totals">

### New tests start with the paper
**New test** asks for the question paper and the mark scheme before anything is scanned. Claude reads every question, its parts and their maximum marks, and you confirm them. No paper to hand? Skip it: MarkDock learns the questions from the first scripts, or you type them in.

<img src="docs/images/new-test.png" alt="The New test window on its Question paper step, with a drop area for the paper">

### One click from a mark to the script
The marks sheet has every part, question total, paper total, percentage, grade and rank, plus the class average. Grey numbers were read by Claude, white ones were typed by you, amber ones were unsure. Click a student to see their pages, each question's marks and every remark the teacher wrote.

<img src="docs/images/student.png" alt="A student's panel beside the marks sheet: page thumbnails, marks per question with the additions, and the teacher's remarks">

<details>
<summary><b>More screens</b>: Needs checking, Paper, Settings, Class</summary>
<br>

**Needs checking** gathers every script to check across all classes in the year.
<img src="docs/images/needs-checking.png" alt="The Needs checking page listing three scripts across one test">

**Paper** keeps the question paper, mark scheme, the questions and marks, and the grade boundaries for the test.
<img src="docs/images/paper.png" alt="The Paper tab with the stored papers, the questions and marks table, and grade boundaries">

**Settings** covers Claude, the library and backup folders, the scanner, default grade boundaries, and what MarkDock has learned from your corrections.
<img src="docs/images/settings.png" alt="Settings: Claude status and model, library and backup, scanner, grade boundaries">

**Class** pages list each test with its date, scripts, scripts to check and class average.
<img src="docs/images/class.png" alt="A class page listing three tests with their class averages">

</details>

<br>

## Everything it does

|   |   |
|---|---|
| **Reads the marking** | Part marks, question totals, the paper total, essay marks and written remarks, in red ink. Additions are checked against what's written. |
| **Knows whose script it is** | Reads the name on the first page and matches it to the class list, nicknames and misspellings included. Names you confirm are remembered. |
| **Sorts messy piles** | Drops blank pages, turns upside-down pages, puts pages in order, and splits the pile into one script per student. Double-sided piles too. |
| **Marks sheet** | Editable cells, totals, percentages, grades, ranks, class averages, remarks on or off. Export to a formatted Excel workbook. |
| **Library** | Years, classes and tests in one sidebar. Students per class, with roll numbers. Each test keeps its papers, scripts and PDFs together. |
| **Learns** | Every correction is remembered. Repeated corrections become notes Claude follows in later reads. |
| **Copes with limits** | If the Claude plan's usage limit is reached, reading pauses and carries on by itself when it resets. Nothing is lost. |
| **Backs up** | An automatic copy of the library to a Google Drive or OneDrive folder, plus **Back up now**. |

<br>

## How it works

```mermaid
flowchart LR
  A["Scan or import<br/>the marked pile"] --> B["Drop blank pages,<br/>find the red ink"]
  B --> C["Claude sorts the pages:<br/>first pages, order, upside down"]
  C --> D["One script<br/>per student"]
  D --> E{"Clear whose<br/>pages they are?"}
  E -- no --> F["Asks you:<br/>Whose pages are these?"]
  E -- yes --> G["Claude reads the name,<br/>marks and remarks"]
  F --> G
  G --> H{"Sure about<br/>everything?"}
  H -- yes --> I["Marks sheet"]
  H -- no --> J["Check tab,<br/>beside the page"]
  J --> I
  I --> K["Excel, PDFs, backup"]
```

MarkDock runs **Claude Code** in the background, under the teacher's own Claude plan, one job at a time. There's no API key and no MarkDock server. Blank pages never leave the laptop; written pages go to Claude as small thumbnails to sort the pile, and only the name page and the marked pages are sent at full size to be read.

The full walkthrough, screen by screen and case by case, with a diagram for each: **[docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md)**

<br>

## Private by design

- **The library lives on the laptop**: scans, marks, PDFs and class lists, in a plain folder you choose.
- **Claude sees only what it needs**, under your own Claude account: small thumbnails of the written pages to sort them, the name page and the marked pages to read them, and the question paper if you add one. Blank pages are never sent.
- **No accounts, no tracking, no MarkDock server.** The backup is a copy in your own Google Drive or OneDrive folder.

<br>

## Install

**You need:** Windows 10 or 11 (64-bit), a **Claude Pro or Max** plan, and an internet connection while scripts are being read. For one-click scanning, a **Canon PIXMA G4780** on the same Wi-Fi; any other scanner works through **Import a scanned PDF**.

1. **Install Claude Code** and sign in with your Claude account. In PowerShell:
   ```powershell
   irm https://claude.ai/install.ps1 | iex
   claude auth login
   ```
2. **[Download MarkDock-Setup-0.2.0.exe](https://github.com/krishkavin7512/MarkDock/releases/download/v0.2.0/MarkDock-Setup-0.2.0.exe)** (142 MB) and run it. The installer isn't code-signed, so Windows SmartScreen may warn you: **More info → Run anyway**.
3. MarkDock opens a short setup: Claude, scanner, folders, classes and grade boundaries. Then make your first test.

<br>

## FAQ

<details>
<summary><b>Does it mark the scripts?</b></summary>
<br>
Not yet. MarkDock reads the marks the teacher has already written. A script with no red marking is filed under the student's name and flagged <i>No marking found</i>, so you can type the marks in or remove it. Marking unmarked scripts is on the roadmap.
</details>

<details>
<summary><b>What does it cost?</b></summary>
<br>
MarkDock is free. Reading uses your own Claude Pro or Max plan through Claude Code, so there's no API key and nothing extra to pay.
</details>

<details>
<summary><b>What if it reads a mark wrong?</b></summary>
<br>
Click the mark: the page opens with the spot it was read from outlined. Type the right number. The correction is remembered, and repeated corrections turn into notes Claude follows next time.
</details>

<details>
<summary><b>What if the marking isn't in red?</b></summary>
<br>
MarkDock looks for red ink to find the marked pages. Marking in another colour isn't picked up yet.
</details>

<details>
<summary><b>Which scanners work?</b></summary>
<br>
The Canon PIXMA G4780 scans straight into the app over Wi-Fi. With anything else, scan to a PDF (or take photos of the pages) and use <b>Import a scanned PDF</b> on the Scan tab.
</details>

<br>

## Develop

Needs Node 22+ and Windows.

```powershell
npm install
npm run dev          # the app with live reload (npx electron-vite dev -w also restarts the main process)
npm test             # unit tests
npm run typecheck
npm run dist         # release\MarkDock-Setup-<version>.exe
```

Working on this with Claude Code? Start with **[CLAUDE.md](CLAUDE.md)**: how it works, where things are, what's been tested and what comes next. The design spec is [docs/REDESIGN.md](docs/REDESIGN.md), with a clickable [mockup of every screen](https://krishkavin7512.github.io/MarkDock/mockup/).

## Roadmap

- **Phase 2:** line-by-line essay feedback to the Cambridge standard, class and student reports with report slips, a chat assistant for questions about your classes.
- **Phase 3:** AI marking of unmarked scripts (calibrated on a few the teacher marks first), and checks of the teacher's own marking.

<br>

<p align="center"><sub>Built with Electron, React and Claude Code · © 2026 Kavin Krish</sub></p>
