---
title: Put your notes and legends on a sheet
summary: A worked example, in the lab. Write general notes once and show them in two columns, add a legend of the symbols the sheet draws, and make a keynote legend whose long texts wrap.
section: tasks
order: 27
keywords: general notes, note sets, sheet notes, drawing notes, symbol legend, line legend, line types, hatch legend, legend sheet, legend, keynote legend, keynotes, wrap, columns, fields, project name, sheet, pdf, tutorial, calculation block, calculation sets, live table
---

## What you'll do

Take a small house, put a plan and an elevation on a sheet of your own, and give the sheet three things: general notes you write yourself, a legend of the symbols on it, and a keynote legend. This is in the lab.

## Make the house and give its walls codes

1. [Start a new building](topic:start-a-new-building) named **Sample house**, with **Units** set to **Millimeters** and one level.
2. Draw a rectangle of walls about 8000 by 5000, with the wall type **Exterior 2×6**. Put a door and a window in the front (south) wall.
3. Pick one wall and open {{ui:Classification}} in {{ui:Properties}}. Set {{ui:Applies to}} to the wall's type.
4. Type **EF_25_10** in the Uniclass box, **21-02 20 10** in the OmniClass box and **B2010** in the UniFormat box, pressing {{key:Enter}} after each. The keynote legend numbers codes like these ([Classification codes](topic:classification)).

## Make the sheet

1. In the project browser, under {{ui:Sheets}}, start a new sheet. Give it the number **A-901** and choose A3 paper.
2. Press {{ui:Add}} beside **Level 1 plan** and beside **South elevation**, then {{ui:Arrange for me}}.

## Write the notes once

1. Click {{ui:General notes}} (1), then {{ui:Note sets…}} and {{ui:New}}.
2. Keep the name **General** and type this text:

```
# General
1. Dimensions are in millimeters and are checked on site before work starts.
2. Read this drawing with the specification.
3. Do not scale from this drawing.
4. Project {project.name}: report differences to the designer in writing.
```

3. Close the list, click {{ui:Add to this sheet}} and set {{ui:Columns}} to **2** (2).

The notes stand in two columns at the right of the sheet, and the fourth one reads **Project Sample house**. Drag the block to move it. Every sheet that shows the set follows when you edit it.

A list of sheets for a stage can place the notes for you: its **Notes** line puts every note set on a sheet of its own, going on to a next sheet when long (see [Sheets](topic:sheets#sheet-sets-and-publish)).

## Add the symbol legend

Click {{ui:Symbol legend}} (3). The sheet lists the door and window symbols of the plan, the door and window tags and the level mark of the elevation, and the elevation marks, each beside its name. It changes as you add or remove views.

A new legend has three sections:

- **Symbols**: the marks, tags, doors and windows on the views.
- **Lines**: each line style the views draw, such as cut walls, lines seen beyond the cut, lines above the cut and grid lines. Each has a short sample with the same width and dashes as on the sheet, its width in mm and its meaning. A pen set or a phase changes the sample with the line.
- **Hatches**: each fill and pattern the views show: wall materials cut in plans and sections, cut floors and roofs, surface patterns, hatch regions, solid fills and insulation. A swatch is drawn at the same scale as the view draws it. A plan at coarse detail draws no layer hatches, so none are listed for it.

The boxes {{ui:Lines}} and {{ui:Hatches}} beside the button switch those sections off. When the list is taller than the sheet it goes on in another column; {{ui:Columns}} fixes the number. Drag the legend to move it. A legend saved before this has both boxes off and prints as before. A hatch that lies outside the crop of a view is still listed.

## Make a keynote legend that wraps

1. Click {{ui:Keynotes}} (4). Three numbered lines appear on the sheet and in the box under it. If the views on the sheet hold keynote marks, the lines are those keynotes, each under its own code, instead.
2. In the box, replace the words after each number with a long note of your own. They wrap inside the legend.
3. Type **30** in {{ui:Max height}} (5). The legend goes on in more columns.
4. Press {{ui:Arrange for me}} again, then {{ui:Save the sheet}}. {{ui:Download as PDF}} prints all of it.

## Calculation blocks

A calculation block puts a small live calculation on a sheet as a table. It is worked out from the model every time the sheet is drawn, printed or saved as a PDF, so the numbers are never kept.

1. In the sheet dialog click {{ui:Calculation blocks}}, then {{ui:Calculation sets…}} and {{ui:New}}. Name it **Areas**.
2. In the text box write one line each, with a name, an equals sign and a formula. For example `doors = [count IfcDoor]`, `floor = [sum IfcSpace NetFloorArea]` and `per_door = floor / doors`. A line that starts with `#` is a note. The table beside the box shows the result as you type.
3. Close the editor and click {{ui:Add to this sheet}}. The table stands in the right-hand column. Drag it to move it, or type a width in the {{ui:Width}} box.
4. Put the same set on other sheets with {{ui:Add to this sheet}}. Delete a set and the box tells you how many sheets it was taken off.

The table has three columns: the name, the formula as you wrote it, and the result with its unit. A line that cannot be worked out, such as a sum of an area and a force, shows its reason in the result cell and the others still work. The language is the one of the calculation blocks in documents; see [Documents from the model](topic:documents-from-the-model) for the terms, units and functions.

A set belongs to the model. Edit it once and every sheet that shows it follows. Up to 20 sets of 4,000 characters are kept. A file saved with calculation blocks opens in a build that does not have them: the sheets are as before, without the block.

## What you should see

The right side of the printed sheet carries the keynotes, the symbols and the general notes.

## Private note sets

A note set of your own can be **Private to my firm**. It is not printed unless **Print my private notes** is ticked, and a copy saved for another party leaves it out. See [Private notes and a copy for another party](topic:private-notes-and-party-copies).

## Limits

- General notes and keynote legends go on sheets of your own, not on the sheets of the automatic drawing set. The set has one legend sheet of its own, and sheets made by stage can each carry a legend (see [Sheets](topic:sheets#symbol-legend)).
- Without keynote marks on the sheet, the keynote legend numbers classification codes and layers; a model with neither has nothing to number. With keynote marks, it lists those keynotes under their own codes.
- Door and window tags are listed from elevations and sections; plans draw the door and window symbols.
- A calculation block does not break over columns, so a very long one (about forty lines) runs to the foot of the sheet and the lines that do not fit are counted in a message. A sheet saved as DXF does not carry the table yet, and a project in inches has not been checked.
- A model keeps up to 20 note sets of 8,000 characters, and a block has 1 to 4 columns.
- The name and text boxes of a note set are spell-checked by your browser as you type; turn that off in Settings > Modeling > Check spelling as I type (see [Model lines and text](topic:model-lines-and-text)).

The markup, the fields and the other settings are in [Elevations, sections and sheets](topic:sheets).
