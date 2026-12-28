---
title: Grids and columns
summary: Lay out grid lines with numbered and lettered bubbles, by spacing or one by one, draw walls and columns along them, and see them on plans, elevations and sections.
section: tasks
order: 31
keywords: grid head, level head, section head, section mark, head type, grid type, level type, section type, hexagon, grid, grids, grid line, column grid, axis, axes, bubble, gridline, scope box, show in, structural grid, 1 2 3, A B C, column, columns, pillar, post, snap, IfcGrid, IfcColumn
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

## Your own grid, level and section heads

A head is the figure at the end of a line. Out of the box a grid line has a round bubble, a level a small triangle with its name and height, and a section line its letter. You can draw your own and give it to a **type**. For a worked example with pictures, see [Draw your own grid heads](topic:draw-your-own-grid-heads).

1. Draw the head (see [Edit a family](topic:family-editor)): in {{ui:Build}} › {{ui:Families…}} click {{ui:New family}} and choose the category {{ui:Annotation head}}. In the PRO-cad1 Ribbon layout the families open from {{ui:Insert}} › {{ui:Load Family}}.
2. Click {{ui:Head types…}}. It is also beside {{ui:Place a grid…}}, in the {{ui:Families…}} list and in the {{ui:Properties}} of a grid line or a section line.
3. Choose {{ui:Grid}}, {{ui:Level}} or {{ui:Section}}, type a {{ui:Type name}}, pick the head at each end ({{ui:Built-in}}, {{ui:None}} or one of yours) and click {{ui:Add the type}}.
4. Under the list of lines, set each line's type, or all of them with {{ui:Set all to…}}. A picked grid line also has {{ui:Grid type}} in {{ui:Properties}}, a section line {{ui:Section type}}.

A grid type also sets the {{ui:Line pattern}}, an {{ui:Own color}} (for the line and its heads) and a {{ui:Gap in the middle}} in paper millimeters. A type's heads take the place of the {{ui:Bubbles}} setting for its lines. Change a type and every line that uses it changes; delete it and its lines go back to the built-in heads.

The heads are drawn upright at their paper size on plans, on elevations and sections on the sheets, in PDF, and in DXF and DWG. On an elevation or section a grid line shows one head, on top: the type's head at the end, or at the start when there is none at the end. Level heads show on the elevations and sections of the sheets. A section type's heads replace the letters at the two ends of the line; the arrows stay, so you can still see which way it looks. On a placed elevation marker the head at the start replaces the circle and number.

The types are kept in the IFC file, in a property set of the project. The grid itself is written as before, so other programs show their own heads. Door and window tags and the four built-in elevation marks keep their shapes.

## Grid heads that crowd each other

When two parallel grid lines stand so close that their heads would lie on each other on a plan, one head is drawn to the side. Its line ends where it did; a short piece at 45 degrees carries the head until the two are clear by 1 mm of paper. Heads at both ends of the lines are treated the same way.

- It is worked out for each plan at that plan's scale: at 1:100 two lines 300 mm apart need it, at 1:20 they do not. A plan with no scale of its own shows its heads at a fixed size on screen, so zooming out can move a head.
- With two heads, the line with the earlier label stays straight (2 before 2.1). In a run of three or more, the middle one stays and the others fan out to both sides.
- Only the drawing changes. The grid lines, their grips, dimensions to them and the IFC file's grid lines are the same. A click on a moved head picks its line.
- The plan, the sheets, the plan PDF and DXF and DWG show the same places.
- To turn it off, pick a grid line and untick {{ui:Move crowded heads apart}} in {{ui:Properties}}. It applies to every line of the grid, is one step to undo and is kept in the IFC file.

An end with no head (a type with {{ui:None}}, or {{ui:Bubbles}} off at that end) takes no part. Not built: moving a head by hand, moving heads on elevations and sections, comparing the heads of lines that are not parallel, and keeping heads clear of dimensions, text or walls.

## Show a grid line in one area only

A building with wings often has grid lines that belong to one wing. Draw a scope box around the wing (see [Views and sheets](topic:views-and-sheets)), pick the grid line and choose the box under {{ui:Show in}} in {{ui:Properties}}, or tick the line in the box's own settings. The line then stops at the box on the plans of the box's levels, and in sections and elevations that crop from a box.

## Draw along the grid

The {{ui:Wall}} tool, the {{ui:Column}} tool and the other drawing tools snap to grid lines and to where they cross (the snap mark is a small circle with a cross).

**Columns:** choose {{ui:Build}} › {{ui:Column}}, pick the shape (rectangular, round or a **steel section**), the size, and whether the column runs **to the level above** or to a fixed height, then click. For a steel section, pick the family (W, HSS, IPE, HEA, HEB, UB, UC and the others in the section catalog) and then the size; for a rectangular or round column, choose concrete or timber. {{ui:Base}} is where the column starts, measured from its level: type `-300` to start it 300 mm below the floor, on a footing (see [Pad footings, pile caps and piles](topic:footings-and-piles)). {{ui:At every grid crossing}} places a column at each crossing that has none yet. Click a column to change its shape, section, material, size, height, {{ui:Base offset}} or {{ui:Top offset}} in {{ui:Properties}}; {{key:Delete}} removes it. Beams between the columns are drawn with {{ui:Build}} › {{ui:Beam}} (see [Beams](topic:beams)). Columns that run to the level above follow it when its height changes.

## Show on levels: columns that run through several levels

A column belongs to the level it starts on, and until you choose otherwise only that level's plan shows it. Pick a column that runs up past another level and Properties has **Show on levels**: **Every level it passes**, **Home level only**, or **Chosen levels** with a tick for each level it passes. **Drawn there as** sets the look on those plans:

- **Lighter** (what you get when you do not choose): filled faintly, not picked there.
- **Cut, like this level's walls**: drawn as a column of that level. You can click it there; its other fields are read only, and a button takes you to its own level to change them.
- **Outline only**: its outline, not picked there.

A plan shows it only where its cut height passes through the column. With columns of one type picked, the rows under **Column type** set the same two values for every column of that type; a column with its own choice keeps it, and **By type** hands it back. The choices are saved in the IFC file. The 3D view does not change.

## What you should see

- The grid on the plan of every level, with a bubble and its label at the ends of each line.
- Grid lines on the drawing set: on the plans, and on elevations and sections where a line is seen end on, with its bubble above the building. See [Elevations, sections and sheets](topic:sheets).
- In the IFC file: one grid for the building (IfcGrid, its numbered lines in one list and its lettered lines in the other), and columns as IfcColumn with their size, height and quantities. Each column has a type (IfcColumnType) named after its size, such as `W10x49` or `Concrete 300 x 300`, with its profile and material (an IfcMaterialProfileSet), so other BIM and analysis programs can schedule it. Other BIM programs show both.

:::note
A grid that came in a file from another program is shown, and the tools snap to it, but its lines cannot be changed here.
:::

To cut a column, floor or beam out of a wall, or a wall out of them, see [Join walls, floors, columns and beams](topic:join-elements).
