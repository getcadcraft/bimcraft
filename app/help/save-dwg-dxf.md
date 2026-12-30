---
title: Save a plan, elevation or section as DWG or DXF
summary: Save the plan you are looking at, or every plan, elevation and section of the drawing set, as a DWG or DXF drawing at true size, with a layer for each kind of line, text and dimensions you can edit.
section: tasks
order: 27
keywords: dwg, dxf, export, sheet as laid out, paper size, title block, sheet, save as, cad, 2d, drawing, plan, floor plan, ceiling plan, elevation, section, drawing set, layers, layer setup, export setup, office standard, line types, text styles, fonts, hatch names, units, meters, feet, survey coordinates, plot setup, layer names, layer colors, line weights, dimensions, true size, model space, hand off, consultant, r2018, r2013, r2010, r2007, r2004, r2000
---

## What you'll do

Hand a plan, or the whole drawing set, to someone who works in a CAD program. The file holds the same drawing BimCraft prints, at true size, so it can be measured, dimensioned and drawn over.

## Save the plan

1. Show the level you want, as a floor plan or a ceiling plan, the way you want it: the cut height, the view range and the pens are all used.
2. Click {{ui:Save as DWG or DXF}} in the model bar (beside {{ui:Print}}).
3. Choose the {{ui:File type}}: DWG for AutoCAD 2018, 2013, 2010, 2007, 2004 or 2000, or DXF (AutoCAD 2000). DWG 2018 opens in every current CAD program. Choose an older one only for an older program. BimCraft remembers your choice in this browser.
4. Click {{ui:Save}}. The file is named after the model and the level, for example *small-house — Ground floor.dwg*.

## Export setups: your office's standard

The save window has an {{ui:Export setup}} list. {{ui:Default layers}} writes the drawing as BimCraft does on its own (the layer table below). A setup of your own says what your office standard asks of a DWG or DXF, and every way of writing one can use it.

1. In the save window click {{ui:Setups…}}, then {{ui:New setup}}, and give it a name.
2. For each {{ui:Kind of line}}, change the {{ui:Layer name}}, {{ui:Color (1 to 255)}}, {{ui:Line weight}} or {{ui:Line type}}. The color is the CAD color number (1 red, 2 yellow, 3 green, 4 cyan, 5 blue, 6 magenta, 7 black or white). Rows with the same layer name go on one layer, which takes the color and weight of the first of them.
3. Under {{ui:Text styles}}, give a kind of text a {{ui:Style name}} and a {{ui:Font file}}, for example NOTES and romans.shx. Leave a row empty to keep BimCraft's style. Rows with the same style name share one style and take the font of the first.
4. Under {{ui:Hatch names}}, click {{ui:Add hatch name}} and say which name a pattern is written under, for example BRICK as AR-B816.
5. Choose the {{ui:Units}} (millimeters, centimeters, meters, inches or feet) and the {{ui:Coordinates}}.
6. Click {{ui:Save in project}}, then {{ui:Close}}. Choose the setup in the list and save the drawing.

Setups are saved in the model (save the model to keep them), up to 50 of them. {{ui:Save setup file…}} writes one as a small file, and {{ui:Read setup file…}} takes it into another project; then save it there. A setup file made before line types, text styles, hatch names, units and coordinates were added still reads, with BimCraft's own for those.

- A row whose color, weight or line type you changed is written by layer: lines of that kind lose a color, weight or dash of their own (a material's fill color, a view's pen), so the layer's applies. Rows you leave alone are written as before. Layers of linked models are not in the table.
- A pattern named under {{ui:Hatch names}} is written as a real hatch under your name. It keeps BimCraft's lines, so it looks the same. A program that draws the hatch again from its own pattern file may draw it differently. A font file is only named in the drawing: the program that opens it needs to have that font.
- {{ui:Shared survey coordinates}} are the model's map eastings and northings, turned to grid north. A model with no map position is measured from its survey point. If the model has neither away from the origin, the status bar says the coordinates are the project origin's. A drafting view has no place in the model, so it is not moved.

### Use a setup everywhere

- **A plan, elevation, section or drafting view:** choose it under {{ui:Export setup}} in the save window.
- **The drawing set:** choose it in the same window after {{ui:DWG or DXF}}.
- **A sheet set:** click {{ui:Sheets}}, then {{ui:Sets and publish}}. Set {{ui:Write as}} to {{ui:CAD files, one per sheet, in a zip}}, then choose the {{ui:Export setup}}. The set remembers the choice by name, and publishing stops with a message if that setup has been deleted.
- **An assistant or the command line:** the plan plot tool takes the setup's name (`setup: "Office"`), and so does `cadcraft plot model.ifc plan.dxf --setup Office`. A name the model does not have is refused, and the names it has are listed. The plan these two write has the walls, doors and windows only, with or without a setup.

