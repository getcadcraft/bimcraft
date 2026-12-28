---
title: Tag elements and schedule by tag
summary: Define your own tags (a name, a type, the values allowed, which classes), tag many elements at once, and make schedules whose columns, filters and groups read the tags. The tags are kept in the IFC.
section: tasks
order: 34
keywords: type values, type formula, clear area, calculation kept with a type, tags, tag, tagging, custom properties, parameters, shared parameters, property set, pset, schedule, filter, group by, finish, fire rating, bulk edit, csv
---

## What you'll do

A tag is a property of your own, such as *Finish* or *Fire rating*. You define it once for the project, set it on many elements at once, and every schedule in BimCraft can read it: the tag schedule here, {{ui:Quantities}}, Find, Color by property and [Documents from the model](topic:documents-from-the-model).

## Steps

1. Open an IFC model, or start a new building.
2. In the left panel, under {{ui:Quantities}}, open {{ui:Tags}}.
3. Click {{ui:Add a tag}}. Give it a name, pick its type, and if you like list the allowed values (with commas) and the classes it is for (`IfcDoor`, `IfcWall` …). Click {{ui:Add the tag}}.
4. Select the elements in the model (Find helps: pick every door at once).
5. Under {{ui:Tag the selection}}, choose or type a value for each tag you want to set, leave the others as they are, and click {{ui:Apply to … selected elements}}.
6. Under {{ui:Tag schedule}}, tick the columns, add filters, pick {{ui:Group by}}, then {{ui:Download CSV}}.

## What you should see

- A step in the change list for each definition saved and each tagging; {{ui:Undo}} takes it back.
- Elements of a class a tag is not for are left out of that tag, and the status line says how many.
- The tag schedule lists one row per element, grouped by the field you picked; click a row's first cell to pick that element.
- {{ui:Quantities}} lists the tags under `CadCraft_Tags`, so you can total areas or counts by a tag there.

## Types

The types are the same list as family parameters: Length (millimeters), Angle (degrees), Number, Whole number, Yes / No, Pen (1–16), Text, Material and Fill. A value that does not fit its type, or is not one of the allowed values, is refused with a message, and nothing changes.

## Good to know

- A tag schedule can show the **Element number** of each element as a column. It is the short number every element carries (see [The Properties panel](topic:properties-panel)).

- The **Envelope** schedule in the Schedules list (once the heating and cooling loads are worked out) lists every wall, roof, floor, window and door that bounds a heated room with its area, facing and U-value: see [Estimate heating and cooling loads](topic:heating-and-cooling-loads).
- The **Room loads** schedule (same place) lists every room with its heating and cooling inputs, which you type or paste, and its heat loss and cooling peak beside them: see [Estimate heating and cooling loads](topic:heating-and-cooling-loads).
- A tag added as a column of a model schedule can be typed or pasted into there, and formula columns can use it: see [Lay out, save and export a schedule](topic:schedule-layouts).
- Everything is plain IFC, so other programs read the values: the definitions are in a property set `CadCraft_TagDefs` on the project, the values in a property set `CadCraft_Tags` on each element (one property per tag). Lengths are written in the file's length unit.
- `IfcWall` in a tag's classes also takes standard-case and elemented walls.
- Renaming a tag renames its values on every element in the same step. Removing a tag removes only its definition: values already set stay on the elements as plain properties. Clear them first (choose {{ui:Clear}}) to take them off.
- Tags and other single-value properties can also be filled in a spreadsheet and brought back (in the lab build, classic style): see [To a spreadsheet and back](topic:properties-panel).
- Tags in the CadCraft drafting app (block attributes) are not built yet.
- A schedule's heading line can carry fields of the project, such as the job number (help topic: Project information, with fields and groups of your own).
- To change many elements without making a schedule first, find them and open them as a table you can type in (help topic: Find elements by class, name or property, Work on what you found as a table).

To give many elements their marks from a pattern, see [Number by rule](topic:number-by-rule).

## A tag line worked out by a formula

The second line of a door or window mark, and one line of a room tag, can be a worked-out value with units, for example `width * height` on a door or `area / 1.5` on a room. It is the formula language of a schedule's formula columns: see [Lay out, save and export a schedule](topic:schedule-layouts), Columns worked out by a formula.

