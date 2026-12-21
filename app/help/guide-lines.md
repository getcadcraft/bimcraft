---
title: Guide lines
summary: Draw endless construction lines on plans, in sections and elevations and on the work plane to set a building out, snap tools to them, and keep them out of every print and export.
section: tasks
order: 36
keywords: guide, bisector, circle guide, arc guide, arc through three points, hide guides, guide line, construction line, set out, setting out, reference line, offset, parallel, axis, snap, xline, endless line
---

## What you'll do

Set out a building with a few light lines: an axis, a line a fixed distance from the boundary wall, a sight line. Draw against them in a plan, a section, an elevation or on the work plane, and they never print.

A guide line is an endless line on the plan. It is not a wall, a grid line or a model line: it is not an element, it is not in the schedules, and the plan you print, the PDF, the DXF and the sheets leave it out.

## Draw one

1. Open a floor plan and choose {{ui:Guide line}} in the {{ui:Annotate}} menu (or type `GUIDE`).
2. Choose how to draw it in the bar:
   - **Through two points**: click two points. The endless line through them is made.
   - **Level** or **Upright**: click one point for a horizontal or a vertical line through it.
   - **At an angle**: type the angle in degrees from the plan's X axis, then click a point.
   - **Parallel**: type the **Distance**, then click a wall (the distance is from its face) or an existing guide line, on the side where you want the new one. Click again for the next one the same distance further out. Press {{key:Esc}} to start over with another wall.
   - **Bisector of two lines**: click two lines (a wall, a grid line or a guide line). The guide through their crossing that halves the angle is made, on the side of your second click: for two walls meeting at 60 degrees, the guide at 30 degrees through the corner. Two parallel lines give the middle line between them. Two clicks on the same line make nothing and say so. It works in sections and elevations too (click two of the view's guide lines).
   - **Arc (three points)**: click the start, then a point the arc passes through, then the end. A dashed ghost line follows you after the first click and the arc itself after the second. Three points on one line make no arc: you are told and the third click is asked again. It works in a plan, a section and an elevation (the view's row).
   - **Circle (center and radius)**: click the center, then click a point on the rim, or type the **Radius** in the bar and press {{key:Enter}}. In a section or an elevation the same way is in the view's row (see below).
3. **Belongs to**: **This level** (the default) or **The model**. A guide of the model shows on every level at the same X and Y. A guide of a level shows on that level only.

## Snap to them

While **Snap to guides** is ticked, every plan tool snaps to a guide line (the nearest point on it), to where two guides cross and to where a guide crosses a wall or a grid line. The snap mark names it as an intersection or a point on a line. A wall's corner or end still wins when it is close. Untick **Snap to guides** to draw as if they were not there, and **Show guides** to hide them without deleting them.

## Circle guides

A circle guide is snapped to like a line: the nearest point on its rim, its center, where it crosses a straight guide, a wall, a grid line or another circle. Under **Move or turn**, pick it and drag the square (its center) to move it or the circle on its rim to change the radius; one {{ui:Undo}} restores it. Delete it as any guide. An older build that opens the file keeps the straight guide lines and drops only the circles.

## Arc guides

An arc guide is the part of a circle from the start through the middle point to the end, always turning counter-clockwise from its start. Snap targets are its start, its middle, its end, its center, the nearest point on the arc, and where it crosses a straight guide, a wall (center line and faces), a grid line, a circle or another arc. A crossing is only snapped to inside the arc: the other half of the circle is not a guide. Under **Move or turn**, pick it and drag a round grip on the start, middle or end to reshape it through the new point (one {{ui:Undo}} restores it), or the square at the center to move it. Delete it as any guide. The way is not offered on the work plane. An older build that opens the file keeps the other guide lines and drops only the arcs.

## Hide in this view

**Hide in this view** (a tick in the plan's bar and in a section's or an elevation's row) hides the guide lines in that one view: a plan of one level, one section or one elevation. Hidden guides are not drawn and nothing snaps to them there, while the other views still show theirs. **Show guides** off hides them in every view, whatever the ticks say. The ticks are kept with the file, and ticking one is one undo step.

## In a section or an elevation

Open the view, choose {{ui:Guide line}} in its toolbar and pick the way in the row under it: **Level** (click a height), **Upright** (click a point along the view), **Through two points**, **At an angle**, **Bisector of two lines** or **Circle (center and radius)**. For a circle click the center, then a point on the rim, or type the **Radius** and press {{key:Enter}}; it is a circle of that view (the center's height is kept in the file's own millimeters), tools in the view snap to its rim, its center and where it crosses a guide line, and **Move or turn** drags its square (center) and the circle on its rim (radius). The guide belongs to that view and is kept with the file. A level guide catches a window's sill and top as it is dragged, a level line, a dimension's points and a wall drawn in a section; an upright guide catches a window's or a wall's sides. The same **Snap to guides** switch as in the plan turns this on and off.

A guide you made on the plan with **The model** shows in every section and elevation as an upright line where it crosses the view's line (in an elevation, the line through the plan's origin along the view). It is shown only: change it on the plan. **Delete guides in this view** asks with the count; one {{ui:Undo}} brings them back.

## On the work plane

Open the {{ui:Work Plane Viewer}}, choose {{ui:Guide line}} and a way beside it (two points, level, upright, delete one), then click. The guide lies on the work plane: it is drawn in the viewer and as a dashed line on its plane in the 3D view, and model lines drawn in the viewer snap to it and to where two guides cross, below the ends of what is already there. Guides on a level work plane are made on the plan.

## Move, turn, delete, color

- **Move or turn** (a way in the plan's bar and in a view's row): click a guide to pick it. A square at its point and a circle on the line appear. Drag the square to move it, the circle to turn it (it goes to a multiple of 15 degrees when close; hold {{key:Shift}} to turn freely) or the line itself to slide it across. {{key:Delete}} removes the picked guide. A box selection of the drawing never picks guide lines, so a stray {{key:Delete}} cannot remove them. To make another one a distance away, use **Parallel** from a guide.
- **Delete one**: choose it under **Draw** and click a guide line.
- **Delete guides on this level**, **Delete guides in this view** and **Delete all guides** ask first and say how many lines go. One {{ui:Undo}} brings them all back.
- **Color** and **Line** (dashed, dotted, dash and dot, solid) in the bar are one style for every guide line in the file, seen in plans and views. Changing it is one undo step.

## Never printed

A guide line is drawn on the screen only. The plan you print, the PDF of a plan, a section, an elevation or a sheet, and the DXF never contain one, and there is no switch that adds them.

## Delete

- **Delete one**: choose it under **Draw** and click a guide line.
- **Delete guides on this level** and **Delete all guides** ask first and say how many lines go. One {{ui:Undo}} brings them all back.

## What is saved

The guide lines are saved with the file as one property set of the project, and travel with it when you save and open it again. An older file has none and opens as it always did; an older build ignores them. Every drawing step above is one undo step.

## What is not here yet

Printing guides on request, an assistant tool for guides, guides of a view in a linked model, splines as guides, and guides on a level work plane seen from a view are not built.

See also [Work plane](topic:work-plane), [Model lines and text](topic:model-lines-and-text) and [Draw walls](topic:draw-walls).
