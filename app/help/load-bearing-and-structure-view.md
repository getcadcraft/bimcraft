---
title: Mark load-bearing elements and show only the structure
summary: Tick walls, floors, slabs, columns and beams as load-bearing, on the element or on its type, and switch a plan to Structure to fade or hide everything that carries no load.
section: tasks
order: 27
keywords: load-bearing, load bearing, structure, structural, structure view, fade, halftone, hide others, bearing wall, LoadBearing, Pset_WallCommon, type default, not set, structure plan
---

## What you'll do

Say which walls and floors carry load, then look at the building with only its structure standing out.

## Steps

1. Select a wall, floor, slab, column or beam (or several of one kind). {{ui:Load-bearing}} in Properties shows {{ui:Yes}}, {{ui:No}} or {{ui:Not set}}.
2. Choose {{ui:Yes}} or {{ui:No}}. It is one undo step for everything you selected.
3. To set it for a whole type, choose {{ui:Load-bearing for the type}}. The elements of the type show the value with "(by type)" and follow it. An element you changed by hand keeps its own value; choose {{ui:By type}} to hand it back.
4. Open a plan. On the view bar, beside Annotations only, choose {{ui:Structure}}: {{ui:Fade others}} draws what does not carry load in thin light grey lines with no fill, {{ui:Hide others}} leaves it out, {{ui:Off}} gives the view back.

## Good to know

- The tick is written to the standard property ({{ui:Pset_WallCommon}}, {{ui:Pset_SlabCommon}}, {{ui:Pset_ColumnCommon}}, {{ui:Pset_BeamCommon}}, property LoadBearing), so other programs read it from an exported IFC. A type's default is kept in the file as a BimCraft set; elements that follow it carry its value in the standard property too.
- New walls are made as not load-bearing, and new columns, beams, slabs and floors as load-bearing, as before. Nothing in an existing file changes until you tick.
- A model from another program may leave the value out. The field then says {{ui:Not set}} and the element counts as others in the Structure view.
- Doors and windows follow their wall. Furniture, pipes and rooms carry no such property and count as others.
- The Structure choice belongs to the view and is saved with the file, so a sheet that holds the plan, and a PDF of it, show the faded or reduced drawing.
- With a section or an elevation open, the same {{ui:Structure}} control on the bar is that view's: what carries load keeps its lines and cut, the rest is a thin grey outline (Fade others) or left out (Hide others). Sheets and PDFs show it too. One Undo step.
- In the 3D view, open the {{ui:Show}} menu and pick {{ui:Structure}}: Fade others makes what carries no load see-through, Hide others leaves it out, Off shows everything again. It acts when you choose it, as Isolate does; it is not kept in the file.
- Schedules: add a column named {{ui:Load-bearing}} (type it in the property box). It shows Yes or No, and you can type in a cell that stands for one element; a value equal to the type's default is not kept as your own. To see only one group, group the schedule by that column.
- {{ui:Color}}: the property list has {{ui:Load-bearing}}, so the model can be colored by it.
- Model checks list {{ui:Load-bearing differs from its type}}: elements you ticked by hand the other way from their type's default.
- Frame analysis has a {{ui:Load-bearing members only}} box that leaves out beams, columns and braces that are not ticked. It is kept in the file.
- Not done yet: filtering a schedule by this column without grouping, a linked model's elements in these views, and area loads.

## Next

- [Color elements by a property](topic:color-by-property)
- [Frame analysis](topic:frame-analysis)
