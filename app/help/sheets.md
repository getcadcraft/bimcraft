---
title: Elevations, sections and sheets
summary: Draw section lines on the plan, then open Sheets for a print-ready set made from the model: plans of each level, the four elevations, building sections, schedules and wall framing, with title blocks and scales, as one PDF.
section: tasks
order: 26
keywords: general notes, note sets, sheet notes, symbol legend, legend, keynote legend, wrap, sheets, drawing set, construction documents, print, plot, pdf, elevation, elevations, north elevation, section, building section, section line, cut, hidden lines, title block, sheet number, scale, 1/4" = 1'-0", 1:50, 1:100, engineer scale, ANSI, discipline order, paper, 11x17, 24x36, A3, A1, permit set, overlapping views, 3D view, saved view, line drawing, draw as lines, perspective, view off the sheet, text does not fit, check the drawings, drawing check, untagged doors, missing tags, leftover tags, logo, company logo, revision rows, revision block
---

## What you'll do

Make a drawing set from the model: the plan of each level, the north, east, south and west elevations, a building section for every section line, the door, window, room and lumber schedules, and an elevation of each framed wall. The set is drawn again from the model each time you open it, so it always matches what you built.

## Draw a section line

1. On a level, open {{ui:Build}} and choose {{ui:Section line}}.
2. Click where the line starts and where it ends. The short line at its middle shows the side the section looks toward: the left of the line, going from the first click to the second.
3. The line shows on the plan with its heads and its letter (A, then B, and so on). Once its view is on a sheet of your own, the heads (and elevation markers) also say where: [view number / sheet number](topic:views-and-sheets).

Pick the line to change it in **Properties**: its letter, **Flip the view** to look the other way, and **Look as far as** to stop the view a set distance behind the cut (0 shows everything behind it). Press {{key:Delete}} to remove it.

### Jogs: one section that steps sideways

A section line can have jogs, so one section passes through what you want to show (a stair, then a shaft off to one side).

- **Drawing:** click the start, then hold {{key:Shift}} and click the end of the first stretch. Keep clicking: the next click makes a step (square to the first stretch), the one after a new stretch (parallel to it). Press {{key:Enter}} to end the line.
- **On a line you have:** right-click it and choose {{ui:Add a jog}}, or pick it and use {{ui:Add a jog}} in **Properties** (the jog goes in the middle of the longest stretch; **Jog** is its size). Each jog's place along the line is a field in **Properties**. On the plan you can also slide a jog with the pointer: pick the line with {{ui:Select}} and drag the round grip on the step (press {{key:Esc}} to cancel; one drag is one undo step). {{ui:Remove jogs}} makes the line straight again.
- **The view:** each stretch cuts its own slab of the model, and the stretches are drawn side by side in true length, with a thin line where the cut steps. Grid lines and pictures show with the stretch they belong to. Linked models are not shown in a jogged view. Sheets and print show the same drawing.
- Dimensions and tags you placed in the view stay where they were when a jog moves. An older build reads a jogged line as the straight line from its first to its last point.

## Sheet for the selection

One command makes a sheet of the elements you pick, and of nothing else. (In the lab.)

1. Pick the elements in the plan or the 3D view, for example a stair and its railing.
2. Right-click and choose {{ui:Sheet for the selection}}, or type `SHEETSEL`.
3. Choose the {{ui:Sheet title}} (it starts from what you picked), {{ui:Paper}}, {{ui:Title block}} and {{ui:Scale}} (or {{ui:Largest that fits}}), and which of the six parts to include: {{ui:Plan}}, {{ui:Front elevation}}, {{ui:Side elevation}}, {{ui:Section}}, {{ui:Angled view}} and {{ui:Parts list}}.
4. Click {{ui:Make the sheet}}. The sheet opens. One {{ui:Undo}} takes away the sheet and everything it made.

What is on it:

