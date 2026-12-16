---
title: Put one floor on several sheets
summary: Split a floor plan into dependent views with match lines, put each part on its own sheet, do the same with a long section, and crop plans from a named scope box.
section: tasks
order: 35
keywords: split plan, split view, split section, split elevation, dependent section, dependent elevation, dependent views, match line, matchline, scope box, crop from, large floor plan, two sheets, plan on several sheets
---

## What you'll do

You take one floor of the sample house, split it into a west part and an east part, and put each part on a sheet. Each sheet's match line names the other sheet. Then you draw a scope box that other plans can crop to.

A large building works the same way, with more parts.

## Split the plan

1. On the start screen, choose {{ui:Try a sample file}}.
2. In the project browser, under {{ui:Floor plans}}, double-click **Level 1** to open its plan.
3. Press the split button beside **Level 1**. It is the button before {{ui:View range}}.
4. Keep {{ui:A grid of equal parts}}, with **2** across and **1** down, and choose {{ui:Make the views}}. Two views, part 1 and part 2, are listed under **Level 1**, each marked {{ui:Dependent}}.

## Check each part

1. Double-click **Level 1 floor plan – part 1** in the project browser. The plan is cropped to the west half. The rest of the floor is veiled on screen.
2. Read the match line along the cut. It names the other part.
3. Open part 2 the same way to see the east half.

A part keeps the scale, settings and annotations of **Level 1**, and follows them when you change them. Only its crop region is its own.

## Put each part on a sheet

1. Under {{ui:Sheets}} in the project browser, choose {{ui:New sheet}}.
2. Type **A-111** as the number and **Level 1 plan, west** as the title.
3. In the list of views, under {{ui:Callouts}}, press {{ui:Add}} beside part 1. Under {{ui:Type a scale}}, type `3/16" = 1'-0"` and press {{key:Enter}}.
4. Choose {{ui:Save the sheet}} and close the window.
5. Do the same for part 2 on a sheet numbered **A-112**.
6. Open **A-111** again. The match line now says **Match line, see A-112**.

To make a PDF of both sheets, choose {{ui:Drawing set…}}, set {{ui:Set}} to {{ui:Sheets you arranged}}, and choose {{ui:Download the set as PDF}}. Both pages carry their match lines.

## Split a section the same way

A section or an elevation that is too long for one sheet splits in the same way. (In the lab.)

1. Under {{ui:Sections}} in the project browser, press the split button beside **Section A**.
2. Keep {{ui:A grid of equal parts}}, with **2** under {{ui:Parts along the view}}, and choose {{ui:Make the views}}. Part 1 and part 2 are listed under **Section A**.
3. Make two more sheets, **A-301** and **A-302**, and put one part on each at 1/4" = 1'-0", as you did with the plans.
4. Open **A-301**. The match line along the cut reads **Match line, see A-302**.

Dependent sections and elevations are read on their sheets. The view they came from shows where the parts meet.

## Crop plans from a scope box

A scope box is a named box that several plans can share as their crop.

1. Double-click **Level 1** under {{ui:Floor plans}} to open the whole plan again.
2. Under {{ui:Scope boxes}} in the project browser, choose {{ui:New scope box}}.
3. Click below and to the left of the house, then above the house on the wall between **Room 3** and **Room 2**.
4. Open the new box under {{ui:Scope boxes}} and name it **West wing**.
5. Click the box's outline on the plan. Handles appear: drag a corner to resize the box, the middle to move it, or the handle above to turn it.
6. Press {{ui:View range}} beside **Level 2**, choose **West wing** under {{ui:Crop from}}, and choose {{ui:Use these settings}}.
7. Double-click **Level 2**. Its plan is cropped to the box. Resize the box later and the plan follows.

## Good to know

- You can also split by scope boxes: draw a box for each wing, press the split button, and choose {{ui:Scope boxes (one view for each ticked box)}}.
- To give one part a different crop, open its settings in the project browser. To cut it loose from its parent, choose {{ui:Make it a normal view}} there.
- Dependent views are made from floor plans, ceiling plans, sections, elevations and own copies of them.
- A section or an elevation can crop from a scope box too: open its graphics button in the project browser and choose the box under {{ui:Crop from}}. A plan turned to another angle than the box takes the upright rectangle around it.
- Scope boxes can also hold grid lines inside their edges. See [Grid lines and columns](topic:grids-and-columns).
- Everything you make here is saved in the IFC file, and {{key:Mod+Z}} takes a step back.
- For view ranges, templates and more about sheets, see [Views and sheets](topic:views-and-sheets).
