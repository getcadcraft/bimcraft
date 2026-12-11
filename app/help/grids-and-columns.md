---
title: Grids and columns
summary: Lay out grid lines with numbered and lettered bubbles, by spacing or one by one, draw walls and columns along them, and see them on plans, elevations and sections.
section: tasks
order: 31
keywords: grid, grids, grid line, column grid, axis, axes, bubble, gridline, structural grid, 1 2 3, A B C, column, columns, pillar, post, snap, IfcGrid, IfcColumn
---

## What you'll do

Set out a building on a grid, then draw walls and place columns along its lines.

## Place a whole grid

1. Turn on {{ui:Draw}}, then choose {{ui:Build}} › {{ui:Grid}}.
2. Click {{ui:Place a grid…}}. Say how many **numbered lines** (1, 2, 3…) and **lettered lines** (A, B, C…) you want and how far apart. Type one spacing, or several separated by commas for uneven bays (for example `20', 24', 20'`). {{ui:Past the last lines}} is how far each line runs beyond the outer lines of the other kind, and {{ui:Turned (degrees)}} turns the whole grid.
3. Click {{ui:Place it}}, then click where the first crossing (1 / A) goes. The preview follows the pointer.

Numbered lines run up the plan and are spaced across it; lettered lines run across the plan and are spaced up it. Letters skip I and O, as on drawings, so they are never read as 1 and 0.

## Draw grid lines one by one

With {{ui:Grid}} on, click where a line starts and where it ends. It gets the next label of the lines it runs along (after 3 comes 4; after B comes C). Press {{key:Esc}} to stop.

## Change a grid line

With {{ui:Grid}} on, click a line to pick it. Type a new {{ui:Label}} and press {{key:Enter}}, or click {{ui:Delete this line}} (or press {{key:Delete}}). {{ui:Bubbles}} puts the bubbles at both ends, at the start or end of each line, or nowhere. Each change is one step: {{key:Mod+Z}} takes it back.

## Pick, move and delete grid lines on the plan

You do not need the {{ui:Grid}} tool for this. With {{ui:Select}} on, click a grid line to pick it (a line from another program cannot be picked). Hold {{key:Shift}} and drag a box to pick several: left to right picks the lines and walls that sit wholly inside, right to left picks everything the box touches. To drag a box without {{key:Shift}}, as in other CAD programs, set {{ui:Settings}} › {{ui:BimCraft}} › {{ui:Drag on empty space in the plan}} to {{ui:Selects (window or crossing)}}; you then pan with the middle or right mouse button, or hold {{key:Space}} and drag.

To line up the next grid line with the ends of the first one, turn on {{ui:Tracking}} (the bullseye button on the plan's toolbar, or {{key:F11}} over the plan), rest the pointer on an end of the first line until a small cross shows, then move along: a dotted line runs through that end and the pointer snaps to it. This works while you drag a grid line's end handle too: rest on a wall end or another grid end, move, and the end you hold lands exactly on the dotted line.

- **Move it:** drag the middle handle and the line slides square to itself, or drag an end handle to make it longer or shorter. Walls locked to the line (see [Wall tools](topic:wall-tools)) move with it. While a line is picked, dimensions show its distance to the line on each side: click one, type the spacing you want (for example `2500` or `8'-3"`) and press {{key:Enter}}. That line moves square to itself, the other lines stay, and walls locked to it follow. {{key:Esc}} leaves the figure as it was. It is one undo step. The {{ui:Move}} tool moves picked lines too, and with {{key:C}} (Copy) it makes a new line with the next label.
- **Change it in {{ui:Properties}}:** the label, the distance from its neighbor, a move square to the line, and its length.
- **Delete it:** press {{key:Delete}}, or use {{ui:Edit}} › {{ui:Delete}}. Each change is one step: {{key:Mod+Z}} takes it back.
- The ends of grid lines can be snapped to, and the Wall and other drawing tools can track from them (the Tracking button on the model bar).

## Draw along the grid

The {{ui:Wall}} tool, the {{ui:Column}} tool and the other drawing tools snap to grid lines and to where they cross (the snap mark is a small circle with a cross).

**Columns:** choose {{ui:Build}} › {{ui:Column}}, pick the shape (rectangular, round or a **steel section**), the size, and whether the column runs **to the level above** or to a fixed height, then click. For a steel section, pick the family (W, HSS, IPE, HEA, HEB, UB, UC and the others in the section catalog) and then the size; for a rectangular or round column, choose concrete or timber. {{ui:Base}} is where the column starts, measured from its level: type `-300` to start it 300 mm below the floor, on a footing (see [Pad footings, pile caps and piles](topic:footings-and-piles)). {{ui:At every grid crossing}} places a column at each crossing that has none yet. Click a column to change its shape, section, material, size, height, {{ui:Base offset}} or {{ui:Top offset}} in {{ui:Properties}}; {{key:Delete}} removes it. Beams between the columns are drawn with {{ui:Build}} › {{ui:Beam}} (see [Beams](topic:beams)). Columns that run to the level above follow it when its height changes.

## What you should see

- The grid on the plan of every level, with a bubble and its label at the ends of each line.
- Grid lines on the drawing set: on the plans, and on elevations and sections where a line is seen end on, with its bubble above the building. See [Elevations, sections and sheets](topic:sheets).
- In the IFC file: one grid for the building (IfcGrid, its numbered lines in one list and its lettered lines in the other), and columns as IfcColumn with their size, height and quantities. Each column has a type (IfcColumnType) named after its size, such as `W10x49` or `Concrete 300 x 300`, with its profile and material (an IfcMaterialProfileSet), so other BIM and analysis programs can schedule it. Other BIM programs show both.

:::note
A grid that came in a file from another program is shown, and the tools snap to it, but its lines cannot be changed here.
:::
