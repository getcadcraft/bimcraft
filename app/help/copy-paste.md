---
title: Copy, paste and duplicate library items
summary: Copy a placed library item and paste it where you click, in place beside the original, or into another model; copy drawn walls, doors, floors, stairs and roofs into another model or to several levels, or insert them from a model file; undo and redo.
section: tasks
order: 155
keywords: insert from a model file, insert model, bring in levels, copy stairs, copy roof, paste into another model, paste to levels, copy walls, copy between models, another project, copy to levels, copy to floors, repeat floors, typical floor, storeys, copy, paste, duplicate, clipboard, paste in place, cut, delete, select all, undo, redo, edit menu, more, library item, placement, repeat, array
---

## What you'll do

Put more copies of an item you already placed: a second work table, a row of sinks. This topic is about **placed library items**, the elements BimCraft wrote into the model: one of them can be pasted into any model, even in another tab. Walls, doors, floors and the other elements drawn in BimCraft can also go into another model: see [Walls, doors and floors into another model](topic:copy-paste#walls-doors-and-floors-into-another-model). Other elements are copied, cut, pasted and deleted within their own model: see [Delete, cut, copy and paste building elements](topic:edit-elements).

The commands are in the toolbar above the model: {{ui:Undo}}, {{ui:Redo}}, {{ui:Copy}}, {{ui:Paste}} and {{ui:More}}, a menu with {{ui:Cut}}, {{ui:Copy}}, {{ui:Paste}}, {{ui:Paste in place}}, {{ui:Duplicate}}, {{ui:Delete}}, {{ui:Select all}} and {{ui:Select none}}. A command that cannot act right now is grayed out; point at it to read why, or click it and the status line says why.

## Steps

1. Open an IFC model with a library item in it, or place one first. See [Place equipment and furniture from the library](topic:place-from-library).
2. Click the item in the 3D view. Its properties show a **Library item** box.
3. Click {{ui:Copy}} or press {{key:Mod+C}}.
4. Click {{ui:Paste}} or press {{key:Mod+V}}. The placing bar opens and a see-through box follows the pointer, turned like the original.
5. Press {{key:R}} to turn it 90°, {{key:Tab}} to snap its back to a wall, or type X and Y in the placing bar.
6. Click where the copy goes. Each click places another copy; press {{key:Esc}} to stop.
7. Click {{ui:Save as IFC}} to download the edited copy of the model.

## Paste in place

{{ui:More}}, {{ui:Paste in place}} or {{key:Mod+Shift+V}} pastes with no clicking, at the same X and Y and turned the same way:

- **Into the same model, on the same storey**: two items in exactly one spot would be no use, so the copy goes right beside the original, one item width plus 100 mm along the item's own width. Paste in place again from the new copy to make a row.
- **Onto another storey or into another model**: exactly the same X, Y and turn. BimCraft uses the storey with the same name; if there is none, the one at the nearest height. The status line says which.

## Duplicate

{{ui:More}}, {{ui:Duplicate}} or {{key:Mod+D}} copies the picked item and starts pasting it straight away: one step instead of two.

## Copy to levels

Put a finished layout on several floors in one step. This is in the lab build (0.14).

1. In the plan, pick the walls, doors, windows, columns, beams, floors, ceilings or pipe and duct runs drawn in BimCraft ({{key:Mod}}+click adds to the pick). Runs are in the lab build (0.16).
2. Choose {{ui:Copy to levels}} from {{ui:More}} or the right-click menu. In the PRO-cad1 Ribbon it is also on the {{ui:Modify}} tab, under the arrow beside {{ui:Copy}}.
3. Tick the levels, or press {{ui:All above}} or {{ui:All below}}.
4. Press {{ui:Copy}}.

- Each copy keeps its place on plan and its offsets from its own level.
- A top that goes to the level above does the same on the new level. Where there is no level above, it keeps the height it had.
- A wall takes its doors, windows and niches with it. A door or window picked without its wall goes into the wall at the same place on the other level; if there is none, it is skipped and named.
- A floor or ceiling needs the room, or the building outline, on that level.
- Rooms, tags and dimensions are not copied: new rooms appear inside closed walls. Library items are not copied either. Stairs, ramps, railings and roofs are: see [Insert from a model file](topic:copy-paste#insert-from-a-model-file).
- To copy everything drawn on one level without picking it, use [Copy this level](topic:draw-walls#levels).
- Levels that already have walls get the copies added to them; the dialog says which.
- A pipe or duct run, a cable tray too, goes along with its size, material, system and valves, at the same height above the new level. Its elbows, tees and valve fittings are made again on each level, and the copies join the same system, not a second one of the same name. A riser is copied as drawn, so it can overlap the riser of the level above; that is your choice, and nothing checks it.
- Equipment, fixtures, instrument tags and line numbers are not copied. A run end that was fixed to equipment stays at the same point as a free end.
- If the runs cannot be laid out on a level (for example a leg would be too short against a run already there), none of that level's runs is made; the status line names the level and the reason, the other levels and the other kinds are made, and that level is left as it was.

The status line gives the counts for each level, and one {{ui:Undo}} removes all of them. Copies are separate elements: changing the original later does not change them.

## Walls, doors and floors into another model

Walls, doors, windows, floors, ceilings, columns, beams, stairs, ramps, railings and roofs drawn in BimCraft can be copied into the same model, another model, or BimCraft in another tab of this browser. This is in the lab build (0.15).

1. In the model you copy from, pick the elements ({{key:Mod}}+click adds to the pick, {{key:Mod+A}} picks everything shown).
2. Press {{key:Mod+C}} or click {{ui:Copy}}. The status line says how many elements were copied.
3. Open the other model, or go to the other tab.
4. Paste in one of three ways:
   - {{ui:Paste}} ({{key:Mod+V}}) puts them on the level you are looking at.
   - {{ui:More}}, {{ui:Paste in place}} ({{key:Mod+Shift+V}}) puts each on the level with the same name as the one it came from.
   - {{ui:More}}, {{ui:Paste to levels}}: tick one or more levels and press {{ui:Paste}}.

If you copied from several levels, {{ui:Paste}} and {{ui:Paste to levels}} put the lowest one on the level you choose and the others the same number of levels above it. Where the model has no level that far above, those elements are left out and the status line names the levels they came from.

For example: draw a wall with a door on Level 1, pick the wall and press {{key:Mod+C}}. Start a new model with three levels, choose {{ui:More}}, {{ui:Paste to levels}}, tick Level 2 and Level 3 and press {{ui:Paste}}. Both levels get the wall and its door, and one {{ui:Undo}} takes them away again.

What goes with them:

- A wall takes its doors, windows, niches and wall openings, whether you picked them or not.
- Wall, floor and ceiling types go with their layers and materials, and your own door and window families and styles go too.
- Plan positions stay the same, and so do the offsets from the level. A top that goes to the level above does the same in the new model.

What the status line tells you:

- **A level of that name is missing.** Paste in place uses the level nearest in height, and names it.
- **The model already has a type, family or style of that name, and it differs.** Yours is kept and used for the pasted elements. Nothing is overwritten.
- **You paste into the model you copied from, onto the level the originals are on.** The copies go beside them: the width of what you copied plus 100 mm along X.
- **A column or beam uses a profile or section this model does not have.** It is left out and named.
- **The copy is too large to reach another tab.** Copy says so; paste it in the same tab.

One {{ui:Undo}} removes the whole paste. Saved as IFC and opened again, the pasted walls are still walls you can edit with the wall tool.

A stair, ramp, railing or roof is made again from its own settings, not copied line by line, so a stair brings its railings and the opening in the floor above as the Stair tool makes them. A stair or ramp that goes to the level above does the same on the level it lands on; where there is no level above it keeps its own height, and the status line says so. A railing that belongs to a stair comes with that stair; a railing drawn on its own is copied by its path. A roof is made over the walls of its level, so those walls must be in the same paste or already stand there: a roof copied alone is skipped and the status line says its walls were not copied. A stair, ramp, railing or roof this model cannot make as it was copied is named and left out; the rest is still pasted.

Rooms, tags, dimensions and library items are not copied this way: new rooms appear inside closed walls. Elements of a file another program made are not covered. To bring elements in from a file without opening it, see the next section. A door or window placed from the Library is pasted only in the model that holds its Library item; elsewhere the status line says how many were left out. Cut and Duplicate do not work on drawn walls, doors and windows.

## Insert from a model file

{{ui:More}}, {{ui:Insert from a model file…}} brings the drawn elements of levels of another IFC file into this model in one step, without opening the file in a second tab.

1. Choose the file (.ifc or .ifczip). The dialog lists its levels with what each holds: walls, doors and windows, floors, ceilings, columns, beams, stairs, ramps, railings and roofs.
2. Tick the levels to bring in.
3. Under {{ui:Onto}}, choose {{ui:The levels of the same name}} or {{ui:These levels…}} and tick levels of this model, as in [Paste to levels](topic:copy-paste#walls-doors-and-floors-into-another-model).
4. Type a shift in X and Y if the elements should not land on the same plan position. A length with a unit can be typed, for example 20 m.
5. Click {{ui:Insert}}.

- Everything made gets a new id, so you can insert the same file again, for example shifted, and edit one set without changing the other.
- The status line counts each kind and names what was left out. A stair belongs to the level it starts on: tick only the upper level and the stair that starts below is not brought, and the status line says so.
- One {{ui:Undo}} removes the whole insert; {{ui:Redo}} brings it back.
- Rooms are not inserted: they appear again inside the closed walls.
- A file with no drawn elements, such as a model another program made out of fixed shapes, is refused with a sentence: copy and paste works on drawn elements, and {{ui:Make editable}} turns walls of such a model into walls you can edit.
- A file over 50 MB, or with more elements than a paste takes, is refused before anything is made.
- The file is read in memory only; it is not shown and is closed when the insert is done.

## Library items into another model or another tab

A copied library item is kept in this browser, so you can open another IFC model, or BimCraft in another tab, and paste there. The other model needs the library item itself: BimCraft has it when the item was placed, swapped in or updated in this tab. An item placed in an earlier session can be pasted again in its own model only; in another model, place it from the {{ui:Library}} tab.

## What you should see

- The copy in the model, picked, with the same library item, license, equipment data, quantity and note as the original, and the **next free item number**. Change the number in Properties, under `CadCraft_Placement`.
- "Placed: *item* (item *n*)" in the change list. {{key:Mod+Z}} takes it back; {{key:Mod+Y}} puts it back again.

## Good to know

- Copies share the original's type, so all of them use one set of geometry, as placing the same item twice does.
- {{ui:Undo}} and {{ui:Redo}} cover every change: values you edited, placements, pastes, swaps and updates. Redo puts a placement back at the same place; a new change clears what could be redone.
- In the 2D view of a drawing there is nothing to select, so there is nothing to copy. Use {{ui:Edit in CadCraft}} to change the drawing, when it shows.

## Common mistakes

- **{{ui:Paste}} says the elements came from another model.** The last thing you copied came from another program's file, or was several library items: those paste into their own model only. Walls, doors and floors drawn in BimCraft and single placed library items paste into any model.
- **{{ui:Paste}} says the copy came from another model without its library item.** Place the item from the {{ui:Library}} tab once in this tab, then copy and paste it.
- **{{key:Mod+C}} copies page text instead.** Text was selected on the page. Click the model first.

## Related

- [Keys and mouse](topic:keyboard#edit)
- [BimCraft settings](topic:settings)
