---
title: Edit a family
summary: Change a family's sizes, reference planes, parameters, formulas and solids, show parts by a Yes / No parameter, cut and join solids, give it connectors for pipes and ducts, make a family from a Lua or Python script, and see the result drawn from the IFC it will save.
section: tasks
order: 38
keywords: types table, size table, paste from spreadsheet, reference plane, reference planes, favorite family, favorite families, favourite families, star a family, reuse a family, annotation head, grid head, level head, section head, hexagon, family editor, edit family, parameter, parameters, formula, formulas, visibility, yes no, solid, solids, box, extrusion, extrude, revolve, sweep, profile, arc, boolean, booleans, cut, join, difference, union, handle, handles, work plane, sketch, new family, connector, connectors, port, ports, pipe connector, duct connector, drain, water supply, script, scripted family, lua, python, loop, shelf, stairs, truss
---

## Open the editor

Open a family (the project browser's **Families**, or {{ui:Build}} › {{ui:Families…}}) and click {{ui:Edit the family}}. To start from nothing, click {{ui:New family}}: give it a name, say what it is (a door, a window, furniture, a fixture or something else) and, for a door or window, which starter its plan symbol and hand come from. The editor opens on a family with a few parameters and one solid.

Editing a starter family keeps your changes in this model only. Other models keep the starter as it is.

Nothing in the model changes until you click {{ui:Save the family}}. The editor has its own undo and redo (the arrow buttons beside the name, or {{key:Mod+Z}} and {{key:Mod+Y}}); saving is one step in the model's undo.

## Favorite families

Star a family to keep it for every project: open it and click the star, or click the star beside it in {{ui:Build}} › {{ui:Families…}}. Favorites are kept on this computer, in this browser, and are listed first in every project: in the family list, the project browser, the {{ui:Place family}} list and, for doors and windows, the family lists of the Door and Window tools and of Properties.

A new project does not hold a favorite until you use it. Placing it copies it into the project with its sizes and the materials it names, so the file is complete on any computer. {{ui:Add to this model}} copies it in without placing it.

A family already in the project is never changed by a favorite. If the project has a different family of the same name, that one stays and the favorite is added beside it with "(favorite)" after its name; a message says so.

Editing a family does not change its favorite. When a family differs from the favorite it came from, its dialog offers to update the favorite. Removing a star takes the family out of new projects; projects that already use it keep it.

{{ui:Favorite families…}} in the family list removes favorites, saves the whole list to a file and reads such a file back, for example on another computer. Clearing this browser's site data removes the favorites, so keep a file of the ones you care about.

## Parameters

The {{ui:Parameters}} tab lists the family's parameters: a name, a kind and a default. The kinds: **Length** (millimeters), **Angle** (degrees), **Number**, **Whole number**, **Yes / No**, **Pen** (1–16), and three that hold words instead of numbers: **Text**, **Material** (one of the project's materials) and **Fill** (a plan fill). Words are not used in formulas; they color a solid (its **Material**), fill a symbol part, or print as `{Name}` inside a symbol's text. The **Per element** box makes a parameter something each placed element sets for itself instead of its size.