- **Only what you picked.** Other elements are left out before the lines are worked out, so nothing hides or blanks them. What is on an element comes with it: a wall brings its doors and windows, and a stair made of parts brings its parts. A railing is its own element: pick it too.
- **The views** line up with the longest wall you picked, or with the long side of the selection. The plan is turned so that side lies level. The section cuts across the middle of it. The views are drawn from the model each time, so a moved element is drawn where it now stands. The section stays where it was made.
- **Sizes.** The plan, both elevations and the section show the overall sizes of what you picked, worked out each time. A plan of walls also shows their own wall and door and window dimension chains.
- **The angled view** is a line drawing seen from above, 30 degrees down and 45 degrees round. Click it on the sheet to type other angles.
- **The parts list** gives mark, category, type, size and count, with equal elements on one row and a total.
- The elevation and section lines made for the sheet draw no mark in your plans. They are listed with the other elevations and sections.
- **Limits.** The plan is of one level, the one that holds most of what you picked. Elements you add to the model later do not join the sheet: pick them and make a new one. The views made for a selection are on their own sheet only; the set made from the model, its DWG or DXF drawing and {{ui:Make the missing sheets}} leave them out.
- The sheet is numbered **A-701** and on. It is a sheet you arranged, so you can move and rescale its views.

An older version of BimCraft opens the file, keeps the sheet and its angled view and parts list, and says those two are missing; it draws the views of this sheet with the whole building, and shows the marks of its lines in the plan.

## Open the sheets

1. Click {{ui:Sheets}} in the model bar (beside {{ui:Print}}).
2. The sheets are listed on the left: **A-101** and on for plans, **A-201** for elevations, **A-301** for sections, **A-401** for schedules and **S-101** for wall framing. Click one to see it.
3. Choose the **Paper**: Letter (ANSI A), Tabloid (ANSI B, 11 × 17), Arch D (24 × 36), ANSI C, D or E, A3 or A1. The paper keeps its standard name and its size is written in the {{ui:Units}} you chose, for example *Letter · 8.5 × 11 in* or *A3 · 297 × 420 mm*.
4. Click {{ui:Download the set as PDF}}: one page per sheet. To print the sheets you laid out yourself, switch **Set** to **Sheets you arranged**; their order follows [Order sheets by number or discipline](topic:views-and-sheets), and each prints on its own paper, so **Paper** is grayed out. (The **Set** list is in the lab.)
5. Or click {{ui:DWG or DXF}} for every plan, elevation and section made from the model in one CAD drawing at true size, whichever **Set** is shown: see [Save a plan, elevation or section as DWG or DXF](topic:save-dwg-dxf).

## Put a saved 3D view on a sheet

In the lab. A sheet you arrange can hold a 3D view you saved under {{ui:Views}}, with its camera, [look and time of day](topic:looks-and-moods).

1. In the sheet, find {{ui:3D views}} in the list on the left and click {{ui:Add}} beside the view's name.
2. Drag the box where you want it. Pick it to set its {{ui:Box width}} and {{ui:Box height}}. It has no scale, and the caption says {{ui:No scale}}.
3. {{ui:PDF}} and the print of your sheets carry the picture, at 150 dots per inch (the longest side at most 4096 pixels).
4. For line work in place of the picture, pick the box and set {{ui:Draw as}} to {{ui:Lines}}. {{ui:Picture}} is what a new box shows.

### A line drawing of a 3D view

{{ui:Lines}} draws the same view in the same perspective as line work: outlines and cuts in a heavier line, creases in a lighter one, and nothing that is behind a face. A round column shows as its two side lines. A section plane or box is drawn with its cut outline and a plain fill. Elements of the other phases that the view keeps pale are drawn in a light line and hide nothing, an exploded view is drawn pulled apart, and the design options the view keeps are the ones drawn.

