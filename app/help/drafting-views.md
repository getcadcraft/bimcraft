---
title: Drafting views: standard details with no model behind them
summary: A drafting view is a page of its own, with no model in it, at its own scale. Draw a standard detail once with lines, hatch, masking regions, text and dimensions, place it on sheets, and take it into other projects.
section: tasks
order: 175
keywords: drafting view, drafting views, detail, details, standard detail, typical detail, detail view, 2D detail, eaves detail, masking region, mask, wipeout, send to back, bring to front, insert views from file, reuse details, copy to drafting view, detail library, sheet, DXF, DWG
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

- {{ui:Line}}, {{ui:Polyline}}, {{ui:Rectangle}} and {{ui:Hatch region}}, as on a plan. A hatch pattern starts at a spacing that suits the view's scale; type another pattern scale if you want it.
- {{ui:Arc}}: click where it starts and where it ends, then a point on the arc. Or, after the two points, type a radius and click the side it should bulge to. {{ui:Circle}}: click the centre, then a point on the circle; or type a radius, or `d` and a diameter (`d200`). Both work in plans, ceiling plans and callouts too.
- {{ui:Masking region}}: click the corners of an area to cover it with a blank patch in the paper color. Clear {{ui:Draw its edge}} on the bar for a mask with no outline.
- Dimensions between points, text and leaders.

Points snap to what you have drawn (an arc or circle offers its ends, its middle and its centre), and lengths are kept to 1 mm (1/16" in feet and inches). A hatch or masking region still takes corners only: an arc cannot be one of its edges yet, so draw such an edge as a polyline with several points.

## Detail pieces

A small drawing (a stud, a brick, a timber section) can be kept once and placed again and again, in any plan, ceiling plan, callout or drafting view.

1. Select the lines, arcs, circles, hatch and masking regions, then {{ui:Save as detail piece}}. Type a name above and click the piece's base point. A name that is already there replaces that piece, and every place follows.
2. {{ui:Place piece}}: pick the piece, type an angle, and click. Press R to turn it a quarter, M to mirror it, or hold Shift to square the angle to a multiple of 90°.
3. A placed piece is one item: select it, move it or delete it. In Properties, change its angle or mirror; {{ui:Explode}} turns it into plain items (the other places stay as they were); {{ui:Edit piece}} draws the piece's items beside it as plain items: change them, select them and save under the same name, then delete the copy.

Hatch and masking regions inside a piece keep their order. A piece is kept on the project, so it can be placed in any view of this file; a drafting view copied to another file leaves placed pieces behind. Names are shown as plain text.

## What covers what

Lines, hatches and masking regions are drawn in the order you made them, so a masking region hides what was there before and not what you draw after. Select one and use {{ui:Send to back}} or {{ui:Bring to front}} in Properties to change that. Text and dimensions always stay on top.

## On a sheet, in a PDF, DWG or DXF

Add a drafting view to a sheet with {{ui:Add}}, beside plans or on its own. It comes in at its own scale, with its name and scale under it. The sheet's PDF includes it; {{ui:Print}} on the plan's bar prints the view alone, and **Save as DWG or DXF** saves it, with the lines a masking region covers cut away. See [Save a plan, elevation or section as DWG or DXF](topic:save-dwg-dxf).

## Use a detail in another project

1. In the other project, click {{ui:Insert views from a file…}} under **Drafting views**.
2. Choose the project file (IFC) that has the detail, tick the views you want, then {{ui:Insert}}.

Each view comes in with its scale, drawing, text and dimensions, and any pens set by category. A name already used gets a number. Text and arrow sizes follow the settings of the project you bring it into. One file with all your office's details works as a library.

## Copy a drawing from a plan

Select drafting lines, hatches, dimensions or text in a plan, ceiling plan or callout, then {{ui:Copy to a drafting view}} (in Properties or the Annotate menu). Choose a new view or one you have. A dimension that was measured on the model is copied between the same two points and no longer follows the model. Spot levels and angles between walls are left out, and you are told.

## In the IFC file

A detail piece is kept on the project in a property set named CadCraft_DraftPieces; each place is an IfcAnnotation with the piece's curves. A version before 0.14 ignores the list and may show only part of a placed piece.

Arcs and circles are written as an IfcCircle (an arc as an IfcTrimmedCurve on it) in the same curve set the lines use, and as ARC and CIRCLE in DXF; in a PDF or on a sheet they are drawn as short chords. A version before 0.14 does not show them but keeps them in the file.

The views are listed on the project in a property set named CadCraft_DraftingViews. What is drawn in them is saved as IfcAnnotation objects held by one level. Other programs may show these objects on that level. A file with no drafting view has nothing extra in it.

## Not here yet

Legend views, a piece with a stretch line that changes its length when placed, pieces carried to another file, and a callout on a plan that points to a drafting view. Details with many thousands of lines have not been tried.