- Doors and windows: in the Project browser, under {{ui:Sheets}}, choose {{ui:Annotation sizes…}} and set {{ui:Second line}} to {{ui:Formula}}. The fields, and the sample under the box, are in [Doors and windows](topic:doors-and-windows), Tag shapes.
- Rooms: choose {{ui:Formula}} for one tag or in the {{ui:Tag Room}} bar, or in the annotation sizes for every room tag at once: see [Room and area tags](topic:room-and-area-tags), Second line: a formula.
- A property of the element can be used by its name, including a tag you defined here (`[CadCraft_Tags.Finish]` when you want to name its set). An element without the property shows no line. A property whose value is not a number cannot be multiplied: the line is left out and the formula is listed once in the Problems panel, not once per element.
- Limits: a formula is at most 500 characters and reads at most 8 property names. It is one line of a tag; a wall's or a piece of equipment's mark has no formula choice. A formula can also be kept with a type and read here by its name: see Values a type works out, below.

## Values a type works out

A door, window or wall type can keep named formulas of its own, such as `clear area = width * height`. Every element of that type works out its own result from its own size, so two doors of different size show two different areas.

- Select one door, window or wall. In Properties, under {{ui:Type values}}, type the name of the value and its formula and choose {{ui:Add or change}}. Click a value in the list to edit it, or × to remove it. One {{ui:Undo}} takes back one change.
- The value belongs to the type, not to the one element you selected: the line under the boxes says how many elements in the model have the type. A door or window of another family, or a wall of another type, does not get it.
- Fields: `width`, `height` and `sill` for doors and windows; `length`, `height` and `thickness` for walls; and the values above this one in the list, written `[clear area]` when the name has a space. A plain number beside a length is read in the unit the project showed when the value was added.
- Refused, with the reason: a formula that cannot be read, a length added to an area, a value that uses itself or a value below it, removing a value that another one uses, and a name that already means something (width, height, type, mark and the like, or a name with a full stop or brackets). A type keeps at most 8 values.
- In a schedule: in the Schedules panel, type the name in the property box and add the column. A formula column can use it, as `[clear area] * 2`. A wall schedule has a row per wall type: it shows the value when the walls of a row share it, and says they vary when they do not.
- In a tag: choose {{ui:Formula}} for the second line of the door or window mark and write `[clear area]`. An element whose type has no such value shows no line.
- While a type has a value of a name, a property of the same name is not read for its elements by that name alone. Write `Set.Property` to read the property.
- The values are kept in the IFC file, in the property set `CadCraft_TypeValues` on the project, and travel in [type packs](topic:type-packs).

## Door and window tags with your own head