The lines are real lines: they stay sharp at any size in the PDF, and a DWG or DXF file of your own sheet [as laid out](topic:save-dwg-dxf#sheets-as-laid-out) carries them on the sheet line layer. They are worked out again when the view or the model changes, which takes longer for a large model. A model with more than 200,000 faces keeps the picture, and the box says so.

Not part of the line drawing: dashed hidden lines, hatches in cuts, looks and shadows, point clouds and a scale. Glass hides what is behind it.

The model keeps the name of the view and the size of the box, not a picture. The view is drawn again each time the sheet is opened or printed, so a change to the saved view or to the model shows. If you delete or rename the saved view, the box says it is gone.

A view saved while a [section plane or section box](topic:section-plane) was on is drawn cut that way, with the cut faces filled when {{ui:Fill}} is on; one saved without a cut is drawn whole, whatever the 3D view shows now. So one sheet can hold a cutaway and the whole building. If a saved cut cannot be applied to the model, the view is drawn uncut and a line at the top of the sheet names it.

Hidden elements, the selection and the colors are the ones in the 3D view at that moment, not ones saved with the view. A view saved [exploded](topic:exploded-view) is drawn pulled apart, and one saved in place is drawn in place, whatever the 3D view shows now. A saved point cloud box is applied too. The sun uses the date picked under the 3D view. A DWG or DXF file holds no picture of a 3D view; a view set to {{ui:Lines}} is in it as lines.

## Issue markups on a sheet

With an issue chosen in the {{ui:Issues}} tab, the sheet window has a {{ui:Markup}} row. The markups print on a PDF layer named **Markups**. See [Draw markups over an issue's views](topic:issues-bcf#draw-markups-over-an-issues-views).

## Standard notes from a regulation pack

In a sheet, {{ui:Standard notes}} lets you place notes from a regulation pack (by discipline) in the sheet's right-hand column. Each note keeps the pack and clause it came from, and the printed sheet says when that pack is unverified. The notes are a starting point: the person responsible for the drawing decides what they say. They need the Building regulations add-on.

## General notes of your own

In the lab. Write your office's notes once and show them on any sheet of your own (a sheet you arrange under {{ui:Sheets}} in the project browser, see [Views and sheets](topic:views-and-sheets)). They do not go on the sheets of the automatic set. For a worked example with pictures, see [Put your notes and legends on a sheet](topic:sheet-notes-and-legends).

1. In the sheet, click {{ui:General notes}}, then {{ui:Note sets…}} and {{ui:New}}.
2. Give the set a name and type its text. The preview beside it shows one column at sheet size.
3. Close the list and click {{ui:Add to this sheet}}. Choose the set and the number of {{ui:Columns}} (1 to 4). Each column is 70 mm wide unless you type a {{ui:Width}} for the whole block.
4. The block stands in the right-hand column. Drag it on the sheet to put it elsewhere (or focus it and use the arrow keys); {{ui:Back to the notes column}} returns it.

The text is plain, with a little markup:

- `# General` is a heading.
- `1. Check all dimensions on site.` is a numbered note. Notes are numbered again when drawn, from 1 after each heading.
- `- a point` is a bullet.
- A line that starts with a space goes on with the note above. Other lines join into a paragraph, and a blank line ends it.

Fields fill themselves in. `{project.name}` and every other field of [Project information](topic:project-information) by its key (`{project.number}`, `{site.address}`, `{client.name}`, `{approvals.reference}` and fields you add), plus `{date}`, `{sheet.number}` and `{sheet.title}`. The editor lists the ones that have a value. A field with no value is printed as written and the sheet says so.

A set belongs to the model, so every sheet that shows it follows an edit. {{ui:Copy}} makes a second set from one; {{ui:Delete}} also takes it off its sheets, and Undo brings it back. A model keeps up to 20 sets of 8,000 characters. A long set flows into the next column; when it does not fit above the title block, the sheet says how many lines are left over.

## Symbol legend

In the lab. Click {{ui:Symbol legend}} on a sheet. It lists what the views on that sheet draw, each once beside its name: door and window symbols, door, window and item tags (elevations and sections carry them), section, elevation, callout, level and grid marks, the line styles with their widths, and the fills and hatch patterns. The boxes {{ui:Lines}} and {{ui:Hatches}} switch the last two sections off, and {{ui:Columns}} sets how many columns it uses. It follows the views as you add and remove them, drags like the notes, and goes into the PDF, SVG, DXF and DWG of the sheet. A worked example: [Put your notes and legends on a sheet](topic:sheet-notes-and-legends).

**In the drawing set.** The set made from the model begins with a legend sheet, numbered in the A-600 series, that lists the symbols, lines and hatches of all its sheets. Clear {{ui:Legend sheet}} at the top of the window to leave it out.

**On sheets made by stage.** With {{ui:Legend on each sheet}} ticked, {{ui:Make the missing sheets}} puts a legend down the right side of each sheet that has views, and places the views clear of it. Sheets of notes alone have none.

## Revision table, key plan, scale bar and north arrow

In the lab. On a sheet, {{ui:Revision table}} lists the revisions of that sheet from the recorded issues: letter, date and what changed (the notes of the clouds of that revision). Choose newest at the top or the bottom and the most rows; older rows are dropped. {{ui:Key plan}} draws the outline of the building with the part the chosen view shows hatched. {{ui:Scale bar}} draws a bar for the scale of the chosen view in the project's units (metres or feet), and it changes when the view's scale changes. {{ui:North arrow}} draws the north arrow of the chosen view; the project needs a true north, and a view that carries the mark does not also draw its own automatic arrow. Drag a mark to move it; {{ui:Back to its place}} puts it back. The marks and the [revision clouds](topic:issues-and-revisions) print and go into the PDF. They are not in a DXF or DWG of the sheet, because a sheet is not saved in those formats yet.

## Keynote legend that wraps

In the lab. {{ui:Keynotes}} lists the keynotes marked in the views placed on the sheet, each under its own code with the words from your keynote file (see [Keynotes](topic:tags-and-schedules)); a sheet with no keynote marks gets the legend as before, which numbers the model's [classification codes](topic:classification) and layers, so a model with neither has nothing to number. The legend wraps long entries inside its column. Under the sheet, type a {{ui:Max height}} to have it go on in another column once it is that tall. {{ui:Wrap long texts}} switches the wrap off; a legend saved before this stays on one line each until you tick it.

## Sheet sets and Publish

In the lab. In the Sheets window, {{ui:Sets and publish}} opens a page for naming a group of sheets and writing it out in one step. Pick {{ui:All sheets}} (every sheet in the list, in its order) or make a set: type a name and click {{ui:New set}}, tick the sheets that belong to it, and put them in the order you want with the arrows or by dragging a row. A set can be renamed, duplicated and deleted. Sets are kept in the project file; a sheet you delete from the project drops out of its sets, and a file made before sets existed opens with none.

Choose what to write:

- **One PDF** with every sheet of the set in its order and a bookmark for each sheet, named by its number and title.
- **A PDF per sheet**, in a zip.
- **CAD files, one per sheet**, in a zip, as DWG or DXF (pick the version). A CAD file holds the plans, elevations and sections shown on its sheet, at true size, as the drawing set's CAD file does. The frame, title block, schedules, notes and revision marks are not in it, and a sheet with none of those views gets no file.

Files in a zip are named from a pattern with the fields {number}, {title}, {revision}, {set} and {date}; the default is number, title and revision. Marks a file system does not allow become a dash, and two files with the same name get (2), (3).

The page shows every page of the set side by side before anything is written, and lists what is not ready: a sheet with nothing placed on it, a placed view that is no longer in the model, a sheet with no revision when the project has issued sheets. The list is advice; Publish stays possible. It also says when two views on one sheet overlap (more than 1 mm in both directions), when a view reaches outside the drawing area of its sheet (more than 1 mm), and when words in the title block were too long for their cell and were cut. A view's own title sits under its frame and is left out of the overlap check, so titles may touch. This is advice only: you can still publish.

After a publish a **receipt** is kept in the project, newest first and at most 200: the set, the time with its time zone, who published (the name in the document information, when there is one), the kind of output and, for each file, its name, page count, size in bytes and a short fingerprint of its bytes. Receipts are listed under {{ui:Receipts}} on the same page and each can be removed. The files themselves are not kept. When an issue covers the same sheets, the issue lists the receipts in [Issues and revisions](topic:issues-and-revisions). Sets of more than 100 sheets are not tested, and only the first 100 pages are previewed.

**A set by stage and discipline.** In the lab. Under {{ui:Sheets in the set}} choose {{ui:By stage and discipline}}, type a stage (or take one your sheets already have) and tick the disciplines; with none ticked, any discipline counts. The set then holds every one of your sheets with that stage and discipline, in the project's order, and you cannot tick or reorder by hand. Give a sheet its stage and discipline from its menu in the Project browser; only your own sheets carry them, not the ones the drawing set makes. A sheet tagged later is in the set the next time you open the page, and a receipt lists the sheets that were written that time. Switching back to {{ui:By hand}} keeps the sheets the set holds at that moment.

**Sheets this stage should have.** In the lab. A set by stage and discipline also shows a list for its stage. Concept, Permit and Construction start from a short ready list; any other stage starts empty. It is a start, not a rule of your authority: an authority's own list belongs with the [permit package](topic:permit-package). Edit the lines, add and remove them. A line reads {{ui:There}} when a sheet of this stage and the line's discipline has the line's words in its title, or when you pick the sheet from the line's menu; otherwise it reads {{ui:Missing}}. {{ui:Make the missing sheets}} adds them as your own sheets, numbered after the ones you have and tagged, in one undo step. Each line has a kind, and {{ui:Make the missing sheets}} draws it from the model (see below). A line of a kind the app does not draw, and any drawn kind the model has nothing for is added as an empty sheet with its title and tags; the page names them and says why. The lists are kept in the project file.

**What each kind draws.** In the lab. For a worked example with pictures, see [A permit and construction set drawn from your model](topic:permit-set-from-the-model).

- **Floor plans**, one per level; **ceiling plans**, one per level that has a ceiling (levels without one are named); **elevations** and **sections**, two to a sheet; **schedules**.
- **Site plan**: the plot outline with its side lengths, the outer face of the walls with the roof's eaves dashed, building lines, setback distances, servitudes with their names, a north arrow from the project's true north and a scale bar, at 1:100, 1:200, 1:500 or 1:1000 (1" = 10', 20', 40' or 100'). It needs a plot outline.
- **Roof plan**: each roof plane with an arrow pointing down the slope and the slope written beside it, ridges, hips and valleys, the walls below dashed, and the outlines of dormers and roof windows. Flat roofs are drawn without falls. A chimney shows only when the model holds one made by another program.
- **Enlarged rooms**: kitchens, bathrooms, toilets, showers and stair rooms, found by the room's use or name; tick or untick any room under the line. Each gets a callout of its floor plan (one it already has is used again), at 1:20 or 1:25 (1/2" = 1'-0"), several to a sheet. A room too large for the paper at those scales is drawn smaller: choose a larger paper first.
- **Details**: one drawn build-up for every wall, floor, roof and ceiling type the model uses, with each layer's name and thickness, at 1:5 or 1:10, then your drafting views. They follow the types when you change them.
- **Notes**: every note set of the project, in columns that fill the sheet and go on to a next one. With no note set, an empty one called General notes is made and placed for you to write. Notes from a regulation pack are added to the made sheet with its {{ui:Standard notes}} button.
- **Building data**: project facts, levels and building height, gross and room area by level, rooms by use, and the built share of the plot. Only what the model holds is printed.
- **Build-up tables**: the layers of walls, floors, roofs and ceilings.

The sheet editor also lists the site plan, roof plan and build-up details, so you can place them on any sheet. A list saved before these kinds existed keeps making empty sheets until you press {{ui:Use the drawn kinds}}, which changes its site, roof, ceiling, rooms, details and notes lines.

## Check the drawings against the model

In the lab. {{ui:Check the drawings against the model}} compares what your own sheets show with the model.

1. Open {{ui:Sheets}} and choose {{ui:Sets and publish}}.
2. Under the list of what is not ready, press {{ui:Check the drawings against the model}}.
3. Read the findings sheet by sheet. Press {{ui:Go to}} to see a place, or the fix button on its line.
4. Run the check again after any other change to the model.

It runs only when you press it, one sheet at a time, with a progress card; {{ui:Stop}} or {{key:Esc}} ends it and keeps what was found, under a line that says how many sheets were checked. The findings are listed by sheet and go to the Problems window too. {{ui:Go to}} opens the view (or the sheet) and selects what the line is about. A fix is one undo step, and undoing it brings the line back. After any other change to the model the list says so, and you run the check again.

- **A view marked but on no sheet.** A section line, elevation marker or callout shown in a placed view, whose own view is on no sheet. A line you have hidden draws no mark and is not listed. {{ui:Place the view on a sheet}} opens the sheet so you can add the view; nothing is placed for you.
- **A door or window with no tag.** In a placed plan, section or elevation, within its level and crop (a callout takes its parent's view and crops it) and not hidden there. The four outside elevations tag the doors and windows with a mark that face them by themselves, and those count as tagged. {{ui:Tag it}} adds the tag; with two or more in one view, {{ui:Tag all in this view}} adds them in one step.
- **A leftover.** A tag or wall dimension whose element is gone. {{ui:Delete the leftover}} removes it.
- **A room with no name or number.** A name the program gave ("Room 3") counts as no name. {{ui:Go to}} takes you to the room.
- **Elements hidden one by one** in a placed view: a note, since hiding can be on purpose. {{ui:Show them}} shows them all again in that view. It is offered for a level's own plan or ceiling plan, not for a duplicated view with its own hidden list.
- **A placed scale that differs** from the scale set for the view. {{ui:Use the view's scale}} sets the placed one to it; the list above may then say that views overlap.

**Limits.** The check reads the model, not the drawn picture. It does not judge view range, phases, design options, view filters or linked models. A plan dimension that lost the thing it measured keeps a free point and cannot be found. Level marks, schedules and scale labels are made from the model and are not checked. Only your own sheets are checked, not the ones the drawing set makes. Very large sets have not been timed.

An assistant can run the same check ({{ui:Check the drawings}}) and apply a fix.

## What is on the sheets

- **Plans** show walls, doors, windows, rooms with their areas, dimensions and section lines, at the largest standard scale that fits: 1/4" = 1'-0" or smaller (1:50 or smaller in millimeters).
- **Elevations** are drawn from the 3D model with hidden lines removed, two to a sheet, all at the same scale, with a ground line under them. The roof, the foundations and the ground show as they are modeled.
- **Sections** fill what the cut passes through (walls, floors, the roof) and draw what is seen beyond it.
- **Elevations and sections carry their notes:** a mark for each level with its name and height on the right, the height between levels on the left, and on an elevation the building's width under it and a tag (D1, W1) on each door and window in a wall facing you. For a room's own walls see [Interior elevations](topic:interior-elevations).
- **Schedules** are the same tables as {{ui:Schedules}} in the model bar.
- **Framing** shows each framed wall's studs, plates, headers and sills as seen from its outside, so a crew can lay it out. See [Framing walls, floors and roofs](topic:framing).
- **Every level with something on it has its plan**, also in a model opened from another program (not only the levels with walls you drew).
- **Framing plans:** each level with beams, members or columns gets a framing plan (**S-1xx**, after the plans): only those elements, seen from above. The DWG or DXF export does not carry framing plans yet.

Each sheet has a title block with its number, its title, the file's name and the date.

**Words that do not fit.** In a title block of your own (a strip or a column) a long client name or title is drawn smaller, down to 60 % of its size, and then cut with an ellipsis (…). Words that fit are drawn exactly as before. Sets and publish lists a sheet whose words were cut. A title block you draw as an SVG design keeps its own text sizes and is not fitted.

**A logo.** In {{ui:Formats…}}, choose {{ui:Choose a logo (PNG or JPEG)…}} when you add a title block, or beside one you made, and the logo shows at the head of a column (at most 40 mm high) or at the left end of a strip, with the title to its right. Choose a PNG or JPEG file of up to 146 KB and 4,000 pixels on a side; a bigger file is refused and nothing is scaled for you. {{ui:Remove logo}} takes it off. The logo is part of the title block, so it travels in the library file, prints in the PDF and the previews, and an SVG design does not get one (put the picture in the design). The logo and the revision rows are not drawn in a DWG or DXF file of a sheet yet.

**Revision rows.** For a column, **Revision rows** (0 to 10) lists the sheet's last revisions above the title, newest first, each with its letter, date and note, under a small heading. A sheet with no revisions shows no rows. They read the same list as the placed revision table, which stays as it is. When the column is too full, the rows are cut first and then the logo is made smaller; Sets and publish says the rows were cut. Each change is one step for Undo.

On a sheet of your own, double-click a placed view to open it, and use {{ui:On sheet}} above an open view to come back (help topic: Views and sheets).

:::tip
Sheets come from the model: to change a drawing, change the model and open {{ui:Sheets}} again.
:::

:::tip
A title block you draw can print the project's own fields, such as the client or the permit number, with the same fields in every sheet (help topic: Project information, with fields and groups of your own).
:::