## Save the drawing set

1. Click {{ui:Sheets}} in the model bar.
2. Click {{ui:DWG or DXF}} beside {{ui:Download the set as PDF}}.
3. Choose the {{ui:File type}} and click {{ui:Save}}.

Every plan, the four elevations and every section go into one drawing, each with its title under it. The plans sit in a row: the first is where the model is, and the next ones are moved to the right by the same distance, so grid lines line up from level to level. The elevations and sections are in a row under the plans. Title blocks and schedules stay in the PDF of the set.

## What is in the file

- **True size, in the model's place.** Lengths are in millimeters. A model in feet and inches is written in inches. An export setup can choose other units. The file's units say which, so the drawing comes in at the right size.
- **A layer for each kind of line.** The names follow the US National CAD Standard:

| Layer | What is on it |
|---|---|
| A-WALL | Wall outlines (0.50 mm) |
| A-WALL-PATT | Wall fills and the hatching of wall layers, in their material colors |
| A-WALL-PHAS | Renovation phases: existing, to demolish (dashed), new |
| A-CUT, A-CUT-PATT | Other elements the cut passes through, such as columns, slabs and stairs, and their fills |
| A-BELOW | What is seen below the cut |
| A-ABOVE | What is above the cut, under the top of the view range (HIDDEN line) |
| A-DOOR, A-GLAZ | Doors with their swings, windows |
| A-ROOF | Roof edges and ridges |
| A-UNDR | Another level shown under this one |
| A-DETL, A-DETL-PATT | Lines and fills drafted in the view |
| A-GRID, A-GRID-IDEN | Grid lines (CENTER line), their bubbles and tags |
| A-AREA-IDEN | Room names, numbers and areas |
| A-ANNO-DIMS | Dimensions |
| A-ANNO-TEXT | Notes and labels |
| A-ANNO-SYMB | Level marks and tags on elevations and sections |
| A-ELEV, A-ELEV-GRND | Lines seen in an elevation or section, the ground line |
| A-ELEV-PATT | A material's surface pattern on the faces an elevation or section sees |
| A-SECT, A-SECT-PATT | What a section cuts, and its fills |
| A-VIEW-TITL | View titles in a drawing set |

- **Lines keep their weight, dash and color.** A pen you set for the view (see [Pens](topic:trace-pens-stairs-obj)) keeps its weight, dash and color on that object. Solid fills are solid hatches.
- **Door swings are arcs** and grid bubbles are circles, not short straight lines.
- **Text is text** (Arial, and Arial Bold for room names and grid tags), as high as it prints on paper times the scale. At 1:100, text 2 mm high on paper is 200 mm high in the drawing.
- **Dimensions are dimensions.** Each one keeps its two points, where its line sits and its whole text (a second unit is written even where the plan leaves it out). The drawing's Standard dimension style is set for the same scale, with ticks. A dimension with a [second unit in brackets](topic:plan-dimensions) takes a copy of that style with alternate units on (Standard-alt-cm for centimeters).
- The scale used for the text is the one the plan prints at ({{ui:Print}} on the plan's bar). The status bar says which, for example *Saved the plan as DWG (AutoCAD 2018), with text and dimensions sized for 1:100.*

Dimension ends and line types follow the project's [drawing standard](topic:drawing-standard): arrows and dots are written as the dimension style's end block.

## Sheets as laid out

At true size the views lie side by side and the sheets' frames and title blocks stay in the PDF. To get a sheet as it is on paper, click {{ui:Sheets}}, open the set's save window (or {{ui:Sets and publish}} with {{ui:Write as}} set to {{ui:CAD files, one per sheet, in a zip}}) and set {{ui:Drawn as}} to {{ui:Sheet as laid out (paper size)}}. Each file is one sheet, as wide and high as its paper, in millimeters (inches in a feet-and-inches project). The border, title block lines, field names and values, sheet number and revision rows are on the layer `A-ANNO-TTLB`. The views lie where the sheet has them, each at its scale: a 5 m wall in a plan at 1:100 measures 50 mm. A view turned on its sheet is turned in the file, and text is as high as it prints. The set remembers the choice; a set made before reads as true size.

Left out, and said after the save: pictures (a title block's logo keeps its outline box on the title layer) and a title block design of your own that is an SVG file (the border and the views are still written). The white masks are left out as before.

## What is not in the file

- Pictures placed in the model.
- The white masks under door and window symbols. A CAD drawing has no white that hides what is under it.
- A crop region: the whole view is written, and the status bar says so.
- At true size, sheets, title blocks and schedules: use {{ui:Download the set as PDF}} for those, or save the sheets as laid out (above), which has the border, title block and views but not the schedules.

## Check the file

The files are checked by opening them with CadCraft's own DWG and DXF readers and with other programs. Open one in the CadCraft drafting app to see its layers and measure it.
