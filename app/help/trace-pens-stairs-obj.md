---
title: Trace a level, set pens per view, sketch a stair, open an OBJ
summary: Show another level dashed under the plan and line it up, give walls, doors and windows their own pen in one view, draw a walking line to get a stair, and open a Wavefront OBJ mesh.
section: tasks
order: 158
keywords: trace reference, ghost, underlay, pen, line weight, line type, override, stair, sketch, landing, OBJ, mesh, import, Wavefront
---

## Trace a level

Choose {{ui:Trace}} in the {{ui:Build}} menu, then a view in the list: another level's plan, a level's ceiling plan or a callout (cut to its crop). Its walls, columns and floors show dashed under the plan you are drawing on. Move it by clicking a base point on the reference and then where that point should go, or type X, Y and an angle (it turns about its own center). {{ui:Reset}} puts it back, {{ui:Hide}} removes it. It is a reference only: nothing picks it, it is not printed and not saved in the IFC. BimCraft remembers it for each level in this browser.

## Pens per view

Choose {{ui:Pens}}. Say what the pen is for: all walls, all doors, all windows, the type of the picked element, or the picked elements. Choose a weight, a line (solid, dashed, dotted) and a color, then {{ui:Apply}}. The change is only for this level's plan. A pick beats a type, and a type beats a whole category. {{ui:Clear all}} removes them. They are kept in this browser. Tick **Pen colors in 3D** to paint the color pens on the model in the 3D view (a weight or a dash is a line's, so only the color shows there); untick it to go back. {{ui:Print}} draws them on the PDF of the plan: the weight scales from the screen (the default wall pen of 1.75 pixels is 0.5 mm), dashes stay dashes and a color prints in its paper-theme value.

### Pen sets and palettes

A **pen set** is a named table of line weights in millimeters on paper, for twelve kinds of line: cut walls, cut slabs and roofs, lines beyond, hidden lines, doors and windows, stairs, furniture, hatch, dimensions, text, grid and section marks. Four come with BimCraft: 1:200 and smaller, 1:100, 1:50 and 1:20 and larger. **Follow the view scale** picks the one that fits the scale of the view, so a 1:100 view that was set to 1:50 goes back with it.

A **palette** sets the color of the lines and the color of the paper: Black on white, Ink (blue-black), Sepia, Blueprint (white on blue), Pencil gray and Color by category.

In the Pens row, choose where the choice applies (this view, or the project and every view with no choice of its own), then the pen set and the palette. Each choice is one undo step and is kept in the model. A view's own choice replaces only what it sets: a view with its own pen set and no palette still uses the project's palette. {{ui:Duplicate set}} makes a set of your own from the chosen one; {{ui:Edit set}} changes its weights in a table; {{ui:Export set}} saves it as a small file and {{ui:Import set}} adds one from such a file, in this or another model.

**Which one wins.** The palette and the pen set are the base. A pen you gave in this view with Pens (a weight, a line or a color) wins over the base, field by field: a red door pen over a Blueprint palette stays red, and keeps the weight the pen set gives if you set none. A pen table applied at print wins over both. A model with no choice draws exactly as before.

The plans, the sections, the elevations, the sheets and the PDF are drawn the same way. On a plan, room names, areas and the north mark take the palette's color too, so they stay readable on Blueprint. The 3D view does not change.

**Color vision preview.** The list {{ui:Color vision preview}} (red-weak, green-weak, blue-weak) changes only what you see on this screen, to check that the colors still read for a color-blind colleague. It never changes the model or the print, and it is not kept.

Pen sets read from other programs' files are not built yet, and palettes on linked models are not tested.

### The drawing standard

The row above the pens sets the pen set, the line types and the dimension ends in one choice: see [Drawing standard](topic:drawing-standard).

### Line style

**Line style** turns a view's ruled lines into a hand-drawn look: Steady hand, Loose, Pencil or Ink. **Strength** sets how uneven the lines are; at 0 the drawing is the ruled one. For a floor plan, ceiling plan or callout it is in the Pens row; for an elevation or a section it is in the bar of that view.

In a plan, walls, doors and windows, drafting lines and cut elements waver a little and overshoot at the corners. In an elevation or a section, the lines you see beyond (openings among them), the cut outlines and the ground line do. Room names, notes and dimension figures, dimension lines, fills, hatches and grid lines stay ruled.

The waver is sized in millimeters on paper, and a line is drawn the same way on every redraw, on the sheet and in the PDF. A view with no scale of its own is drawn on screen as at 1:50. The style is kept in the model with the view, one undo step, and Duplicate carries it. Weight, dash and color still come from the pens. Picking, snapping and measuring use the true lines.

A callout follows the view it was drawn from until you choose a style for it; choose Ruled to keep it ruled. A view template can set the line style of the plans that use it. A takeoff sheet for TakeoffCraft is always ruled.

**Written ruled:** DWG and DXF carry the true geometry, and the export window says so. A plan drawn from the file alone by an assistant or the command line follows the plan's line style in its PDF and SVG, with the same waver as the sheet. A room's (interior) elevations on a sheet are drawn in the style of the plan of their level, and are ruled when that plan is ruled. The 3D view does not change.

## A stair from a sketch

Choose {{ui:Sketch stair}} and click the corners of the walking line, bottom step first. One line is a straight stair, two lines meeting at a right angle are an L, and three lines (up, across, back) are a U. Press {{key:L}} to draw a landing: click its corners and press {{key:Enter}}, and its short side sets the stair's width. Press {{key:Enter}} to place the stair. Each tread is worked out from the length of your line and the number of risers the height needs. After that it is an ordinary stair: change it in Properties, and the stairwell and handrails follow.

With a pen, you can draw the walking line in one stroke instead of clicking it. Where the pen is turned on for the apps (Settings › Global › Input devices › Pen), choose {{ui:Sketch stair}}, put the pen down at the bottom step and draw the line without lifting it, turning where the stair turns. BimCraft finds the corners in the stroke (a straight line, an L or a U) and shows the walking line; press {{key:Enter}} to place the stair, or draw again to replace it. A wobble shorter than a tenth of the stroke is not a corner. Strokes drawn with a mouse or a finger don't do this: click the corners as above.

Tick **Make it a family** in the tool's row (or press {{key:F}}) before {{key:Enter}} to place the stair as a family instead (a straight, L or U stair). It comes in as one element and opens in the family editor with its width, tread, total height, the treads in each flight and the gap of a U as parameters, so you can add sizes, a plan symbol or hotspots. Steps and the riser height follow from them. It has no handrails or stairwell: those belong to an ordinary stair.

## Open an OBJ

Open a `.obj` file like any other file. An OBJ has no units, so BimCraft reads meters with Y up, as most programs write it. Every object or group becomes one mesh element on a single level, and you can then view, measure, section, place it in a model and save it as IFC. Lines, curves and surfaces are left out, and the status line says so.

An object that is exactly a straight prism (a closed mesh with two parallel, identical end faces and flat sides square to them: a slab, a post, a wall block, a plate with holes) is saved in the IFC as IFC's own extruded solid with its outline and depth, not as a list of triangles. Other programs read it as a real solid, it stays small, and its depth and outline can be edited later. The status line says how many objects were kept that way. Anything that is not exactly a prism (a tapered shape, a mesh with one vertex moved, a mesh with a gap) stays as triangles. A STEP file is read the same way.
