---
title: Play a construction schedule on the model
summary: Open a task list as a CSV, link each task to elements by a property, and move through the dates to see what is built, in progress and not started yet.
section: tasks
order: 36
keywords: status file, work status, status and cost, cost colors, color by date, late, workstatus, resources, crew, equipment, formwork, histogram, levelling, leveling, shortage, peak, 4d, schedule, construction sequence, timeline, phasing, programme, gantt, tasks, dates, simulation, progress, built, csv, stage, phase, work package, wbs, group, program
---

## What you'll do

Watch the building go up: each task in your schedule linked to the elements it builds, shown day by day.

## Steps

1. Open an IFC model and open {{ui:4D schedule}} in the left panel (on the Model tab in the PRO-cad1 layout).
2. Click {{ui:Download a template}} for a task list with a week per storey, and change it in a spreadsheet. Or write your own.
3. Click {{ui:Open a task list…}} and choose the CSV.
4. Drag the date slider, or click {{ui:Play}}.

## The task list

A CSV with a header row and the columns **Task**, **Start**, **Finish**, **Field** and **Value**. Commas or semicolons both work.

| Task | Start | Finish | Field | Value |
|---|---|---|---|---|
| Level 1 | 2026-11-02 | 2026-11-13 | Storey | Level 1 |
| Roof | 2026-11-16 | 2026-11-20 | Class | IfcRoof |
| Roof | 2026-11-16 | 2026-11-20 | Pset_WallCommon.IsExternal | Yes |

- Write dates as YYYY-MM-DD.
- A row links the task to every element whose **Field** has exactly that **Value**. The field is a property such as Storey, Class, Name, Type, Material, Tag or GlobalId, or any property written as its set and name: `Pset_WallCommon.FireRating`.
- Repeat a task on more rows, with the same dates, to link more elements to it.

## Save it as a video

Set the view first, then show the schedule at a meeting.

