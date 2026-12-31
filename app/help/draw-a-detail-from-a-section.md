---
title: Draw a detail from a section
summary: Drag a frame round the eaves on a section, put the larger view on a sheet, and read the sheet number in the frame's tag.
section: tasks
order: 36
keywords: callout on a section, callout on an elevation, detail from a section, section detail, detail frame, detail view, eaves detail, enlarged section, sheet reference, detail number, detail file, junction detail, show a detail file
---

## What you'll do

You cut a section through the sample house, frame the eaves, and put that part on a sheet of its own at a larger scale. The tag beside the frame then names the sheet. This is in the lab.

The same steps work on an elevation.

## Open a section

1. On the start screen, choose {{ui:Try a sample file}}.
2. In the project browser, under {{ui:Sections}}, click a section. If the list is empty, draw a section line across the house on the **Level 1** plan first: see [Draw a section line](topic:sheets).
3. In the view's bar, find {{ui:Callout}}.

## Frame the part to draw larger

1. Choose {{ui:Callout}}.
2. Drag a rectangle round the eaves, where the roof meets the outside wall.
3. Type **Eaves** under {{ui:Name}}. Leave {{ui:Scale}} at 1:10 (1" = 1'-0" in feet and inches) and choose {{ui:Use these settings}}.

The frame and a round tag are drawn on the section. The tag reads **Eaves** and a dash, because the view is on no sheet yet. Click the tag to open the view; notes, dimensions, lines and hatches you add there belong to it.

## Put it on a sheet

1. Under {{ui:Sheets}} in the project browser, choose {{ui:New sheet}}.
2. Type **A-501** as the number and **Details** as the title.
3. In the list of views, under {{ui:Callouts}}, press {{ui:Add}} beside **Eaves**. The sheet draws only what is inside the frame.
4. Choose {{ui:Save the sheet}}.

## Read the tag

Open the section again. The tag now reads **1 / A-501**: the first view on sheet A-501. Change the sheet number and the tag follows. Put the section itself on a sheet and the frame and tag go with it, also into PDF.

## Work it out in a file of its own

A junction that needs more than lines can be modeled apart, so the building model stays light.

1. In the project browser, open the slider button beside **Eaves** and choose {{ui:Save as a detail file}}. The walls, floors and roof that meet there are saved as an IFC file.
2. Open that file, add what the junction needs (insulation, battens, a second leaf) and save it. Do not move the building in it.
3. Open the project again, open the slider button beside **Eaves**, choose {{ui:Show a detail file…}} and pick the file you saved.

The view and its sheet now draw the junction from the detail file. The model itself is unchanged. Show the file again after you change it; {{ui:Show the model again}} takes it out.

## Good to know

- With {{ui:Select and move}}, drag the frame's edge to move it, or click the edge and drag a grip to resize it. {{key:Delete}} removes the picked frame.
- To show the name alone, untick {{ui:Sheet reference on callouts}} in the settings of the section.
- More about callouts: [Views and sheets](topic:views-and-sheets).
