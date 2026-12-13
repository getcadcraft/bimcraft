---
title: Tag elements and schedule by tag
summary: Define your own tags (a name, a type, the values allowed, which classes), tag many elements at once, and make schedules whose columns, filters and groups read the tags. The tags are kept in the IFC.
section: tasks
order: 34
keywords: tags, tag, tagging, custom properties, parameters, shared parameters, property set, pset, schedule, filter, group by, finish, fire rating, bulk edit, csv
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

## Marks on the plan, and Tag like this one

A door, window or wall can have a mark drawn on a plan: its Mark (or its type name when it has no mark), in a circle, hexagon, box or as plain text. A wall can instead show its material.

1. Choose {{ui:Annotate}}, then {{ui:Tag door, window or wall}}, and click the element. The mark is drawn clear of the wall, on the side a door does not swing to. Nothing is drawn on a plan until you tag.
2. Select the mark and drag its grip to move it. Its place is kept in the element's own directions (along the wall, away from it), so a door in a turned wall, or one that swings the other way, keeps the tag on the matching side. In Properties you can set the text source, the shape, a leader (a line from the mark to the element) and the two distances.
3. To tag the rest the same way, choose {{ui:Tag like this one}} (or select a mark first, then choose it) and click the mark you set. Tick what to copy: **Place**, **Leader**, **Shape**, **Text source**. Choose which elements: all of this kind in this view, same type only, or the selected ones. Elements that already have a mark are left alone unless **Replace marks already there** is ticked; replaced marks are moved to follow the example.
4. The preview draws dashed marks where the new ones go. A mark with a cross would meet another mark or a wall; **Nudge clear** moves those to the nearest free place, the mirrored side first. {{ui:Tag}} makes all of them in one step, and one Undo removes them all.

### Wall material tags

For a wall, **Text from** also offers **Core material** (the core layer of the wall type, such as the framing or the concrete) and **All layers** (every layer from the outside in, for example brick, air gap, framing, gypsum, with the air gap named as such). The words are read from the wall's type and the project's material list each time the plan is drawn, so changing the wall's type, or renaming the material, changes the tag with no extra step. A door or window set to a material source shows its own mark instead. Tag like this one copies the source with the text.

### Marks for services

Ducts, pipes, air terminals, fixtures and equipment pieces take marks the same way. Choose {{ui:Tag door, window or wall}} and click a duct or pipe run (anywhere along its section), an air terminal, a fixture or a piece of equipment.

- A **run** (duct or pipe) is marked at the middle of its longest straight piece in the plan. The mark is turned to read along the run and is placed in the run's own directions, so it keeps its side when the run is moved or turned. A run that only goes up or down (a riser) has no piece in the plan and takes no mark.
- **Text from** offers a short list for each kind. Duct: size and system (for example `600×300 SA`), size only, or system only. Pipe: size, system and, for a drain, its slope (`3" SAN 2%`), size only, or system only. Air terminal: type and flow, type only, flow only, or its Mark. Fixture and equipment: the Mark, or else the type name.
- The words are read from the model each time the plan is drawn, so a resized run or a changed flow changes its mark.
- {{ui:Tag like this one}} works on all of these: pick a mark you set up (place, leader, shape, text) and the other ducts, pipes, terminals, fixtures or pieces of the same kind follow.

### Tag all untagged in this view

Choose {{ui:Annotate}}, then {{ui:Tag all untagged}}. Tick the kinds to tag: **Doors**, **Windows**, **Walls**, **Ducts**, **Pipes**, **Terminals**, **Fixtures** and **Equipment** (the ticks are remembered). Choose **Scope** (this view, or the selection) and the **Shortest run** (600 mm by default: a duct or pipe whose longest straight piece is shorter is skipped, and the message counts how many). Choose what the walls show (their mark, type name, core material or all layers), the shape and whether to draw leaders. The panel counts how many of each kind would get a mark, and the message after it counts them again, kind by kind. A new mark that would meet another mark or a wall is moved to the nearest free place. {{ui:Tag all untagged}} puts a mark, at the usual place clear of the wall, on every one of those on this level's plan that has none. Elements that already have a mark are left alone, and one Undo takes away all the new ones. To change the marks already there, select one, set it as you want, and use Tag like this one with **Replace marks already there**.

The marks are saved in the file, print in the plan's PDF and are in the DXF (layer A-ANNO-TEXT). A copy of a view keeps its marks. Tag like this one copies marks of plans; sections, elevations and ceiling plans have no stored marks yet. Marks do not name several elements at once, and 3D views have none.

To ask the model a one-off question as a table (area per level, doors per wall) and keep it as a report, see [Ask the model a question with Query](topic:query).