- A **formula** makes a parameter follow others, for example `Width / 30` or `if(Width > 1200, 2, 1)`. Lengths in formulas are millimeters, or write a unit: `3'`, `6in`, `50cm`.
- Renaming a parameter renames it in every formula and field that uses it. A parameter still in use cannot be removed.
- A solid's **Material** takes a project material's color (or a Material parameter's), **Shown at** hides it at coarser detail levels, and **Repeat** makes copies: a count (a number or a whole-number parameter, 1 to 200) and the step between them in x, y and z. A repeated solid is a row of boards, bars or holes; used in a cut, the copies cut together.
- A door or window family also gets two names from its wall: `WallThickness` and `Face` (1 or −1, the side the door swings to).

## Types

The {{ui:Types}} tab is the family's sizes as a table: a name, then one column for each parameter that makes a size (parameters with a formula, and **Per element** ones, are not listed). **Placed** says how many elements use each size.

- Type in a cell to change it. A length without a unit is in the model's length unit; write a unit (`1.2 m`, `36 in`) to use another.
- {{ui:Add a size}} adds a row. The button at the end of a row removes it; a size that elements use cannot be removed.
- **Paste**: copy cells in a spreadsheet, click the cell to start at, then {{ui:Paste}} (or press {{key:Mod+V}}). The table grows as needed. With no cell picked, the rows are added at the end. If the first row copied names the columns (a parameter's name or label, and `Name`), the cells go to those columns, in any order. An empty cell leaves what was there. If the browser does not let BimCraft read the clipboard, a box appears to paste into.
- A paste is all or nothing: one cell that cannot be read changes nothing, and the message names its line and column. Yes / No takes yes, no, true, false, 1 or 0. A table holds at most 200 sizes.

The changes are kept when you click {{ui:Save the family}}, in the same step as the rest of the family: one Undo takes all of them back. Elements placed at a size follow it (a door or window takes the new width and height, and its wall opening with it). Two sizes cannot have the same values, and if a size cannot be drawn the save names it and changes nothing.

## Reference planes

A reference plane is a named offset along one of the family's axes. On the {{ui:Reference planes}} tab, pick the axis, click {{ui:Add a plane}}, then give it a name (letters, digits and _) and an offset: millimeters, or a formula of the parameters such as `Height`.

A face of a box (x0, x1, y0, y1, z0, z1) can name a plane across its axis instead of a number, and so can the start (**At**) of an extrusion or a revolve. Choose it from the list under the field, or type the name; a formula may use it too (`Top - 40`). Change the offset and every face on the plane follows, in the preview and in the elements already placed. Dragging a handle on such a face changes the parameter the plane stands at, or the plane's own number.

The preview draws each plane as a dashed frame. Renaming a plane renames it in every field that uses it. A plane that is used cannot be removed. These planes belong to the family; they are not the reference planes of the model that families can be hosted on.

Planes are saved with the family and in family files. A family without planes is saved as before. A version of BimCraft from before reference planes drops planes that nothing uses, and refuses a family whose solids name one.

## Solids

The {{ui:Solids}} tab lists the solids. Add a box, an extrusion, a revolve or a sweep:

| Solid | What you set |
|---|---|
| Box | its two corners: x0 to x1, y0 to y1, z0 to z1 |
| Extrusion | a profile on a work plane (plan, front or side), where the plane is, and a depth |
| Revolve | a profile, an axis on the plane, and an angle up to 360° |
| Sweep | a path of points and a radius (a rod or a rail) |

Every number can be a typed number or an expression of the parameters; box faces and starts can also name a reference plane (above). Each solid has a color and **Shown when**: leave it empty to show it always, or name a Yes / No parameter (or write a comparison such as `Shelves >= 3`) to show it only then. That is a visibility parameter.

### Draw a profile

An extrusion's or a revolve's profile is drawn on its work plane under the preview:

- Click on the paper to add a point after the picked one.
- Drag a point to move it. Points snap to the grid; hold {{key:Shift}} to place them freely.
- Click a small square on a segment to add a point there. {{key:Shift}}+click it to make that segment an arc (click again for the other way, then straight).
- Double-click a point to remove it.

Hollow points are set by parameters: change them in the table, not by dragging.

## Booleans

The {{ui:Booleans}} tab cuts the second solid out of the first, or joins them. A Boolean's result can be cut or joined again. A solid used in a Boolean is drawn only as part of it.

When the second solid is hidden by its Yes / No parameter, the first is kept as it is; when the first is hidden, the result is hidden.

## Plan symbol

The {{ui:Plan symbol}} tab draws what the plan shows for this family instead of the cut of its solids: lines, rectangles, circles, arcs, polygons and text, in the family's own axes. Each part has a **pen** (1–16, an expression or a Pen parameter), a **fill** (none, solid, diagonal, crossed, concrete, insulation, earth, or a Fill parameter), a **shown by** expression, a **cut range** in millimeters above its base (a part drawn full weight when the plan's cut is inside it, thin below it, dashed above it: a cabinet above the cut shows dashed), a detail level and a repeat. Text may name parameters as `{Name}`. **The plan shows: The cut of the solids** keeps the plan cutting the solids while the symbol stays in the family. Other programs read the symbol as the family's footprint (lines and shapes; the text stays in BimCraft).

## Annotation heads

A family in the category **Annotation head** is a head for grid, level or section lines. It has a {{ui:Plan symbol}} and {{ui:Parameters}} only: no solids, no sizes, and it is not placed. Draw it in **paper millimeters**, with 0, 0 in the middle. {{ui:Hexagon}} adds a six-sided outline whose six points you can change. A text part may name `{Label}` (the line's label, the level's name or the section's name), `{Elevation}` (a level's height), and `{Sheet}` and `{View}` (where a section's view is placed; empty until it is on a sheet). The preview shows the head flat, with sample words. Text is always drawn over the shapes. Give the head to a type under {{ui:Head types…}} (see [Grids and columns](topic:grids-and-columns)).

## Families inside

The {{ui:Families inside}} tab puts another family inside this one: a leg in a table, a handle on a door. Choose the family, then where it goes (x, y, z), how far it is turned (only quarter turns: 0, 90, 180, 270), when it is shown, and the values it gets, one per line as `Height = Height - 40`. Saving the inner family draws this one again; a family that is held by another cannot be deleted; a family cannot hold itself, not even through another, and the nesting stops at four levels.

## Hotspots

A hotspot is a point or an edge you drag to change a parameter. On the {{ui:Hotspots}} tab add one, choose the axis it drags along and the number parameter it changes, and write its position in the same expressions as the solids. In the preview, choose **Hotspots** under the handles to drag them. On a placed element in the plan (pick it with {{ui:Select}}) the x and y hotspots show as grips: drag one and the element takes the size that puts the hotspot there, through any formulas between them; one Undo puts it back. A hotspot cannot change a driven parameter, a Yes / No or a word.

In the 3D view the same hotspots show as grips on the picked element, and the up-and-down ones (axis z) show there too, which the plan cannot draw. Pick the element, drag a grip along its axis and let go: the element takes the size that puts the hotspot there, as one undo step. The grips are hidden while the section box is on, since it uses the same grips.

## Families from a script

A family placed on a floor can be made by a Lua or Python script, for things with logic: stairs, trusses, shelf units, fittings. Doors and windows cannot. In the lab.

For a worked example with pictures see [Make a shelf family from a script](topic:script-a-family).

### Before you start

Add **Python scripting** under Settings, {{ui:Add-ons}}. It is off until you add it, and it runs Lua as well as Python.

### Make one

1. Open the family list ({{ui:Build}} › {{ui:Families…}}), click {{ui:New family}}, give it a name and pick a kind other than door or window.
2. In the editor, choose the {{ui:Script}} tab and press {{ui:Start from a script}} (Lua) or {{ui:Start from a Python script}}. You get a shelf unit with a loop and a width handle.
3. Change the text and press {{ui:Run}}. A mistake is reported with its line number, and the family keeps what it had.
4. Press {{ui:Save the family}}, then place it like any family.

The script makes the whole family, so a script family shows only the {{ui:Script}} and {{ui:Types}} tabs. Parameters, solids and hotspots you had made by hand are replaced by what the script declares and builds.

### Values and handles

Comment lines declare what a person can change. They are read without running the script:

```
-- input width = 900 in 600..1500
-- input shelves = 3 in 1..12 integer
-- handle width at (width, 0, 900) along x
```

In Python the comment lines start with `#`. An input is a length in millimeters unless it ends with `integer`, `number`, `angle` or `yesno`; the range after `in` holds its value. Two more kinds: a choice, `-- input style = "open" of open, closed`, and a project material, `-- input finish = "" material`, used as `material(finish)`. A handle names the number input it drags, its place (expressions of the inputs) and the axis (x, y or z). Each input is a variable in the script.

### Tools

Lengths are in millimeters.

- `box(x0, y0, z0, x1, y1, z1)`
- `extrude(plane, at, {{u, v}, ...}, depth)`, with the plane `"xy"`, `"xz"` or `"yz"`; a third number in a point is an arc's bulge
- `revolve(plane, at, profile, {u0, v0, u1, v1}, angle)`
- `sweep({{x, y, z}, ...}, radius)`
- `subtract(a, b)` and `union(a, b)`, with what the tools above returned
- `material(name)`: the shapes made after it take this look (`frame`, `leaf`, `glass`, `garage`, `wood`, `metal`, `stone`, `solid`, `ceramic`) or a project material
- `part(familyKey, x, y, z, turn, {Width = 600})`: puts another family inside this one

Python has the same names. There a point is a list, `[u, v]`, and the values for `part` are a dictionary.

### On placed elements

Properties shows the inputs, and the handles drag in the plan and in 3D. While you drag in the plan, the new outline is drawn as the script rebuilds it; in 3D the shape is rebuilt when you let go. The handles do not drag in the editor's own preview. Changing a value on one element builds a size for it and leaves the others as they are. Each change is one undo step.

### When the script runs

It runs only when you make a change yourself (Run, Save, place, a value, a handle), never when a file opens. It runs sealed: it cannot read or change the model or your files. A script that runs too long is stopped and nothing changes. The file keeps the shapes already built, so without the add-on placed elements still show them; a new value then says that the script cannot run.

### Limits

A script can be 20,000 characters long, declare 40 inputs (40 choices each) and 20 handles, and build 200 solids, 100 cuts or joins and 50 families inside.

## Connectors

Families placed on a floor (furniture, fixtures and others) have a {{ui:Connectors}} tab: the points where a pipe or a duct joins the element, as on a basin's tap and drain. Click {{ui:Add a connector}} and set:

- **Kind**: pipe or duct, and its **System** (cold water, sanitary drain, supply air…).
- **x**, **y** and **z**: where it is, in the family's own axes. Like a solid's numbers, each can be a number or a formula of the parameters, so the connector moves with the size.
- **Way out**: the direction a pipe or duct leaves it, along one of the family's axes (a drain under a basin goes **Down**).
- **Size (mm)**: the pipe's nominal size (DN) or the round duct's diameter.
- **Flow**: **In** for a connector that is fed (a tap), **Out** for one that drains.

The preview draws each connector as a ring with an arrow the way out. Doors and windows have no connectors.

For a plumbing fixture, choose which one it is under **Plumbing fixture** (water closet, lavatory, kitchen sink, shower, laundry tub). The starter fixtures already say so.

Every element placed from the family gets its connectors as ports in the IFC file, and they are made again when the element changes size or the family is saved. Programs that read IFC systems see where each pipe or duct belongs.

## The preview and its handles

The preview is the family written as IFC, by the same code that saves it into the model, and drawn back. What you see is what other programs get. Under it, **Size shown** sets the parameter values the preview uses.

**Handles** are dots on the preview: **The size** shows a handle for Width, Depth and Height; **The solid picked** shows one on each face of the solid you picked. Drag a handle:

- on a face set by a parameter, the size shown changes (the family's formulas are kept);
- on a face set by a typed number, the number changes.

## Saving

{{ui:Save the family}} checks the family, then draws every size of it again and makes every element of it again, as one step you can undo. If a size cannot be drawn with the change (for example a solid would have no width at that size), nothing is saved and the editor says which size.

If someone else saved the same family while your editor was open (in a TeamWork session, or in another window), {{ui:Save the family}} refuses and says so instead of replacing their change with yours. Close the editor, open the family again to see their change, and make yours again.

:::note
The geometry is saved as IFC's own solids: extrusions, revolves, swept disks, and Boolean results. Nothing is turned into a list of triangles, so files stay small and other programs can read the shapes as shapes. Profiles with arcs are saved with arcs in IFC4; IFC2X3 has no arc segments in a profile, so there the arcs are saved as short straight pieces.
:::

See also [Families and their sizes](topic:families).
