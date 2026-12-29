# How MarkDock works, step by step

Every scenario: what to click, what MarkDock does next, and where the result shows up. This describes version 0.3 (Claude can mark scripts too). The flowcharts draw themselves on GitHub. If you only see code blocks, open this file on github.com.

**Contents**
1. [The window](#1-the-window)
2. [First start: setup](#2-first-start-setup)
3. [Years, classes and students](#3-years-classes-and-students)
4. [Making a test](#4-making-a-test)
5. [Scanning scripts](#5-scanning-scripts)
6. [Importing a scanned PDF instead](#6-importing-a-scanned-pdf-instead)
7. [What happens to a pile, behind the scenes](#7-what-happens-to-a-pile-behind-the-scenes)
8. [When something goes wrong](#8-when-something-goes-wrong)
9. [Checking what MarkDock was unsure about](#9-checking-what-markdock-was-unsure-about)
10. [Whose pages are these?](#10-whose-pages-are-these)
11. [The marks sheet](#11-the-marks-sheet)
12. [The Paper tab](#12-the-paper-tab)
13. [Exporting to Excel](#13-exporting-to-excel)
14. [The scripts as PDFs](#14-the-scripts-as-pdfs)
15. [Backup and moving to a new laptop](#15-backup-and-moving-to-a-new-laptop)
16. [Settings](#16-settings)
17. [How MarkDock learns her marking](#17-how-markdock-learns-her-marking)
18. [Quick troubleshooting](#18-quick-troubleshooting)
19. [Claude marks the scripts](#19-claude-marks-the-scripts)
20. [The tutorial](#20-the-tutorial)

---

## 1. The window

Dark, with one sidebar on the left. There is no home page: MarkDock reopens where she left off.

```mermaid
flowchart LR
  subgraph Side["Sidebar"]
    direction TB
    Y["Year menu: switch year, New year"]
    N["New test button"]
    C["Needs checking, with a count"]
    K["Classes, each opening to its tests.<br/>An amber dot marks a test with scripts to check"]
    T["Tutorial: shows every screen<br/>with a made-up class"]
    S["Settings"]
    L["Status line: Claude ready,<br/>or what Claude is doing right now"]
  end
  C --> NC["Every script to check,<br/>grouped by test, each with Check"]
  K --> CP["Class page: Tests tab and Students tab"]
  K --> TP["Test page: tabs Marks, Scan, Check, Paper,<br/>Export to Excel and a More menu"]
  S --> SP["Settings page in sections"]
```

- **Colour means something only when it is needed:** amber is "please check", red is "couldn't do it", green is "done or working".
- **Small notes** pop up at the bottom right (for example "Unit test 3 created"). Error notes stay until she clicks them.
- **When Claude has to stop** (usage limit or signed out), an amber bar appears across the top of the page, and Windows shows a notification too.

---

## 2. First start: setup

It shows once, the first time MarkDock opens. Seven steps along the top. Everything can be changed later in Settings or the sidebar.

```mermaid
flowchart TD
  A["Open MarkDock for the first time"] --> W["1 Welcome: what is needed. Press Start"]
  W --> CL{"2 Claude: MarkDock looks for Claude Code"}
  CL -->|"Found and signed in"| CLok["Green dot with the version"] --> N1["Continue"]
  CL -->|"Not installed"| GI["Press Install Claude Code: a window opens<br/>and Anthropic's installer runs in it.<br/>When it has finished, Check again"] --> CL
  CL -->|"Installed, signed out"| SI["Press Sign in to Claude:<br/>a window opens, she signs in herself,<br/>then Check again"] --> CL
  CL -->|"Later"| CA["Continue anyway:<br/>reading waits until she signs in"] --> N1
  N1 --> SC{"3 Scanner: MarkDock looks for the printer"}
  SC -->|"Answered"| SCok["Green dot, and whether paper<br/>is in the feeder"] --> N2["Continue"]
  SC -->|"No answer"| FP["Check the printer is on and on the same Wi-Fi.<br/>Find printer searches the network.<br/>Or type the address from the printer's network settings.<br/>Or Skip for now and import PDFs"] --> SC
  N2 --> F["4 Folders: the library folder,<br/>and a backup folder: Google Drive, OneDrive or Choose"]
  F --> Y["5 Year and classes: the academic year,<br/>a class name and its pasted list. Add class for more"]
  Y --> GR["6 Grade boundaries: the lowest percent for each grade"]
  GR --> D["7 Done: a summary of what is set up.<br/>Start using MarkDock"]
  D --> CLS["The first class opens"]
```

---

## 3. Years, classes and students

```mermaid
flowchart TD
  YR["Sidebar, year menu"] --> NY["New year: type e.g. 2027-28.<br/>Last year's classes and tests stay under last year"]
  PLUS["Sidebar, the plus next to Classes"] --> AC["Add class: type a name"]
  AC --> CLS["The class page opens"]
  CLS --> MORE["More menu: Rename class, Delete class<br/>(asks first, says how many tests and scripts go with it)"]
  CLS --> ST["Students tab"]
  ST --> P1["Paste a list: one per line. Roll numbers before<br/>or after the name, Excel columns and numbered lists all work"]
  ST --> P2["From a photo of the register: pick a photo or PDF,<br/>Claude reads the names, she ticks and fixes them, then adds"]
  ST --> P3["Edit a roll number or name, or remove a student"]
  P1 --> LIST["Students table: roll, name, other spellings"]
  P2 --> LIST
  P3 --> LIST
```

**No duplicates.** Typing a year that is there already (2026-27 or 2026/27) opens it instead of making a second one. Running setup again adds to the year and classes that are there.

**Other spellings.** Students write their names differently ("M.V. Anika", "Anika M V"). MarkDock matches names loosely. When she picks the right student for a script herself, the spelling on that script is saved, so next time it matches by itself.

---

## 4. Making a test

**New test** asks for everything up front, in a window with four steps. The question paper and mark scheme can be skipped when she has marked the scripts herself, though marks are read more accurately with them. **For Claude to mark scripts, both are needed.**

```mermaid
flowchart TD
  A["New test, in the sidebar or on a class page"] --> D["1 Details: class, date, test name,<br/>paper code if she has one. Next"]
  D --> QP{"2 Question paper"}
  QP -->|"Has it"| QA["Drop the PDF or photos in the box,<br/>or Choose files. Thumbnails show.<br/>If the reading texts are in a separate booklet,<br/>add it under Insert. Next"]
  QP -->|"Hasn't"| QS["I don't have it: the step is marked skipped"]
  QA --> MS{"3 Mark scheme"}
  QS --> MS
  MS -->|"Has it"| MA["Drop or choose it. Next"]
  MS -->|"Hasn't"| MSK["I don't have it. Claude can read her marks,<br/>but can't mark scripts itself"]
  MA --> R{"4 Questions and marks"}
  MSK --> R
  R -->|"No papers at all"| NP["A note: the questions are learned from<br/>the first scripts. Grade boundaries. Create test"]
  R -->|"Papers added"| RD["Claude reads them by itself,<br/>about a minute"]
  RD --> REV["A table: each question, its parts,<br/>maximum marks, which are essays.<br/>She fixes anything wrong. A note says so<br/>if a question needs the insert"]
  REV --> GB["Grade boundaries for this test:<br/>from Settings unless she changes them"]
  GB --> CR["Create test"]
  RD -->|"Doesn't want to wait"| LATER["Confirm later: the test is made now,<br/>Claude finishes reading in the background,<br/>the Paper tab shows Confirm until she checks"]
  RD -->|"Claude couldn't read them"| FAIL["Red note: Try again,<br/>or Enter them myself"]
  RD -->|"Claude is paused"| PAUSE["Amber note with the time it carries on.<br/>Confirm later"]
  CR --> SCAN["The test opens on its Scan tab"]
  NP --> SCAN
  LATER --> SCAN
```

Closing the window before Create test throws everything away, papers included.

---

## 5. Scanning scripts

Marked or not, scripts are scanned the same way. MarkDock looks for red ink on each student's script: with her marks on it, Claude reads them; without, Claude marks the script (section 19).

On the test's **Scan** tab. The Canon G4780 feeder holds 35 sheets and scans one side at a time, so a double-sided pile goes through twice. Put in **whole students only**: never split one student's sheets across two piles.

```mermaid
flowchart TD
  A["Test page, Scan tab"] --> F{"Scanner line:<br/>checked every 3 seconds"}
  F -->|"No paper in the feeder"| E["Red: No paper in the feeder.<br/>Scan fronts is greyed out"] --> F
  F -->|"Printer doesn't answer"| UR["Red: Can't reach the scanner.<br/>Printer on, same Wi-Fi, or fix it in Settings"]
  F -->|"Scanner busy with another test"| BUSY["Amber note: finish that pile first"]
  F -->|"Paper in the feeder"| S1["Step 1: scripts face up, top edge first.<br/>Scan fronts"]
  S1 --> P1["Scanning, with a page count. Stop if it jams"]
  P1 --> Q{"Writing on the back of the sheets?"}
  Q -->|"Yes"| FL["Step 2 lights up with an animation<br/>of how to turn the pile round"]
  FL --> S2["Put the pile back as shown, Scan backs"]
  Q -->|"No"| ONE["Only one side has writing"]
  S2 --> B3
  ONE --> B3["Step 3: MarkDock files them.<br/>A new pile appears under Batches"]
  B3 --> NEXT["She can scan the next pile straight away.<br/>Piles are read one after another"]
  B3 --> DONE["When done: a note, e.g. 12 students filed, 2 to check"]
```

**Under Batches**, each pile opens to one row per student: the name (or "Unknown student" and what was written), how many pages, small page pictures, and on the right the total, or an amber reason such as "Marked by Claude" that opens Check. Blank backs are skipped. Pages in the wrong order or upside down are fine: MarkDock sorts them by the printed page numbers and turns them round.

The scanning keeps going while she looks at other tests or pages. The sidebar status line says what is happening, e.g. "Reading 3 of 12 · Grade 10 A".

---

## 6. Importing a scanned PDF instead

For scripts scanned elsewhere (a phone scanner app, the school copier).

```mermaid
flowchart TD
  A["Scan tab"] --> B["Import a scanned PDF"]
  B --> C["Pick one or more PDFs or photos"]
  C --> D["Turning the PDF into pages"]
  D --> E["A new pile under Batches,<br/>then exactly as a scanned pile"]
```

A PDF counts as one pass, already in page order. If the whole pile went in back to front, MarkDock notices (each student's name page would come last) and turns the order round.

---

## 7. What happens to a pile, behind the scenes

```mermaid
flowchart TD
  R["Raw pages"] --> K["Kept in the library first,<br/>so nothing needs rescanning"]
  K --> BL["On the laptop: find blank pages<br/>and pages with red ink"]
  BL --> CF["Claude looks at small copies, 40 at a time:<br/>which page starts a student, the name,<br/>the printed page number, upside down?<br/>Status: Sorting pages"]
  CF --> ROT["Turn upside-down pages round"]
  ROT --> ORD["Put pages in order: fronts and backs<br/>interleaved, or a reversed pile turned round"]
  ORD --> SPL["Split into students at each first page"]
  SPL --> KEEP["Every student's pages and PDF are saved,<br/>before any reading or marking starts"]
  KEEP --> FIL{"Do the pages clearly belong<br/>to one student?"}
  FIL -->|"No: no name page, page numbers<br/>start again, or a second name"| WH["To check: Whose pages are these?<br/>Not read until she files them"]
  FIL -->|"Yes"| PER["Status: Reading 3 of 12"]
  PER --> MK{"Any red ink?"}
  MK -->|"No"| UNM["Claude marks it: section 19"]
  MK -->|"Yes"| SEND["Send the name page and the marked pages<br/>(at most 14) to Claude, with what it has learned"]
  SEND --> ANS["Claude answers: name, every mark and where<br/>it is on the page, how sure it is,<br/>her written comments, anything odd"]
  ANS --> CHK["MarkDock matches the name to the class list,<br/>adds up parts and questions, compares<br/>with the totals she wrote"]
  CHK --> OK{"Sure, and it adds up?"}
  OK -->|"Yes"| DONE["Done: a row in the marks sheet"]
  OK -->|"No"| TC["To check: amber cells in the marks sheet,<br/>listed on the Check tab"]
  DONE --> PDF["The student's PDF is saved under their name"]
  TC --> PDF
```

If MarkDock is closed before a pile is finished, no page is lost: the scripts Claude hadn't got to are listed on the Check tab with **Carry on**.

Only the marked pages go to Claude (or, when Claude marks, the pages with handwriting), which keeps her Claude usage low. Everything else stays on the laptop.

---

## 8. When something goes wrong

```mermaid
flowchart TD
  X["A Claude job can't finish"] --> W{"Why?"}
  W -->|"Usage limit reached"| LIM["Amber bar: Claude has paused.<br/>It carries on by itself at 4:30 PM.<br/>Nothing is lost. Windows notification too"]
  LIM --> AUTO["Waits, then carries on where it stopped.<br/>Try now retries early"]
  W -->|"Signed out of Claude"| AU["Amber bar: Signed out of Claude.<br/>Sign in and Resume"]
  AU --> SIGN["Sign in, sign in in the window that opens,<br/>then Resume"] --> CONT["Carries on where it stopped"]
  W -->|"One student's script failed"| ONE["That student: Couldn't read, in red.<br/>The rest of the pile carries on"]
  ONE --> RA["Check tab: Read again"]
  W -->|"The whole pile stopped"| ALL["The pile says what went wrong.<br/>The scanned pages are kept"]
  ALL --> TA["Fix the cause, Try again.<br/>No rescanning, no duplicate students"]
```

---

## 9. Checking what MarkDock was unsure about

**Click a problem to see where it is.** The page beside it changes to the right one, moves to the spot and draws an amber box round it. If a problem is about more than one place, each has its own link under it (*Q1, page 3*). Clicking into a mark's box does the same. When Claude gave only the page and not the exact spot, just the page opens. In the Marks tab, click a mark in the sheet, or in the student's panel, to see where it is written.

She only looks at what MarkDock flags. **Needs checking** in the sidebar counts them across all tests; each test's **Check** tab has its own.

```mermaid
flowchart TD
  A["Needs checking in the sidebar, then Check,<br/>or a test's Check tab"] --> P["Left: the scripts to check, oldest first.<br/>Middle: the pages, with a box round the mark in question.<br/>Right: what to fix"]
  P --> WHY{"What does it say?"}
  WHY -->|"Name not found in the class list"| N["Pick the student: the best match is marked.<br/>The spelling is remembered. Not on the list?<br/>Add a new student, with the name filled in from the script"]
  WHY -->|"Q3 doesn't add up"| S["Fix the misread part or the written total<br/>right there"]
  WHY -->|"A mark is hard to read"| U["Read it on the page, type the number"]
  WHY -->|"Not marked yet"| UM["Mark it: Claude marks it. If a paper is missing,<br/>Open Paper to add it. Or Type the marks,<br/>or Remove from this test"]
  WHY -->|"Marked by Claude"| BC["Look through the marks and corrections:<br/>see section 19"]
  WHY -->|"Claude couldn't read this script"| ER["Read again"]
  WHY -->|"Claude's note"| O["Read the note, check the pages"]
  WHY -->|"Whose pages are these?"| WP["See section 10"]
  N --> FIN
  S --> FIN
  U --> FIN
  UM --> FIN
  BC --> FIN
  O --> FIN
  FIN{"Happy with it?"}
  FIN -->|"Yes"| LR["Looks right: it leaves the list,<br/>the next one shows"]
  FIN -->|"Let Claude try again"| RA["Read again: sends the pages again,<br/>with anything learned since"]
  FIN -->|"See the whole class"| MS["Open in Marks"]
```

---

## 10. Whose pages are these?

When a group of pages has no name page, its page numbers start again part-way, or a second name appears, MarkDock doesn't guess. It doesn't read the pages and asks her on the Check tab.

```mermaid
flowchart TD
  A["Check tab: Whose pages are these?<br/>All the pages in a row"] --> Q{"How many students?"}
  Q -->|"One student"| ONE["Pick the student"]
  Q -->|"Two students"| TWO["Click the page where the second student starts,<br/>then pick both students"]
  ONE --> F["File these pages"]
  TWO --> F
  F --> R["Claude reads each student's pages.<br/>The rows appear in the marks sheet"]
```

---

## 11. The marks sheet

The test's **Marks** tab. It fills in live while a pile is being read.

```mermaid
flowchart TD
  A["Test page, Marks tab"] --> G["One row per student. For each question:<br/>its parts and the question mark.<br/>Then Total, %, Grade, Rank.<br/>Class average along the bottom"]
  G --> RM["Show remarks adds her comments<br/>for each question and overall"]
  G --> CL["Click a name or a mark"] --> DR["A panel opens: the page with the mark boxed,<br/>every mark and remark, Read again, Open PDF,<br/>change the student, delete the script"]
  G --> ED["Double-click a mark, press Enter,<br/>or just type a number"] --> SAVE["The mark turns white: typed by her.<br/>Total, %, grade and rank update at once"]
  SAVE --> LEARN["If it corrected Claude,<br/>MarkDock remembers the correction"]
  G --> COL["Grey: from Claude. White: typed by her.<br/>Amber: unsure. Grey bars: still being read"]
```

**Cells without a mark** say why. *Not chosen*: the student answered other questions instead (answer one of 2 to 5). *Not answered*: the student answered too few. *No mark*: answered, but no mark was found. A dash under a part means no separate mark was read for it. The Excel file says the same.

**Question mark:** the total she wrote for the question if there is one, otherwise the sum of its parts. **Paper total:** the sum of the question marks. If she wrote a total on the script and it differs, the script goes to Check.

---

## 12. The Paper tab

```mermaid
flowchart TD
  A["Test page, Paper tab"] --> P["Papers: the question paper, mark scheme and insert.<br/>Open, Replace, or Add"]
  A --> Q["Questions and marks: the table of questions,<br/>parts and maximum marks"]
  Q --> CF{"Read by Claude but not confirmed?"}
  CF -->|"Yes"| CO["Amber Confirm tag on the tab.<br/>Check the table, then Confirm"]
  Q --> ED["Edit: change, add or remove questions.<br/>Parts are typed like 1a: 2, 1b: 3. Save or Cancel"]
  Q --> RE["Read again from the paper"]
  A --> GB["Grade boundaries for this test.<br/>Use the defaults from Settings puts them back"]
```

Without a question paper, the questions are learned from the scripts: each script Claude reads adds any new questions and parts it finds.

---

## 13. Exporting to Excel

```mermaid
flowchart LR
  A["Test page"] --> B["Export to Excel"] --> C["Choose where to save.<br/>Default: Documents, Class - Test.xlsx"] --> D["A note with Open:<br/>the same sheet with formulas,<br/>grades and class statistics"]
```

The marks sheet in MarkDock stays the main copy. Exporting again makes a fresh file.

---

## 14. The scripts as PDFs

Every student's script is also saved as a PDF she can open, print or send, in a folder she can browse herself:

```
MarkDock Library\Scripts\2026-27\Grade 10 A\November mock\Anika Ravi.pdf
```

Renaming a student, a class or a test renames the files and folders too. Unmatched scripts are called "Unknown student (a1b2).pdf" until she picks the student. **Open PDF** in the marks sheet panel opens one.

Scripts Claude marked have a second PDF, the corrected copy, in a **Corrected** folder beside them. The plain scan is never written on:

```
MarkDock Library\Scripts\2026-27\Grade 10 A\November mock\Corrected\Anika Ravi.pdf
```

---

## 15. Backup and moving to a new laptop

```mermaid
flowchart TD
  A["Any change: scan, edit, new test"] --> B["A minute later MarkDock copies new and changed<br/>files to the backup folder, MarkDock Backup,<br/>in Google Drive or OneDrive"]
  S["Settings, Back up now"] --> B
  B --> C["Drive or OneDrive syncs it to the cloud"]
  C --> NEW["New laptop: install MarkDock and Claude Code,<br/>let Drive or OneDrive sync, then in Settings<br/>change the Library folder to MarkDock Backup<br/>(or copy it to Documents first)"]
```

Everything lives in one folder (the library folder), so copying that folder is a complete backup.

---

## 16. Settings

```mermaid
flowchart TD
  A["Settings"] --> C["Claude: status, Check again, Sign in.<br/>Model for reading: Default, Sonnet or Opus.<br/>Model for marking: Opus (finds the most mistakes)<br/>or Sonnet (about half the usage)"]
  A --> L["Library and backup: change the folders,<br/>Back up now, when it last backed up"]
  A --> S["Scanner: printer address, Find printer,<br/>whether the printer answers"]
  A --> G["Default grade boundaries for new tests"]
  A --> W["What MarkDock has learned:<br/>the corrections it remembers, and notes she adds"]
  A --> U["Updates: is there a newer version?<br/>Download, then Install and restart"]
```

**Updates.** Opening Settings checks MarkDock's GitHub page for a newer version. If there is one, it lists what changed. **Download** fetches the installer and makes sure it is exactly the file on GitHub. **Install and restart** closes MarkDock, installs it and opens the new version; the library and settings stay as they are. The button waits while pages are being scanned or read.

Changing the library folder asks first: the old library stays where it is, and MarkDock opens (or starts) the one in the new folder.

---

## 17. How MarkDock learns her marking

```mermaid
flowchart LR
  A["She corrects a mark Claude misread,<br/>e.g. Claude read 7, she typed 1"] --> B["Saved as a correction"]
  N["She adds a note in Settings,<br/>e.g. I write R and W marks on essays"] --> B
  B --> C["The most common corrections and her notes<br/>go with every script Claude reads next"]
  C --> D["Fewer amber marks over time"]
```

---

## 18. Quick troubleshooting

| What she sees | Where | What to do |
|---|---|---|
| Claude has paused, carries on at a time | Amber bar | Nothing: it carries on by itself. **Try now** retries early |
| Signed out of Claude | Amber bar | **Sign in**, sign in, then **Resume** |
| Claude Code didn't answer | Setup, Settings | Check the internet, then **Check again**. If that doesn't help, **Sign in** again |
| No paper in the feeder | Scan tab | Push the pile fully into the feeder |
| Can't reach the scanner | Scan tab | Printer on, same Wi-Fi; **Settings, Find printer**. If that finds nothing, type the IPv4 address from the printer's own network settings. Meanwhile, **Import a scanned PDF** works with any scanner |
| A pile says it stopped | Scan tab, Batches | Fix the cause, **Try again** (pages are kept) |
| Whose pages are these? | Check tab | Pick the student, or two students and where the second starts |
| Not marked yet | Check tab | **Mark it**, or add the missing paper on the Paper tab first |
| Claude couldn't mark this script | Check tab | **Mark it** again; the reason is in the note |
| Claude hasn't done this one yet | Check tab | MarkDock was closed too early: **Carry on** |
| The corrected PDF couldn't be updated | A note | It is open in another program: close it there, press **Corrected PDF** |
| Q3 doesn't add up | Check tab | Fix the misread mark or the written total |
| Name not found in the class list | Check tab | Pick the student; the spelling is remembered |
| Claude Code isn't installed, although she has Claude | Setup, Settings | The Claude desktop app isn't enough: Claude Code is a separate program. Press **Install**, wait for the window to finish, then **Check again** |
| Couldn't reach GitHub, or the download stopped | Settings, Updates | Check the internet, then try again. MarkDock keeps working as it is |
| Lots of amber marks | Marks tab | Add the question paper and confirm it; add notes in Settings |

---

## 19. Claude marks the scripts

For scripts she hasn't marked. It starts by itself when a pile is scanned: nothing to press. It needs the question paper and the mark scheme, and marks only from that mark scheme.

```mermaid
flowchart TD
  A["A script with no red ink"] --> P{"Question paper and<br/>mark scheme there?"}
  P -->|"No"| M["To check: Not marked yet.<br/>Open Paper, add what's missing,<br/>then Mark them all"] --> P
  P -->|"Yes"| G["Once per test: Claude writes the mark scheme out<br/>as a marking guide. About a minute.<br/>Status: Reading the mark scheme"]
  G --> K["Each student, about a minute.<br/>Status: Marking 3 of 15"]
  K --> R1["Every line is read. Mistakes, and places<br/>that could be better, get a numbered correction"]
  K --> R2["Every question answered gets its marks,<br/>part by part, each with the reason<br/>from the mark scheme"]
  K --> R3["A remark for each question and one overall,<br/>written to the student"]
  R1 --> S
  R2 --> S["The marks fill in on the Marks tab<br/>with a By Claude tag"]
  R3 --> S
  S --> PDF["The corrected PDF is saved<br/>in the Corrected folder"]
  S --> C["The script waits on Check: Marked by Claude"]
  C --> E["She changes any mark or remark,<br/>removes a correction she disagrees with"]
  E --> L["Looks right: done"]
  E --> U["The totals, the corrected PDF and<br/>the marks sheet follow every change"]
```

**On the Check tab:** the page is in the middle with the corrections numbered on it, red for a mistake and amber for something that could be better. On the right: the total, each mark with its reason, the remarks, and the list of corrections. Click a correction to see it on the page, or a number on the page to see it in the list. The small × removes a correction.

**If MarkDock is closed while Claude is marking,** Claude stops too. The scripts it had finished keep their marks. Next time, the rest wait on Check: press **Carry on**.

**Later:** click the student on the Marks tab, then **See the corrections** or **Corrected PDF**.

**The corrected PDF** has the pages as scanned with the corrections written above the words, the reasons beside the page, the mark where each answer ends, and a last page with every mark, its reason and the remarks. It says "Not checked by the teacher yet" until she presses Looks right.

**Answer one of several questions:** only the one the student chose is marked. The others say *Not chosen*. If a student answers too many, the script says so on Check.

**Without the insert** Claude still marks, but a note says that reading marks are less reliable: it can't see the texts the students used. Add the insert on the Paper tab, then **Mark again**.

**Mark again** (on Check or in the marks sheet panel) replaces Claude's marks, remarks and corrections. Marks she typed stay.

**These are suggestions.** Claude's marks can be well away from hers, and are usually lower. Look at each one before pressing Looks right.

---

## 20. The tutorial

Press **Tutorial** in the sidebar at any time. When the library is still empty, there is an **Open the tutorial** button in the middle of the window too.

It shows the real screens filled with a made-up class. One part of the screen is lit, and a card beside it says what that part is, what to press and what happens next.

- There are six parts. She can start with any of them, or go through them all.
- **Next** or a click on the lit part goes on, **Back** goes back, **All parts** returns to the list, and **Esc** closes it.
- Nothing in it is real: nothing is scanned, saved or sent to Claude, and her own library isn't touched. When it closes, she is back where she was.
