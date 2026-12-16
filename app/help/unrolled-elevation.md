---
title: Unrolled elevation with stations
summary: Lay a curved wall, a run of walls or a path you draw out as one flat elevation at true length, with station marks, then dimension it and put it on a sheet.
section: tasks
order: 36
keywords: unrolled elevation, developed elevation, unroll, curved wall elevation, stations, station marks, chainage, 0+000, true length, running elevation, wall run, path elevation
---

## What you'll do

Get one flat drawing of a surface that turns: a curved wall, several walls end to end, or any path you draw in the plan. Every length on it is the true length along the wall centre lines, so a curved wall is as long as its arc, and doors and windows keep their real widths and places.

## From walls

1. On a floor plan, pick the wall, or each wall of the run (hold {{key:Ctrl}} and click). Each must meet the next end to end, with no branch.
2. In the {{ui:Project browser}}, open {{ui:Unrolled elevations}} and choose {{ui:New unrolled elevation}}.
3. {{ui:Path}} shows **The walls picked in the plan**. Set the name, the side you look from and the station spacing, then choose {{ui:Create}}.

## From a path you draw

1. Choose {{ui:New unrolled elevation}} with no wall picked (or choose **Draw a path in the plan**), then {{ui:Create}}.
2. Click along the plan; points snap as they do when you draw walls. For a curve, press {{key:A}} (or {{ui:Arc (A)}}), click a point the arc passes through, then its end.
3. Press {{key:Enter}}, double-click or choose {{ui:Finish path}}. {{key:Backspace}} takes a point back and {{key:Esc}} leaves the tool.

The view takes the walls on the active level that run along the path, out to the {{ui:Depth beyond the path}} on the far side of it.

## Read the drawing

- **Station marks** along the bottom start at 0+000. In metric units a station is kilometres + metres (0+015.708 is 15.708 m along); in imperial units it is hundreds of feet + feet. The end of the path and each corner have their own station.
- A **corner** between two walls is drawn as a line. Walls that run straight or smoothly on into each other have no line between them; a change of height or base still shows.
- Columns standing against the path, within the depth, are drawn too.
- Doors and windows carry their marks as tags, on screen and on sheets; niches in the face you look at are outlined.
- To **dimension** between two windows, choose {{ui:Dimension}} in the view and click their edges. The figure is the distance along the wall. {{ui:Note}} writes text in the view.

## Cut along the middle

Tick **Cut along the middle** in the dialog to make a section along the path instead of a face view. The path is the wall's centre line (or the line you drew), curved or straight, with the same stations.

- Walls are cut from base to top, following an edited profile. Doors and windows are gaps with their sill and head. Where the middle of a layered wall falls in a layer, that layer's material and hatch show.
- A wall the path crosses is cut at its thickness.
- Floors, roofs, ceilings, beams, columns and footings that the path passes through are cut too, each at its station, on every level, and hatched. On a curve the cut is made in short straight pieces.
- To cut along a **beam**, pick it in the plan and choose the picked beam as the path. It is always cut, and follows the beam if it moves.
- Not drawn in a cut: pipes, ducts, stairs, railings and furniture. Depth beyond the path is not used.

Cut views stay in step with the model, go on sheets and into the PDF like any other. An older BimCraft shows the stored view as a face view.

## It follows the model

The view is drawn from the model each time: move, resize or add a door or window in the plan, or move a wall, and open the view again. You cannot drag things in the unrolled view itself. If a wall of the path is deleted, or the walls no longer form one run, the view says so: delete it and make a new one.

## Put it on a sheet

Choose the printer button beside the view in the project browser, or add it in the sheet editor under {{ui:Unrolled elevations}}. Set the scale there, then save the sheet as PDF. See [Views and sheets](topic:views-and-sheets).

## Change or delete it

The sliders button beside the view changes its name, side, start end, station spacing and depth. The bin button deletes it and takes it off its sheets; the walls stay. Each is one step, so {{key:Mod+Z}} brings it back.

## Limits

- The face view shows walls, their profiles, doors, windows, niches, columns and levels. Floors, roofs, beams and stairs are not drawn in it; use Cut along the middle for those.
- Jogged section lines are a different tool: see [Edit in elevations and sections](topic:edit-in-elevations).

## In the IFC

The view is saved in the project as the property set CadCraft_UnrolledViews. Other programs ignore it, and so does an older BimCraft.