The mark of a door or window can be drawn with a head you made yourself instead of a box or a hexagon. Draw it as a family with the category {{ui:Tag head}}, then choose it in {{ui:Your own tag head}} under {{ui:Annotation sizes…}}. See [Draw your own grid heads](topic:draw-your-own-grid-heads#your-own-tag-heads-for-doors-and-windows).

## Marks on the plan, and Tag like this one

A door, window or wall can have a mark drawn on a plan: its Mark (or its type name when it has no mark), in a circle, hexagon, box or as plain text. A wall can instead show its material.

1. Choose {{ui:Annotate}}, then {{ui:Tag door, window or wall}}, and click the element. The mark is drawn clear of the wall, on the side a door does not swing to. Nothing is drawn on a plan until you tag.
2. Select the mark and drag its grip to move it. Its place is kept in the element's own directions (along the wall, away from it), so a door in a turned wall, or one that swings the other way, keeps the tag on the matching side. In Properties you can set the text source, the shape, a leader (a line from the mark to the element) and the two distances.
3. To tag the rest the same way, choose {{ui:Tag like this one}} (or select a mark first, then choose it) and click the mark you set. Tick what to copy: **Place**, **Leader**, **Shape**, **Text source**. Choose which elements: all of this kind in this view, same type only, or the selected ones. Elements that already have a mark are left alone unless **Replace marks already there** is ticked; replaced marks are moved to follow the example.
4. The preview draws dashed marks where the new ones go. A mark with a cross would meet another mark or a wall; **Nudge clear** moves those to the nearest free place, the mirrored side first. {{ui:Tag}} makes all of them in one step, and one Undo removes them all.

### Marks in elevations and sections

In the lab. Open an elevation or a section (see [Edit in elevations and sections](topic:edit-in-elevations)). Its bar has {{ui:Mark}}, {{ui:Tag like this one}} and {{ui:Tag all untagged}}.

1. {{ui:Mark}}: click a door, window, wall, duct, pipe, air terminal, fixture or piece of equipment. Pick the shape, the words and the leader in the row under the bar.
2. With {{ui:Select and move}}, drag a mark to move it, change its shape, words or leader in the row, or press {{key:Delete}}. A mark keeps its place from its element, so it goes where the element goes.
3. {{ui:Tag like this one}}: click the mark you set. The others of its kind in this view are shown dashed (red where one would sit on another; {{ui:Nudge clear}} moves those), then {{ui:Tag}} makes them. Tick what to copy, choose the same type only, or move the marks already there with **Replace**.
4. {{ui:Tag all untagged}}: tick the kinds and press the button. Each element you see in the view that has no mark here gets one, moved apart from the others. One Undo takes them all away.

Only what the view shows is tagged: inside a section's depth and not behind a nearer wall. Floors and roofs do not count as hiding anything. The marks are kept with that view in the file and are drawn on the sheets that show it, in their PDF, and in the drawing set's DXF and DWG. On an elevation a door or window marked this way no longer gets the elevation's own tag. Marks are sized for the view's scale (1:100 when it has none of its own), so on a sheet at a smaller scale than that they can touch. The 3D view has no marks yet.

Stair steps have their own two tools, {{ui:Tag tread}} and {{ui:Number risers}}: see [Stairs and railings](topic:stairs-and-railings).

### Wall material tags

For a wall, **Text from** also offers **Core material** (the core layer of the wall type, such as the framing or the concrete) and **All layers** (every layer from the outside in, for example brick, air gap, framing, gypsum, with the air gap named as such). The words are read from the wall's type and the project's material list each time the plan is drawn, so changing the wall's type, or renaming the material, changes the tag with no extra step. A door or window set to a material source shows its own mark instead. Tag like this one copies the source with the text.

### Marks for services

Ducts, pipes, air terminals, fixtures and equipment pieces take marks the same way. Choose {{ui:Tag door, window or wall}} and click a duct or pipe run (anywhere along its section), an air terminal, a fixture or a piece of equipment.

- A **run** (duct or pipe) is marked at the middle of its longest straight piece in the plan. The mark is turned to read along the run and is placed in the run's own directions, so it keeps its side when the run is moved or turned. A run that only goes up or down (a riser) has no piece in the plan and takes no mark.
- **Text from** offers a short list for each kind. Duct: size and system (for example `600×300 SA`), size only, or system only. Pipe: size, system and, for a drain, its slope (`3" SAN 2%`), size only, or system only. Air terminal: type and flow, type only, flow only, or its Mark. Fixture and equipment: the Mark, or else the type name.
- The words are read from the model each time the plan is drawn, so a resized run or a changed flow changes its mark.
- {{ui:Tag like this one}} works on all of these: pick a mark you set up (place, leader, shape, text) and the other ducts, pipes, terminals, fixtures or pieces of the same kind follow.

### Keynotes

In the lab. A keynote is a short code from your own keynote file, such as `04 21 13.A1`, given to an element and marked on plans, sections and elevations. No keynote text ships with the app: you bring the file.

1. **Load the file.** Pick any wall, door, window or service. In {{ui:Properties}} the **Keynote** line shows {{ui:Load a keynote file…}}. Choose a text or CSV file with one keynote and its words on a line (a comma, a semicolon or a tab between them, `04 21 13.A1, Face brick, running bond`). The status line says how many lines were loaded. The lines are saved in the model, so they are there again when you open it. {{ui:Load another file…}} replaces them: elements whose keynote is not in the new file keep it, and the status line counts them.
2. **Give a keynote.** Pick one or more elements and type in the **Keynote** box, a number or words. The list under the box shows the lines that start with what you typed first, then the lines that hold every word you typed. Press {{key:Enter}} or click a line. With several elements picked one choice sets all of them, and one Undo takes it back. An empty box clears the keynote; a box that shows *varies* means the picked elements differ. A keynote that is not in the file is refused.
3. **Mark it.** Choose {{ui:Tag door, window or wall}} (or {{ui:Mark}} in a section or an elevation) and set **Text from** to **Keynote**. The mark reads the keynote and follows it: change the keynote in Properties and the mark changes without another step. An element with no keynote shows a dash.
4. **Tag all.** In {{ui:Tag all untagged}} choose **Keynote** for the words: only elements that have a keynote get a mark, and the message says how many were left out for having none.
5. **List it on the sheet.** In the sheet editor, {{ui:Keynotes}} lists the keynotes marked in the views placed on that sheet, each under its own code with the words from your file, and nothing else. A sheet with no keynote marks keeps the list of classification codes and layers. The list is made when you press the button: press it again after you tag more elements.

Find and Color by property see the keynote as `CadCraft_Keynote.Key`.

### Tag all untagged in this view

Choose {{ui:Annotate}}, then {{ui:Tag all untagged}}. Tick the kinds to tag: **Doors**, **Windows**, **Walls**, **Ducts**, **Pipes**, **Terminals**, **Fixtures** and **Equipment** (the ticks are remembered). Choose **Scope** (this view, or the selection) and the **Shortest run** (600 mm by default: a duct or pipe whose longest straight piece is shorter is skipped, and the message counts how many). Choose what the walls show (their mark, type name, core material or all layers), the shape and whether to draw leaders. The panel counts how many of each kind would get a mark, and the message after it counts them again, kind by kind. A new mark that would meet another mark or a wall is moved to the nearest free place. {{ui:Tag all untagged}} puts a mark, at the usual place clear of the wall, on every one of those on this level's plan that has none. Elements that already have a mark are left alone, and one Undo takes away all the new ones. To change the marks already there, select one, set it as you want, and use Tag like this one with **Replace marks already there**.

The marks are saved in the file, print in the plan's PDF and are in the DXF (layer A-ANNO-TEXT). A copy of a view keeps its marks. Marks of a plan stay with that plan; sections and elevations have marks of their own (below). Ceiling plans have no stored marks yet. Marks do not name several elements at once. Saved 3D views have marks of their own (below).

### Marks in a saved 3D view

In the lab. A saved 3D view takes marks too. Save one with {{ui:Views}} in the 3D view, or go to one you saved before: a bar appears over the view with its name and {{ui:Mark}}, {{ui:Tag like this one}} and {{ui:Tag all untagged}}. With the plan closed, the same three commands in the Annotate menu work here. In a 3D view that is not saved, they ask you to save it first (or to mark on the plan instead).

- {{ui:Mark}}: click a door, window, wall, duct, pipe, air terminal, fixture or piece of equipment. Its mark stands on the middle of the element and follows it when you turn, move or zoom the view.
- **Drag** a mark to where it reads well. A line runs back to the element. One Undo puts it back.
- **Click** a mark to pick it: {{ui:Properties}} shows its shape, its words and **Draw a leader**; {{key:Delete}} removes it.
- {{ui:Tag like this one}} and {{ui:Tag all untagged}} work as in a section, on the elements the view shows now: hidden or filtered-out elements and those off the screen are not tagged.
- Each saved 3D view has its own marks. Renaming the view keeps them; deleting it removes them. They are kept in the IFC file. A mark is hidden while its element is hidden, filtered out, cut away whole, behind the camera or off the screen.
- A view shows at most 400 marks and says so in the status line when there are more.

Not built: a mark is not hidden when its element is behind a wall or another element, and 3D marks do not print on sheets, pictures, renders or PDF.

To ask the model a one-off question as a table (area per level, doors per wall) and keep it as a report, see [Ask the model a question with Query](topic:query).

To line up several marks, space them evenly or straighten their leaders, see [Line up tags and straighten leaders](topic:room-and-area-tags#line-up-tags-and-straighten-leaders).