1. Click {{ui:Save video…}} beside {{ui:Play}}.
2. Choose the size (the view's own, 1280 × 720 or 1920 × 1080), the length (5 to 120 seconds) and whether the date and the tasks of that day are written in the corner. {{ui:Turn the model}} can add a quarter or a full turn round the middle of the model.
3. Click {{ui:Start}}. The dialog counts the frames. {{ui:Stop and keep}} saves what is made so far.

The schedule is stepped picture by picture from its first date to its last, so a slow model makes the video take longer to make, not shorter. If a stage or work package is chosen, the video covers its dates. The file is named with the model and the dates, and is WebM (MP4 where the browser records only that). When it ends, or is stopped, the view, the hidden elements and the date are as they were. While it records, the dialog is the only thing to click. If the browser cannot record, the button is off and its title says why.

### With no schedule

With no schedule open, the same button reads {{ui:Build-up video…}}: elements appear level by level from the lowest, and inside a level in this order: foundations and structure, walls, floors and roofs, doors and windows, stairs, services, the rest. Each group gets an equal share of the time; a group with nothing in it is skipped.

Without a window (in the lab), the command line makes a build-up film from the schedule inside an IFC file: `cadcraft bim house.ifc --movie build.avi --build-up schedule --view iso`. It writes a GIF, an animated PNG or a Motion JPEG AVI, or single frames with `--frames`; see [Scripts and the command line](topic:assistants).

## Stages and work packages

Add a **Stage** column, a **Package** column, or both, to gather tasks into stages and work packages. Phase and WBS work as column names too.

| Task | Start | Finish | Field | Value | Stage | Package |
|---|---|---|---|---|---|---|
| Level 1 slab | 2026-11-02 | 2026-11-04 | Class | IfcSlab | Structure | Frame |
| Level 1 walls | 2026-11-05 | 2026-11-13 | Storey | Level 1 | Structure | Frame |
| Doors | 2026-11-30 | 2026-12-04 | Class | IfcDoor | Fit-out | Joinery |

- A task belongs to one stage and one package. If a later row of the same task names another, that row is listed with its line number and left out.
- The same package name in two stages is two packages.

When the list has groups, a {{ui:Show}} list appears above the date. Choose a stage or a package and it plays as one:

- the slider and {{ui:Play}} run from the group's first start to its last finish,
- only the group's tasks are listed and painted, and everything outside the group is see-through,
- the line under the list says how many of its tasks are done, under way and to come on that date,
- {{ui:Select its elements}} selects every element of the group, for {{ui:Show}}, {{ui:Section}} or a schedule.

Choose **Every task** to see the whole schedule again.

## What you should see

- **Built**: elements whose tasks are all finished, in their own colors.
- **In progress**: elements with a task under way that day, in ochre. A task is under way from its start date through its finish date.
- **Not started**: see-through.
- Elements in no task stay as they are. The list shows how many elements each task found. Rows that could not be read, or found nothing, are listed with their line numbers.

## Links, the Gantt chart and MS Project

- Open a Microsoft Project XML file (`.xml`) or a CSV that has a `Predecessors` column. Links can be finish to start, start to start, finish to finish or start to finish, each with a lead or lag in days.
- Under the task list, the Gantt chart draws every task as a bar with arrows for the links. Tasks on the critical path are red. A link loop or a predecessor that does not exist is listed in the panel.
- {{ui:Save as MS Project XML}} and {{ui:Save CSV with links}} write the schedule back with its links.

## Crews, equipment and formwork

Say what there is of each, say what each task needs, and the panel shows the demand day by day.

- **The resource list.** Under the Gantt chart, {{ui:Add a resource}} and give each a name, a kind (crew, equipment or formwork), how many there are, and a cost per day. {{ui:Save resources}} writes a CSV with the header `Resource,Kind,Count,Cost per day` (commas or semicolons); {{ui:Open resources…}} reads it back. Names are unique without regard to capital letters; there can be 60.
- **What a task needs.** Each task has a Needs field. Write the name, a colon and how many, with a bar between parts: `Carpenters:2|Crane:1`. A name alone means 1. A part that cannot be read is refused with a sentence, and the field is left as it was. A need that names something not in the list is shown as unknown and left out of the charts.
- **Resources column.** {{ui:Save CSV with links}} adds a `Resources` column when any task has needs, written on the task's first row. A list with no needs is saved exactly as before. A CSV with a `Resources` column opens with the needs in place. Microsoft Project XML does not carry needs: they are saved by the CSV only.
- **The charts.** One chart per resource, on the same day scale as the Gantt chart: a bar for each day, a dashed line at how many there are, bars above the line in red. Under it: the peak, the days over, and the cost (the number needed each day times the cost per day, added up). A task needs its resources every day from its start date through its finish date, at the dates the Gantt chart shows.
- **Shortages.** Neighboring days that are over are listed together with the tasks that cause them. Click one to move the date slider to its first day.
- **Level.** Level proposes moves in plain steps: go through the days in order; on a day that is over, look at the tasks using that resource that still have slack (float), the one with the most first; move the first one that can go, by the fewest days after which it fits under every count it uses and no further than its slack; move everything that must follow it, so every link holds; go on to the next day. It never moves the finish date, never breaks a link and never moves a task on the critical path. The proposal is shown as a table (task, from, to) with the finish date, and what could not be solved is listed under it. {{ui:Apply}} changes the task dates in one step; the Gantt chart, the charts and the model playback follow. {{ui:Undo leveling}} brings the earlier dates back. {{ui:Cancel}} drops the proposal. {{ui:Save CSV with links}} then writes the moved dates.
- **Not built.** Working calendars and days off, splitting a task, leveling that lets the finish slip, and resources in Microsoft Project XML or IFC.

## Next

- [Find elements by class, name or property](topic:find)
- [Color elements by a property](topic:color-by-property)

## Progress recorded on site

The schedule says what should be built by a day. You can also record what is built, and compare the two.

1. Pick elements in the model or the plan. Choose {{ui:Tools}} › {{ui:Site progress…}} (or type `SITEPROGRESS`).
2. Choose {{ui:Not started}}, {{ui:Started}} or {{ui:Done}}, set the date (it starts as today) and press {{ui:Mark the picked}}. The whole pick is one undo step. {{ui:Take the mark off}} sends the elements back to no mark. The marks are kept in the IFC file.
3. In the task list, set {{ui:Show}} to {{ui:As recorded}}: on a day, elements marked {{ui:Done}} on or before it show as built, {{ui:Started}} ones in progress, and the rest see-through. A mark dated after the day does not count yet.
4. Set {{ui:Show}} to {{ui:Difference}}: a task is **behind** when its Finish is over (the day after it, as in the plan) and some of its elements are not marked {{ui:Done}}; it is **ahead** when elements are marked {{ui:Done}} before the plan has them built. Behind is shown red and ahead green, with the days, and the share done by count and by volume (the box round each element). Elements the schedule does not name can be marked too: they count in the share, not in behind or ahead.
5. {{ui:Keep as baseline}} stores today's task dates in the file (one baseline; a second press asks before it replaces the first). When you open a task list with other dates later, each task shows how many days its start and finish moved against the baseline.
6. {{ui:Save progress CSV}} writes the list: task, planned start and finish, baseline start and finish, recorded state, and days behind (negative) or ahead.

While {{ui:Site progress…}} is open, marked elements take a color in the plan and the 3D view: green for {{ui:Done}}, amber for {{ui:Started}}, red for {{ui:Not started}}. A Color by look, or a schedule playing on the model, keeps the 3D view.

The mark is a person's word about the site. It is advisory, **not a basis for payment**, and it is kept apart from the verification mark ([Mark elements as checked](topic:verification)) and from what a scan shows ([Compare the scan with the model](topic:compare-scan-with-model)): a scan never overwrites it.

### On a phone, in a live session

On a narrow screen the panel is a card at the bottom, with the plan above it. Opening the card opens the plan if it was not open.

1. Join the live session on the phone, then press {{ui:Site progress}} in the toolbar, at the end of its {{ui:Review}} group.
2. Tap elements in the plan to add them to the pick; tap one again to drop it. The card counts them.
3. Press {{ui:Not started}}, {{ui:Started}} or {{ui:Done}}. The mark carries today's date and your name in the session, and the others see it. One {{ui:Undo}} takes the whole mark back.
4. {{ui:Clear}} empties the pick. {{ui:Take the mark off}} shows when a picked element already carries a mark.

The others find your name in the element's properties, under `CadCraft_SiteProgress`.

## Status, cost and dates from another system

{{ui:Status and cost}} colors the model by work status, by cost or by dates, with one date slider. The values come from a file that another system (a site app, a cost system, a planning tool) wrote, or from the model itself.

1. Choose {{ui:Tools}} › {{ui:Status and cost…}} (or type `WORKSTATUS`).
2. Click {{ui:From a file…}} and choose a CSV, XLSX or JSON file. A JSON file is a list of objects, or one object keyed by the element's id.
3. Check the columns: the element (GlobalId, or else the Mark, which IFC calls Tag), status, cost, start and finish. They are guessed from the header words. Say what each status word means, how dates with dots or slashes are written (ISO dates like 2026-11-02 are always read), and the decimal mark.
4. Read the report: rows read and matched, rows that match no element, keys met more than once (the last row wins), and numbers or dates that could not be read, by line. Nothing is written until you press {{ui:Bring in}}.

The values are written to a property set on each element, `CadCraft_WorkStatus` (Status, Cost, Start, Finish, Source, ReadOn), in one undo step. They travel in the saved IFC, with the file name and your column choices. {{ui:Site progress…}} marks are never written from a file.

**There is no live connection.** The file is read when you press {{ui:Update from the file}}: it uses the same column choices and writes only what changed, in one undo step. In a browser that cannot keep hold of the file, or after you reopen the page, it asks you to choose the file again. A row that has gone from the file leaves its element's values as they are.

### The colors

- {{ui:Values from}}: {{ui:The file's values}}, or {{ui:The model's own}} (status from Site progress marks, else from the schedule at the slider's date; cost from the price table; dates from the tasks an element is tied to).
- {{ui:Status}}: not started, started or done on the slider's date. With a start and finish, an element is started from its start through its finish date and done the day after. Without dates the file's status word holds on every day.
- {{ui:Cost}}: the cost done by the date in six ranges from low to high, a started element in proportion to its days, everything else grey, with the running total. The ends are automatic or typed. A started element with no start and finish is left out of the total, and the panel says how many.
- {{ui:Dates}}: early to late by finish date. With a schedule open, elements late against the plan (finishing after it, or not done once it is over) take a warning color.

Click a legend row to show only those elements. The open plan takes the same colors. The colors are on screen only; closing the panel gives the view back the colors it had (Color by, view filters, the 4D schedule). If you start another coloring while the panel is open, the panel closes and leaves it.

An assistant can do the same: read a status file with a column choice, and color by status, cost or dates on a day.

## A schedule inside the file

An IFC file that carries a work schedule inside the IFC brings its tasks with it: they are listed here as soon as the file is open, with no CSV. Nothing is painted until you move the date. To write your own schedule into a file, see [Embodied carbon and costs on the schedule](topic:embodied-carbon-and-5d-cost).
