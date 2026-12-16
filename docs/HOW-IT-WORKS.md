# How MarkDock works, step by step

Every scenario: what to click, what MarkDock does next, and where the result shows up. The flowcharts draw themselves on GitHub. If you only see code blocks, open this file on github.com.

**Contents**
1. [The screens](#1-the-screens)
2. [First start: the setup wizard](#2-first-start-the-setup-wizard)
3. [Classes and students](#3-classes-and-students)
4. [Making a test and adding the question paper](#4-making-a-test-and-adding-the-question-paper)
5. [Scanning marked scripts](#5-scanning-marked-scripts)
6. [Importing a scanned PDF instead](#6-importing-a-scanned-pdf-instead)
7. [What happens to a batch, behind the scenes](#7-what-happens-to-a-batch-behind-the-scenes)
8. [When something goes wrong during a batch](#8-when-something-goes-wrong-during-a-batch)
9. [Checking what MarkDock was unsure about](#9-checking-what-markdock-was-unsure-about)
10. [The marks sheet](#10-the-marks-sheet)
11. [The Scripts tab](#11-the-scripts-tab)
12. [Exporting to Excel](#12-exporting-to-excel)
13. [Backup and moving to a new laptop](#13-backup-and-moving-to-a-new-laptop)
14. [Settings](#14-settings)
15. [How MarkDock learns her marking](#15-how-markdock-learns-her-marking)
16. [A new school year](#16-a-new-school-year)
17. [Quick troubleshooting](#17-quick-troubleshooting)

---

## 1. The screens

```mermaid
flowchart LR
  subgraph Window["MarkDock window"]
    direction TB
    T["Title bar: shows what Claude is doing right now,<br/>e.g. Claude: read a script (2 waiting)"]
    B["Yellow banner under the title bar:<br/>only when Claude is paused"]
    subgraph Side["Left menu"]
      H["Home"]
      L["Library"]
      S["Scan papers"]
      C["To check + red count"]
      G["Settings"]
    end
  end
  H --> H1["Greeting, to-check banner,<br/>recent tests with class average"]
  L --> L1["Year picker, classes,<br/>Tests tab and Students tab"]
  L1 --> TP["Test page: Marks sheet, Scripts,<br/>Question paper tabs, Export to Excel"]
  S --> S1["3 steps: fronts, other sides, MarkDock reads.<br/>Batches list underneath"]
  C --> C1["One script at a time: pages on the left,<br/>what is unsure and the marks on the right"]
  G --> G1["Claude, Library and backup,<br/>Scanner, What MarkDock has learned"]
```

Messages pop up as small notes at the bottom of the window (for example "Exported to Excel"). When Claude has to stop for a while, Windows also shows a notification, so she sees it even when MarkDock is minimised.

---

## 2. First start: the setup wizard

It shows once, the first time MarkDock opens. Everything in it can be changed later in **Settings** or the **Library**.

```mermaid
flowchart TD
  A["Open MarkDock for the first time"] --> W["Step 1 Welcome: press Next"]
  W --> CL{"Step 2 Claude:<br/>MarkDock looks for Claude Code"}
  CL -->|"Found and signed in"| CLok["Green tick with the version"] --> N1["Next"]
  CL -->|"Not installed"| GI["Press Get Claude Code,<br/>install it, then Check again"] --> CL
  CL -->|"Installed, signed out"| SI["Press Sign in to Claude:<br/>a window opens, sign in with the<br/>Claude Pro account, then Check again"] --> CL
  CL -->|"Want to do it later"| CA["Continue anyway<br/>(reading waits until she signs in)"] --> N1
  N1 --> SC{"Step 3 Scanner:<br/>MarkDock tries the printer address"}
  SC -->|"Reached"| SCok["Shows the printer and whether<br/>paper is in the feeder"] --> N2["Next"]
  SC -->|"Not reached"| FP["Press Find printer, or type its address,<br/>then Check again. Printer must be on<br/>and on the same Wi-Fi"] --> SC
  N2 --> F["Step 4 Folders:<br/>Library folder (default Documents, MarkDock Library)<br/>Backup folder: press Use Google Drive / Use OneDrive"]
  F --> Y["Step 5 Year and classes:<br/>academic year, class names,<br/>paste each class list (one student per line)"]
  Y --> GR["Step 6 Grade boundaries:<br/>percent needed for each grade"]
  GR --> D["Step 7 All set: press Start using MarkDock"]
  D --> HOME["Home screen"]
```

---

## 3. Classes and students

```mermaid
flowchart TD
  L["Library"] --> YR["Pick the year at the top<br/>(New year makes another)"]
  YR --> AC["Add class: type a name, press Add"]
  AC --> CLS["Click the class"]
  CLS --> ST["Students tab"]
  ST --> P1["Paste a list: one per line.<br/>Roll numbers before or after the name,<br/>Excel columns and numbered lists all work"]
  ST --> P2["From a photo or PDF of the register:<br/>Claude reads the names, she checks the list"]
  ST --> P3["Edit a roll number or name in the table,<br/>or remove a student"]
  P1 --> LIST["Students table: roll, name,<br/>other spellings (aliases)"]
  P2 --> LIST
  P3 --> LIST
```

**Other spellings.** Students write their names differently ("M.V. Meenakshi", "Meenakshi M V"). MarkDock matches names loosely. When she picks the right student for a script by hand, the spelling on that script is saved as an alias, so next time it matches by itself.

---

## 4. Making a test and adding the question paper

The question paper and mark scheme tell MarkDock the questions, their parts and their maximum marks. It works without them, but it is more accurate with them.

```mermaid
flowchart TD
  A["Library, click the class, Tests tab"] --> B["New test: name e.g. November mock, Paper 2, and date.<br/>Press Create test"]
  B --> TP["The test page opens"]
  TP --> QP["Question paper tab"]
  QP --> ADD["Press Add next to Question paper,<br/>and next to Mark scheme:<br/>pick a PDF, or photos of the pages"]
  ADD --> RD["Press Read the questions and marks with Claude"]
  RD --> WAIT["Title bar: Claude: read the question paper"]
  WAIT --> TBL["Note: Found N questions. Check them below, then confirm.<br/>A table appears: question, parts, maximum marks,<br/>which ones are essays"]
  TBL --> ED{"Anything wrong?"}
  ED -->|"Yes"| FIX["Edit the table. Parts are typed like 1a: 2, 1b: 3.<br/>Writing parts such as R and W or C and S<br/>are parts too. Undo changes puts it back"]
  FIX --> CONF
  ED -->|"No"| CONF["Press Confirm questions and marks"]
  CONF --> DONE["Note: Questions confirmed.<br/>The marks sheet columns now follow the paper"]
  TP -.->|"No paper added"| NOQ["Scan page shows a yellow note:<br/>This test has no question paper yet. Add it.<br/>Scanning still works: MarkDock learns the<br/>questions from what she wrote on the scripts"]
```

---

## 5. Scanning marked scripts

The Canon G4780 feeder holds 35 sheets and scans one side at a time. So a double-sided pile goes through twice. Put in **whole students only**: never split one student's sheets across two piles.

```mermaid
flowchart TD
  A["Scan papers"] --> T["Pick the test at the top right"]
  T --> F{"Paper in the feeder?<br/>(checked every 3 seconds)"}
  F -->|"No"| E["Red note: No paper in the feeder.<br/>Scan button is greyed out"] --> F
  F -->|"Printer unreachable"| UR["Red note: Can't reach the scanner.<br/>Turn the printer on, check Wi-Fi,<br/>or fix the address in Settings"]
  F -->|"Yes"| S1["Step 1: scripts face up, top edge first.<br/>Press Scan"]
  S1 --> P1["Scanning... 12 pages<br/>(Stop is there if something jams)"]
  P1 --> Q{"Do the scripts have writing<br/>on the back of the sheets?"}
  Q -->|"Yes"| FL["Step 2 lights up with an animation<br/>showing how to turn the pile around"]
  FL --> S2["Put the pile back as shown,<br/>press Scan the other sides"]
  S2 --> P2["Scanning... 9 of 12"]
  P2 --> BATCH
  Q -->|"No"| ONE["Press Only one side has writing"] --> BATCH
  BATCH["Step 3: a new line appears under Batches:<br/>test name, pages, and what is happening now"]
  BATCH --> NEXT["She can load the next pile and scan again<br/>straight away. Batches are read one after another"]
  BATCH --> RES["When done: N students read, M to check.<br/>Marks button opens the marks sheet"]
```

**Blank backs are fine.** MarkDock spots empty pages and skips them. **Pages in the wrong order or upside down are fine too.** MarkDock puts them in order from the printed page numbers and turns upside-down pages round.

---

## 6. Importing a scanned PDF instead

For scripts scanned elsewhere (a phone scanner app, the school copier).

```mermaid
flowchart TD
  A["Scan papers, step 3 card"] --> B["Press Import a scanned PDF"]
  B --> C["Pick one or more PDFs or photos"]
  C --> D["Opening the file name...<br/>(the PDF is turned into page images)"]
  D --> E["A new line under Batches,<br/>then exactly as a scanned batch"]
```

A PDF is treated as one pass, already in page order. If the whole pile went in back to front, MarkDock notices (each student's name page would come last) and turns the order round.

---

## 7. What happens to a batch, behind the scenes

```mermaid
flowchart TD
  R["Raw pages"] --> K["Kept in the library first:<br/>batches folder, so nothing needs rescanning"]
  K --> BL["On the laptop: find blank pages<br/>and pages with red ink"]
  BL --> CF["Claude looks at small copies, 40 at a time:<br/>which page starts a new student, the name,<br/>printed page number, upside down?<br/>Batch line: Sorting pages into students"]
  CF --> ROT["Turn upside-down pages round"]
  ROT --> ORD["Put pages in order: fronts and backs interleaved,<br/>or a reversed pile turned round"]
  ORD --> SPL["Split into students at each first page"]
  SPL --> PER["For each student:<br/>Batch line: Reading marks, Student 3 of 14"]
  PER --> MK{"Any red ink<br/>on the script?"}
  MK -->|"No"| UNM["Saved as To check:<br/>No marking found on this script"]
  MK -->|"Yes"| SEND["Send the first page and the marked pages<br/>(max 14) to Claude, plus what it has learned"]
  SEND --> ANS["Claude answers: name, every mark with where it is<br/>on the page, how sure it is, her written comments,<br/>a short summary, anything odd"]
  ANS --> CHK["MarkDock: matches the name to the class list,<br/>adds up parts and questions, compares with<br/>the totals she wrote"]
  CHK --> OK{"Everything sure<br/>and adding up?"}
  OK -->|"Yes"| DONE["Done: row in the marks sheet"]
  OK -->|"No"| TC["To check: row in the marks sheet<br/>with amber cells, and in the To check list"]
  DONE --> PDF["A PDF of the student's script is saved"]
  TC --> PDF
```

Only the marked pages go to Claude, which keeps her Claude Pro usage low. Pages stay on the laptop otherwise.

---

## 8. When something goes wrong during a batch

```mermaid
flowchart TD
  X["A Claude job fails"] --> W{"Why?"}
  W -->|"Usage limit reached"| LIM["Yellow banner: Claude is paused.<br/>It carries on by itself at 4:30 pm.<br/>Windows notification too"]
  LIM --> AUTO["Waits, then continues where it stopped.<br/>Try now retries early"]
  W -->|"Signed out of Claude"| AU["Yellow banner with Sign in to Claude.<br/>Windows notification"]
  AU --> SIGN["Press Sign in to Claude, sign in,<br/>then press Resume"] --> CONT["Continues where it stopped"]
  W -->|"One student's script failed"| ONE["That script: status Error, in To check:<br/>Claude couldn't read this script.<br/>The rest of the batch carries on"]
  ONE --> RA["Press Read again on the To check page<br/>or the Scripts tab"]
  W -->|"The whole batch stopped"| ALL["Batch line: Stopped: reason.<br/>The scanned pages are kept"]
  ALL --> TA["Fix the cause, press Try again.<br/>No rescanning needed"]
  W -->|"No pages came through"| NP["Note: No pages came through.<br/>Check the papers are pushed into the feeder"]
```

Nothing is lost while paused: jobs wait in line and the title bar shows how many are waiting.

---

## 9. Checking what MarkDock was unsure about

She only looks at what MarkDock flags. The red number next to **To check** counts them.

```mermaid
flowchart TD
  A["Click To check, or Check now on Home"] --> P["One script at a time.<br/>Left: its pages, with an outline round the mark in question.<br/>Right: what is unsure, the student, the marks"]
  P --> WHY{"What does it say?"}
  WHY -->|"Name not matched"| N["Pick the right student from the list.<br/>The spelling is remembered for next time"]
  WHY -->|"Parts don't add up / total differs"| S["Look at the outlined marks and fix the wrong one<br/>in the marks grid, or type the written total"]
  WHY -->|"A mark was hard to read"| U["Read it on the page, type the right number"]
  WHY -->|"No marking found"| UM["Not marked yet, or her marks are in another colour.<br/>Type the marks by hand, or mark it and scan again"]
  WHY -->|"Claude's own note,<br/>e.g. a page seems missing"| O["Read the note, check the pages,<br/>fix anything needed"]
  N --> FIN
  S --> FIN
  U --> FIN
  UM --> FIN
  O --> FIN
  FIN{"Happy with it?"}
  FIN -->|"Yes"| LR["Press Looks right: script is Done and<br/>leaves the list. Next one shows"]
  FIN -->|"Want Claude to try again"| RA["Press Read again: re-sends the pages,<br/>using anything it has learned since"]
  FIN -->|"Want to see the whole class"| MS["Press Open marks sheet"]
  P --> NAV["Arrows at the top right:<br/>previous / next script"]
```

---

## 10. The marks sheet

On the test page, **Marks sheet** tab. It fills in live while a batch is being read.

```mermaid
flowchart TD
  A["Test page, Marks sheet tab"] --> G["One row per student. Columns per question:<br/>its parts, the question mark, her remarks.<br/>Then Total, %, Grade, Rank, Overall remarks.<br/>Class average along the bottom"]
  G --> CL["Click a cell"] --> DR["A side panel opens with the page,<br/>the mark outlined where it was found"]
  G --> ED["Double-click, press Enter,<br/>or just type a number"] --> SAVE["The cell turns teal (typed by her).<br/>Totals, %, grade and rank update at once"]
  SAVE --> LEARN["If it corrected Claude's reading,<br/>MarkDock remembers the correction"]
  G --> COL["Amber cells: Claude was not sure.<br/>Teal cells: typed by her.<br/>Plain: read with confidence"]
```

**How the question mark is worked out:** the total she wrote for the question if there is one, otherwise the sum of its parts. **Paper total:** the sum of question marks. If she wrote a total on the script and it differs, the script goes to To check.

---

## 11. The Scripts tab

```mermaid
flowchart TD
  A["Test page, Scripts tab"] --> L["Every script: student, pages, status<br/>(Done, To check, Error)"]
  L --> AS["Student drop-down: assign or change who it belongs to"]
  L --> PG["Pages: see the whole script"]
  L --> OP["Open the PDF: the script as one PDF file"]
  L --> RA["Read again with Claude"]
  L --> DEL["Delete this script: asks first,<br/>removes it and its marks"]
```

---

## 12. Exporting to Excel

```mermaid
flowchart LR
  A["Test page"] --> B["Press Export to Excel"] --> C["Choose where to save.<br/>Default: Documents, Class - Test.xlsx"] --> D["The file opens in Excel:<br/>the same sheet with formulas,<br/>grades and class statistics"]
```

The marks sheet in MarkDock stays the main copy. Exporting again any time makes a fresh file.

---

## 13. Backup and moving to a new laptop

```mermaid
flowchart TD
  A["Any change: scan, edit, new test"] --> B["One minute later MarkDock copies<br/>new and changed files to the backup folder:<br/>Google Drive or OneDrive, MarkDock Backup"]
  S["Settings, Back up now"] --> B
  B --> C["Drive or OneDrive syncs it to the cloud"]
  C --> NEW["New laptop: install MarkDock and Claude Code,<br/>let Drive or OneDrive sync, then in Settings<br/>set the Library folder to the MarkDock Backup folder<br/>(or copy it to Documents first)"]
```

Everything lives in one folder (the Library folder), so copying that folder is a complete backup.

---

## 14. Settings

```mermaid
flowchart TD
  A["Settings"] --> C["Claude: Check Claude, Sign in again,<br/>Model for reading scripts:<br/>default, Sonnet (lighter on usage) or Opus (most careful)"]
  A --> L["Library and backup: Library folder,<br/>Backup folder, Back up now"]
  A --> S["Scanner: Printer address, Find printer"]
  A --> W["What MarkDock has learned:<br/>corrections it remembers, and notes she adds<br/>e.g. I write the question total in a circle"]
```

Changing the Library folder asks first: the old library stays where it is, and MarkDock opens (or starts) the one in the new folder.

---

## 15. How MarkDock learns her marking

```mermaid
flowchart LR
  A["She corrects a mark Claude misread,<br/>e.g. Claude read 7, she typed 1"] --> B["Saved as a correction"]
  N["She adds a note in Settings,<br/>e.g. I write R and W marks on essays"] --> B
  B --> C["The most common corrections and her notes<br/>are sent with every script Claude reads next"]
  C --> D["Fewer amber cells over time"]
```

The questions learn too: if a test has no confirmed question paper, each script Claude reads adds any new questions and parts it found to the test.

---

## 16. A new school year

```mermaid
flowchart LR
  A["Library"] --> B["New year, e.g. 2027-28"] --> C["Add the new classes<br/>and paste their lists"] --> D["Last year's classes and tests<br/>stay under last year"]
```

---

## 17. Quick troubleshooting

| What she sees | Where | What to do |
|---|---|---|
| Claude is paused, carries on at a time | Yellow banner | Nothing: it resumes by itself. **Try now** retries early |
| Claude is paused, sign in | Yellow banner | **Sign in to Claude**, sign in, then **Resume** |
| No paper in the feeder | Scan page, red | Push the pile fully into the feeder |
| Can't reach the scanner | Scan page, red | Printer on, same Wi-Fi; **Settings > Find printer** |
| Stopped: ... The scanned pages are kept | Batch line | Fix the cause, **Try again** |
| No marking found on this script | To check | Not marked yet, or not red ink: type marks by hand |
| The parts add up to X, but Y is written | To check | Fix the misread mark or the written total |
| Name not matched | To check | Pick the student; the spelling is remembered |
| Claude Code not found | Setup / Settings | Install Claude Code, **Check again** |
| Lots of amber cells | Marks sheet | Add the question paper and confirm it; add notes in Settings |
