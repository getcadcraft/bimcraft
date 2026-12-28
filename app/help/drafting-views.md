---
title: Drafting views: standard details with no model behind them
summary: A drafting view is a page of its own, with no model in it, at its own scale. Draw a standard detail once with lines, hatch, masking regions, text and dimensions, place it on sheets, and take it into other projects.
section: tasks
order: 175
keywords: drafting view, drafting views, detail, details, standard detail, typical detail, detail view, 2D detail, eaves detail, masking region, mask, wipeout, send to back, bring to front, spline, smooth curve, free curve, control points, convert to polyline, insert views from file, reuse details, check against a file, update detail, newer detail, detail source, copy to drafting view, detail library, sheet, DXF, DWG, insulation, insulation line, repeating detail, repeat along a line
---

## What you'll do

Draw a detail that is not cut from the model, such as the eaves detail your office always uses, put it on a sheet, and bring it into your next project.

## Make a drafting view

1. Open the project (an IFC file, or {{ui:New building}}). In the project browser, under **Drafting views**, click {{ui:New drafting view}}. The same command is in the {{ui:Annotate}} menu.
2. Type a name and a scale such as `1:5`, then {{ui:Make the view}}.

The drawing area shows an empty page, with no model in it and no 3D view beside it. The tools that work on the model (walls, doors, floors and so on) are off; pressing one says why. {{ui:Up}} on the plan's bar goes back to the plan you came from.

The button beside a view in the list changes its name or scale and deletes it (you are told how much is drawn in it, and Undo brings it back). The copy button duplicates a view with all that is in it. Drafting views can be put in your own view folders like other views.

## Draw the detail

Everything is in the {{ui:Annotate}} menu:

- {{ui:Line}}, {{ui:Polyline}}, {{ui:Rectangle}} and {{ui:Hatch region}}, as on a plan. A hatch pattern starts at a spacing that suits the view's scale; type another pattern scale if you want it. **An edge of a hatch region or masking region can be an arc.** While you click the corners, press {{key:A}} (or tick **Next edge is an arc**): the next click is a point the arc passes through and the one after it is the corner where the arc ends. Clicking the first corner that way closes the region with an arc. Press A again for straight edges. The arc is kept as an arc: moving or scaling the region keeps it, and a DWG or DXF has it as a true arc in the region's outline.
- {{ui:Arc}}: click where it starts and where it ends, then a point on the arc. Or, after the two points, type a radius and click the side it should bulge to. {{ui:Circle}}: click the centre, then a point on the circle; or type a radius, or `d` and a diameter (`d200`). Both work in plans, ceiling plans and callouts too.
- {{ui:Spline}}: a smooth free curve. Choose {{ui:Through points}} (the curve passes through every point you click) or {{ui:Control points}} (the points pull the curve, and an open curve starts and ends on the first and last one). Click the points, then press {{key:Enter}} or double-click; a click on the first point closes the curve. It works in plans, ceiling plans and callouts too. See [Splines](topic:drafting-views#splines) below.
- {{ui:Masking region}}: click the corners of an area to cover it with a blank patch in the paper color. Clear {{ui:Draw its edge}} on the bar for a mask with no outline.
- Dimensions between points, text and leaders.

Points snap to what you have drawn (an arc or circle offers its ends, its middle and its centre), and lengths are kept to 1 mm (1/16" in feet and inches).

## Splines

While you draw, {{key:Backspace}} takes the last point back. A spline has up to 200 points, and whether it goes through them or is pulled by them is chosen before you draw it.

Select a spline to edit it. Drag a square grip to move that point. Drag a round grip between two points to pull out a new one. To remove a point, click its square grip and press {{key:Delete}}, or use {{ui:Remove the picked point}} in Properties. With three or more points, {{ui:Closed}} joins the curve back to its start or opens it.

To turn it into straight pieces, type {{ui:Piece length, at most}} in Properties and click {{ui:Convert to polyline}}. The polyline takes the spline's place, its pieces are equal and their ends lie on the curve. It is one step for {{ui:Undo}}. A hatch or masking region cannot take a spline as an edge.

## Trim and split a spline

A spline is cut where it lies, without converting it: each piece is the same smooth curve as before. Each cut is one step for {{ui:Undo}}. This works in floor plans, ceiling plans, callouts and drafting views.

- **Trim:** choose {{ui:Modify}} › {{ui:Trim / extend}}, click the line to trim to (the edge), then click the part of the spline you want **gone**. It is cut away up to the edge. When the spline crosses the edge more than once, only the stretch between the crossings on each side of your click goes. A closed spline opens: with one crossing it opens there; with two or more, the stretch you clicked goes. A spline is never lengthened: convert it to a polyline first.
- **Split (command BREAK):** choose {{ui:Split}} with the wall tools (in the ribbon: {{ui:Split Element}}), or type BREAK. Click the spline, then press {{key:Enter}} (or click the same place again) to split it in two there. Or click a second point to take out what lies between the two. On a closed spline, one point opens it there; after two points, click the side you want to keep, or press {{key:Enter}} to keep the longer side. You can also type a distance from the start of the spline. A drafting polyline is split the same way.

Note that on a spline {{ui:Trim / extend}} removes the part you click; on walls and polylines the part you click stays.

A cut piece is kept as an exact curve. Properties shows it as **Exact curve (cut piece)**: drag its square points to reshape it. Points cannot be added or removed, and it cannot be closed again. A version of BimCraft from before this change keeps a cut piece in the file but does not show it.

## Detail pieces

A small drawing (a stud, a brick, a timber section) can be kept once and placed again and again, in any plan, ceiling plan, callout or drafting view.

1. Select the lines, arcs, circles, splines, hatch and masking regions, then {{ui:Save as detail piece}}. Type a name above and click the piece's base point. A name that is already there replaces that piece, and every place follows.
2. {{ui:Place piece}}: pick the piece, type an angle, and click. Press R to turn it a quarter, M to mirror it, or hold Shift to square the angle to a multiple of 90°.
3. A placed piece is one item: select it, move it or delete it. In Properties, change its angle or mirror; {{ui:Explode}} turns it into plain items (the other places stay as they were); {{ui:Edit piece}} draws the piece's items beside it as plain items: change them, select them and save under the same name, then delete the copy.

### A piece that stretches

To make a piece whose length changes (a stud, a post, a timber section), turn on {{ui:With a stretch line}} before you save it. Click the base point, then the two ends of a line across the piece. What lies beyond that line, away from the base point, moves with the length; a line, hatch or masking region that crosses it grows. An arc or a circle moves whole with its centre and is never distorted. A piece stretches in one direction only.

- {{ui:Place piece}}: click where the base point goes, then type the length, or click where the far end goes. Press Enter for the saved length, or Esc to cancel.
- Properties of a placed piece shows {{ui:Length}}. Changing it redraws the selected places only.
- The length is the size of the whole piece measured square to the stretch line. A length that would fold the piece over itself is refused.
- Saved again under the same name without the box, a piece keeps its stretch line at the same distance from the base point, and each place keeps its length.

Hatch and masking regions inside a piece keep their order. A piece is kept on the project, so it can be placed in any view of this file; a drafting view copied to another file leaves placed pieces behind. Names are shown as plain text.

## Insulation lines and repeating details

Both are drawn along a path, in any plan, ceiling plan, callout or drafting view.

- {{ui:Insulation line}}: set the {{ui:Width}} of the band and the {{ui:Loop ratio}} (the pitch of the loops as a share of the width; a smaller number packs them tighter), click along the path, then press Enter or double-click. A click on the first point closes it. The loops turn with each bend.
- {{ui:Repeating detail}}: pick a saved detail piece and a {{ui:Spacing}}, then draw the path the same way. The piece stands at the start and then every spacing, turned with the path. {{ui:Fit to the path}} stretches the spacing so the last one stands on the end. A 2 m path at 225 mm gives nine.
- Along a line, arc, circle or spline you already have: select it, then {{ui:Insulation along it}} or {{ui:Repeat a piece along it}} in Properties.

Each is one item. In Properties change the width and loop ratio, or the spacing, fit, angle and mirror, and read the number of copies. Change {{ui:Path length}}, or use {{ui:Move the end…}}, and it is drawn again along the new path. Changing the saved piece changes every repeating detail that uses it.

## What covers what

Lines, hatches and masking regions are drawn in the order you made them, so a masking region hides what was there before and not what you draw after. Select one and use {{ui:Send to back}} or {{ui:Bring to front}} in Properties to change that. Text and dimensions always stay on top.

## On a sheet, in a PDF, DWG or DXF

Add a drafting view to a sheet with {{ui:Add}}, beside plans or on its own. It comes in at its own scale, with its name and scale under it. The sheet's PDF includes it; {{ui:Print}} on the plan's bar prints the view alone, and **Save as DWG or DXF** saves it, with the lines a masking region covers cut away. See [Save a plan, elevation or section as DWG or DXF](topic:save-dwg-dxf).

## Use a detail in another project

1. In the other project, click {{ui:Insert views from a file…}} under **Drafting views**.
2. Choose the project file (IFC) that has the detail, tick the views you want, then {{ui:Insert}}.

Each view comes in with its scale, drawing, text and dimensions, and any pens set by category. A name already used gets a number. Text and arrow sizes follow the settings of the project you bring it into. One file with all your office's details works as a library.

### Where a detail came from

A view brought in this way remembers it. The list shows the file's name and the day under it, such as *from Details.ifc, brought in 2026-12-22*. Point at a view in the list, or reach it with the {{key:Tab}} key, to see a small picture of it.

### Is there a newer one?

BimCraft cannot open a file on your computer by itself, so nothing tells you when a detail changes. To find out:

1. Under **Drafting views**, click {{ui:Check against a file…}}.
2. Choose the file that has the details.

Each view brought in from a file of that name is listed. If no view came from a file of that name (you renamed it), all of them are compared. Two different files with the same name are not told apart.

| Result | What it means |
| --- | --- |
| the same | the view here and the view in the file hold the same drawing |
| changed in the file | the file's drawing or scale is not what you brought in |
| changed here | you changed the view in this project |
| changed here and in the file | both |
| no longer in the file | the file has no view of that name, and none with that drawing |

A view renamed in the file, with its drawing unchanged, is still found. Detail pieces and repeating details are not brought in, so they do not count.

{{ui:Update}} replaces what the view holds with the file's drawing. The view keeps its name and its place on sheets, and {{ui:Undo}} puts the old drawing back. {{ui:Update all changed in the file}} does this for every view that only the file changed, as one step. A view you changed here is replaced only if you click {{ui:Replace my changes}} as well.

The project keeps the last 50 checks: the day, the file's name and the count of each result. The result window shows the latest ones under {{ui:Earlier checks}}. A view brought in before this version has no source: insert it again to have one. It comes in as a second view, so the view already on your sheets stays as it is.

## Copy a drawing from a plan

Select drafting lines, hatches, dimensions or text in a plan, ceiling plan or callout, then {{ui:Copy to a drafting view}} (in Properties or the Annotate menu). Choose a new view or one you have. A dimension that was measured on the model is copied between the same two points and no longer follows the model. Spot levels and angles between walls are left out, and you are told.

## In the IFC file

A detail piece is kept on the project in a property set named CadCraft_DraftPieces; each place is an IfcAnnotation with the piece's curves. A version before 0.14 ignores the list and may show only part of a placed piece. A stretch line is kept with the piece and a length with each place.

Arcs and circles are written as an IfcCircle (an arc as an IfcTrimmedCurve on it) in the same curve set the lines use, and as ARC and CIRCLE in DXF; in a PDF or on a sheet they are drawn as short chords. A version before 0.14 does not show them but keeps them in the file.

A hatch or masking region with an arc edge is written as its polygon (the arc cut into short chords, about 0.1 mm off the true arc), so every program sees the right shape, and its corners and arc bulges are kept in the property set as well, so BimCraft keeps the edge an arc. Edit the region in a program that does not know the bulges and BimCraft shows the polygon.

A spline is written as an IfcBSplineCurveWithKnots, and as a SPLINE in DWG and DXF. An IFC2X3 file has no such curve, so it holds short straight chords; BimCraft keeps the points in both kinds of file, so the spline opens editable. Splines made by other programs are not read as drafting.

The views are listed on the project in a property set named CadCraft_DraftingViews. A view brought in from a file also keeps that file's name (without its folder), the view's name there, the day and a short fingerprint of the drawing, and the same set holds the list of checks. A file name can hold a person's name: it travels with the project file, as the view's name does. What is drawn in them is saved as IfcAnnotation objects held by one level. Other programs may show these objects on that level. A file with no drafting view has nothing extra in it.

## Not here yet

Legend views, a piece that stretches in two directions, pieces carried to another file, and a callout on a plan that points to a drafting view. Details with many thousands of lines have not been tried.
