---
title: Edit a family
summary: Change a family's sizes, reference planes, parameters, formulas and solids, show parts by a Yes / No parameter, cut and join solids, give it connectors for pipes and ducts, make a family from a Lua or Python script, and see the result drawn from the IFC it will save.
section: tasks
order: 38
keywords: dimension, angle, radius, align, equal spacing, eq, padlock, lock, constraint, relation, tangent, guide line, types table, size table, size tables, lookup table, tables tab, from a table, next lower, next higher, interpolate, csv, paste from spreadsheet, reference plane, reference planes, favorite family, favorite families, favourite families, star a family, reuse a family, annotation head, grid head, level head, section head, hexagon, family editor, edit family, parameter, parameters, formula, formulas, visibility, yes no, solid, solids, box, extrusion, extrude, revolve, sweep, loft, sections, guide path, tapered, thin, thickness, sheet, open line, bent plate, gutter, channel, shell, profile, arc, boolean, booleans, cut, join, difference, union, handle, handles, work plane, sketch, new family, connector, connectors, port, ports, pipe connector, duct connector, drain, water supply, script, scripted family, lua, python, loop, shelf, stairs, truss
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

## Shared parameters

After reading a shared parameter file in [Property sets of your own](topic:edit-ifc-properties), the {{ui:Parameters}} tab has a list **From the shared parameters**: pick one and click **Add**. The family parameter takes the name, the kind and the id. Area, volume and currency become numbers, URL and unknown datatypes become text. The id is kept in the family and in the saved family file; the IFC standard has no place for it on a property, so other programs do not read it from the values written on the types.

A table of sizes can also come from an `.ods` spreadsheet: see [Families](topic:families).

## Types

The {{ui:Types}} tab is the family's sizes as a table: a name, then one column for each parameter that makes a size (parameters with a formula, and **Per element** ones, are not listed). **Placed** says how many elements use each size.

- Type in a cell to change it. A length without a unit is in the model's length unit; write a unit (`1.2 m`, `36 in`) to use another.
- {{ui:Add a size}} adds a row. The button at the end of a row removes it; a size that elements use cannot be removed.
- **Paste**: copy cells in a spreadsheet, click the cell to start at, then {{ui:Paste}} (or press {{key:Mod+V}}). The table grows as needed. With no cell picked, the rows are added at the end. If the first row copied names the columns (a parameter's name or label, and `Name`), the cells go to those columns, in any order. An empty cell leaves what was there. If the browser does not let BimCraft read the clipboard, a box appears to paste into.
- A paste is all or nothing: one cell that cannot be read changes nothing, and the message names its line and column. Yes / No takes yes, no, true, false, 1 or 0. A table holds at most 200 sizes.

The changes are kept when you click {{ui:Save the family}}, in the same step as the rest of the family: one Undo takes all of them back. Elements placed at a size follow it (a door or window takes the new width and height, and its wall opening with it). Two sizes cannot have the same values, and if a size cannot be drawn the save names it and changes nothing.

Picking a cell of a type's row shows that type in the preview.

## Size tables

A size table lists the sizes of a part, as a maker's catalog does: a pipe's nominal size, outside diameter and wall. A parameter can take its value from the row that fits other parameters, instead of a typed value or a formula. For a worked example with pictures, see [Size a part from a table](topic:size-a-part-from-a-table).

On the {{ui:Tables}} tab click {{ui:New table}}, give it a name, then {{ui:Paste cells}} (cells copied from a spreadsheet) or {{ui:Open CSV}}. The first row names the columns. Pasting into a table replaces what it holds. Each column holds a **Number**, a **Length** or **Words**: BimCraft guesses, and the list under the column's name changes it. A length without a unit is in the model's length unit; a cell may name its own (`2 in`), and a decimal comma is read. You can also edit cells, add and remove rows and columns, and {{ui:Save CSV}}. A family holds at most 20 tables, each at most 2,000 rows and 30 columns; the grid shows the first 200 rows. A cell is only ever read as text or a number: it is never run as a formula.

On the {{ui:Parameters}} tab, click the table button beside a parameter's formula box ({{ui:From a table}}). Pick the table, the column to read, and the key: a column and the parameter it is matched against. The value then follows the parameter, and the boxes are greyed like a formula's. **Match** says what happens with the key:

| Match | The row used |
|---|---|
| Exact | only one with that very value |
| Next lower | the largest key that is not above the value |
| Next higher | the smallest key that is not below the value |
| Between | a value worked out in a straight line between the rows on either side |

{{ui:Add a key}} matches a second column too, for example a class (words) as well as a nominal size. With more than one key, **Match** applies to the last key only; the keys before it match exactly, and words always do. Of two rows with the same key, the first one counts.

When no row fits (no such value, a value below the first or above the last row, or an empty cell), the parameter keeps its default and a line under it says why. BimCraft never works out a value beyond the ends of a table. A parameter used as a key may be **Per element**, so each placed element reads its own row.

**Make parameters.** {{ui:Make parameters}} on the {{ui:Tables}} tab makes the family's parameters from a table's columns. It asks which column or columns pick the row (the first is ticked), words columns first. Those become typed parameters with the first row's value; every other column becomes a parameter {{ui:From a table}} that reads it by them, match Exact. A column that a parameter already reads or keys is skipped, so a second run adds nothing. A header that cannot be a parameter name is changed (spaces and signs become `_`) and kept as the label. One Undo takes them all back. Make parameters and lookups inside a formula are in the lab. For a worked example, see [Let the table make the parameters](topic:size-a-part-from-a-table#let-the-table-make-the-parameters).

**A lookup inside a formula.** A parameter's formula, a hotspot position and the fields of a family inside can read a table:

`lookup("Pipe", "OD", Class, DN) - 2 * lookup("Pipe", "Wall", Class, DN)`

The first two words, in quotes, are the table and the column to read (a number or a length column). Then comes one key for each column that picks the row, in the same order as the table's parameter lookups use them (without any, the columns picked in Make parameters, or else the table's first columns): a number, an expression, a parameter, or words in quotes for a words column. Add `"lower"`, `"higher"` or `"between"` at the end to match the last key that way; without it the match is exact. A length column gives millimeters into the formula, like every length. When no row fits, a parameter keeps its default and a line under it says why; in a hotspot or a family inside, the field shows an error instead. A misspelled table or column is refused as you type it. Renaming a table or column rewrites the formulas that name it, and one that a formula names cannot be removed. Quoted words work only inside `lookup()`. A family that uses it cannot be opened by a BimCraft from before this: it says the family is from a newer version.

{{ui:Make types from this table}} makes one type per row, named by the first column; where the first column repeats and several columns pick the row, they name it together (A 50). A size parameter is filled from the column with its name, or from the column that keys it in a lookup. A type of the same name is updated and none is removed; a row that would only copy another type is left out and named. {{ui:Save the family}} keeps them.

A parameter or column that is renamed stays connected. A table, a column or a key parameter that is in use cannot be removed. Tables and lookups are saved in the model, in the family file and in IFC, where a placed element's sizes are worked out the same after opening. Other programs read the sizes, not the tables, and a version of BimCraft from before size tables drops them when it saves the family.

Not built: reading a table of another family or of the Library, and reading `.ods` or `.xlsx` files into one of these size tables (save them as CSV; a list of types does load from `.ods`, see [Families](topic:families)).

## Reference planes

A reference plane is a named offset along one of the family's axes. On the {{ui:Reference planes}} tab, pick the axis, click {{ui:Add a plane}}, then give it a name (letters, digits and _) and an offset: millimeters, or a formula of the parameters such as `Height`.

A face of a box (x0, x1, y0, y1, z0, z1) can name a plane across its axis instead of a number, and so can the start (**At**) of an extrusion or a revolve. Choose it from the list under the field, or type the name; a formula may use it too (`Top - 40`). Change the offset and every face on the plane follows, in the preview and in the elements already placed. Dragging a handle on such a face changes the parameter the plane stands at, or the plane's own number.

The preview draws each plane as a dashed frame. Renaming a plane renames it in every field that uses it. A plane that is used cannot be removed. These planes belong to the family; they are not the reference planes of the model that families can be hosted on.

Planes are saved with the family and in family files. A family without planes is saved as before. A version of BimCraft from before reference planes drops planes that nothing uses, and refuses a family whose solids name one.

## Solids

The {{ui:Solids}} tab lists the solids. Add a box, an extrusion, a revolve, a sweep or a loft:

| Solid | What you set |
|---|---|
| Box | its two corners: x0 to x1, y0 to y1, z0 to z1 |
| Extrusion | a profile on a work plane (plan, front or side), where the plane is, and a depth |
| Revolve | a profile, an axis on the plane, and an angle up to 360° |
| Sweep | a path of points and a radius (a rod or a rail) |

Every number can be a typed number or an expression of the parameters; box faces and starts can also name a reference plane (above). Each solid has a color and **Shown when**: leave it empty to show it always, or name a Yes / No parameter (or write a comparison such as `Shelves >= 3`) to show it only then. That is a visibility parameter.

## Thin sheet forms: a line given a thickness

An extrusion, a revolve, a sweep or a loft can be made from a line that does not close, like a bent plate, a bowl or a gutter. Set {{ui:Drawn as}} to {{ui:Open line}}; {{ui:Closed outline}} switches it back. What you draw is the line, from 2 points up. The sketch shows the thickened outline light behind it.

- **{{ui:Thickness}}.** A number in millimeters or a formula with the family's parameters, so a type or a placed element can set it.
- **{{ui:Side}}.** {{ui:Left}}, {{ui:Right}} or {{ui:Centre}} of the line, seen walking it from its first point to its last.
- **{{ui:Ends}}.** {{ui:Square}} or {{ui:Round}} ends of the thickened line. They do not add closing plates at the two ends of an extrusion.
- **Corners and arcs.** Sharp corners are mitred; a very sharp one is bevelled. An arc stays an arc about the same center.
- **Refused.** An arc tighter than the thickness on its inner side, an outline that crosses itself, and a revolve whose outline (round ends included) crosses the axis. The editor says which.
- **Loft.** Every section is an open line with the same thickness, side and ends. Draw each one from the same end, so the sections match. The thickened outline can have at most 64 points; arcs and round ends count as several.
- **Sweep.** {{ui:Open line}} on a sweep carries a drawn line along the path instead of a round bar. {{ui:Outline}} and {{ui:Path}} above the sketch choose which one you draw. The path takes 2 to 32 points and straight runs with mitred corners.
- A void can be thin too.

A family with a thin form is saved as a newer family version, so an earlier BimCraft says so instead of reading it wrongly. It cannot be published to the Library yet.

## Loft: a solid through sections along a guide

A {{ui:Loft}} passes through 2 to 12 drawn sections, one after another, along a guide line. A new loft has two rectangles on an upright guide 1000 high.

- **Sections.** Each has a place along the guide, from 0 to 100 %, rising. {{ui:Add a section}} copies the one drawn and puts it half way to its neighbour. {{ui:Draw}} shows its outline in the sketch box and in the table of points: 3 to 64 points, not crossing itself. A section is drawn square to the guide, with the guide passing through its (0, 0). On an upright guide u is x and v is y; on a level one v is up.
- **Guide.** 2 to 32 points. Press {{ui:Guide}} to draw it in x and y and type z, as for a sweep's path.
- **Smooth.** On, the guide is rounded through its points and the shape runs roundly through every section. Off, the runs are straight and the corners mitred.
- **Matching.** Outlines with different numbers of points, drawn either way round or starting at different corners, are matched so the loft does not twist. Every corner is kept.
- **Numbers and formulas.** The coordinates and the guide points take parameters and formulas. A formula for a place along the guide gives a fraction from 0 to 1.

The editor shows the loft's volume. A guide that bends tighter than the section is wide is refused. The IFC file holds a loft as flat facets, so other programs read it as a tessellated solid (IFC2X3: a faceted solid). A family with a loft is saved as a newer family version, so an earlier BimCraft says so instead of reading it wrongly.

## Voids: a family that cuts its host

Tick {{ui:Void (cuts the host)}} on a solid and it is no longer drawn: it cuts. A void is left out of the family's body, size, plan symbol and quantities; the editor's preview shows it see-through. A void in a family placed inside another family cuts too. A repeated solid may be a void. A void cannot be used in a Boolean, a script cannot make one, and a family needs at least one solid that is not a void. A family with a void is saved as a newer family version, so an earlier BimCraft says so instead of drawing the void as a body.

**In a door or window** the void's outline, seen face on, is the hole in the wall, worked out from the parameters and from what each element sets itself. Use one void: a box, an extrusion on the front (x z) plane, or a straight sweep going across the wall (a round hole). It must go right through the wall: start it at `-WallThickness` and end it at `WallThickness` to suit any wall. A level or upright line may cross the outline only twice. A void may also be a loft whose guide runs across the wall, one end at or past each face: the wall is cut in the loft's own shape, and elevations and areas use its widest outline seen face on. A curved wall takes no family with a void, and the hole must stay inside the wall.

**Placed on a floor, roof, ceiling or wall face** (a recessed light, say) the void cuts that one host where the two overlap. The void is measured from the family's origin, which sits on the face, so let it reach to the side of the face where the host is. The cut is made again when the family moves, its values change or the host moves, and goes when the family is removed. It shows in plan, sections, 3D and in the host's volume, as a [cutting solid](topic:cutting-solids) does.

### Draw a profile

An extrusion's or a revolve's profile is drawn on its work plane under the preview:

- Click on the paper to add a point after the picked one.
- Drag a point to move it. Points snap to the grid; hold {{key:Shift}} to place them freely.
- Click a small square on a segment to add a point there. {{key:Shift}}+click it to make that segment an arc (click again for the other way, then straight).
- Double-click a point to remove it.

Hollow points are set by parameters: change them in the table, not by dragging.

## Relations and dimensions on the sketch

In the lab build. An extrusion or a revolve can hold relations between the points and edges of its profile, so the shape follows your parameters. For a worked example with pictures, see [Make a family's shape follow its sizes](topic:drive-a-family-shape). The tools stand above the sketch: pick a tool, then pick on the sketch. Esc leaves a tool.

- {{ui:Dimension}}: the length of an edge (pick it, then click empty paper or {{ui:Done}}), or the distance between two points, a point and an edge or reference plane, or two parallel edges.
- {{ui:Angle}} between two edges, and {{ui:Radius}} of an arc edge.
- {{ui:Align}}: a point or an edge stays on a reference plane, on a center line of the sketch, or on another edge.
- {{ui:Equal spacing}}: three or more parallel lines or points in a row get equal gaps, marked EQ. {{ui:Equal}} gives two edges one length, or two arcs one radius.
- {{ui:Level}}, {{ui:Upright}}, {{ui:Parallel}}, {{ui:Square}}, {{ui:Coincident}} and {{ui:Tangent}}.
- {{ui:Guide line}}: a line that relations can use and that is not part of the solid.

The list under the sketch holds every relation. In a dimension's box type a number (millimeters, or degrees), a parameter name or a formula. A parameter name labels the dimension, and the dimension then follows the parameter. A typed dimension keeps its number.

With the first relation of a sketch, the edges that are exactly level or upright are also kept level and upright. Delete a mark to free one.

**Padlocks.** A dimension or an alignment has a padlock, open at first. Click it (on the sketch or in the list) to lock it. A locked one is never the one reported as implied by others, and a point that a locked dimension holds does not drag: the line under the editor says what holds it.

**Shows only.** A dimension set to {{ui:shows only}} measures and drives nothing.

**Dragging.** A point moves as far as the relations allow. Free points are drawn in color, held points in black.

**A relation that cannot be added** is refused, naming the relations it conflicts with or that already set the same thing. For a dimension, {{ui:Add as shows only}} is offered.

**A sketch that cannot follow** a parameter keeps its last good shape, says which relation failed, and placed elements stay. The same message is in the element's {{ui:Properties}}.

Relations are saved with the family, in family files and in IFC, and a changed type value or parameter rebuilds the placed elements in one undo step. A version of BimCraft from before relations says the family file is a newer version and leaves the saved shape alone. Sweeps and boxes have no sketch relations, and relations between two different solids are not available.

Designer is responsible for confirming values.

## Points: a family placed by several clicks

A brace between two column corners, or a panel on four corners of an opening, is a family **placed by points**. Such a family has 2 to 12 numbered points. A family that stands on a wall, and a family made by a script, cannot have points.

**Add the points.** Open the {{ui:Points}} tab. Give each point a name (the placing tool asks for it by that name), put them in the order they should be clicked, and give each a default position. Every position is measured from point 1.

**Use them in formulas.** `p2.x`, `p2.y` and `p2.z` are point 2 seen from point 1; `dist_1_2` is the distance between points 1 and 2. They work in any formula of the family.

**Two solids are made for points.**

- {{ui:Bar between two points}}: a rectangle, a round or a sketched outline running from one point to another, with an offset at each end. The profile stands with its own "up" toward the world's up. On a vertical member it turns toward the axis you choose. {{ui:Roll}} turns it by an angle you type.
- {{ui:Panel through points}}: a plate through 3 or 4 points with a thickness, on the side you choose. When four points are not flat, the panel is made as two triangles along the shorter diagonal.

**Try it before placing.** Under {{ui:Test positions}} type other coordinates, or drag the numbered handles in the preview (they move level with the floor; hold Shift to move up and down). {{ui:Back to defaults}} puts them back.

Two points in the same place are refused. A family with points is saved in a newer file version, which an older build refuses to open and says why.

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
- `loft({{at, {{u, v}, ...}}, ...}, {{x, y, z}, ...}, smooth)`: each section has a place `at` from 0 to 1 along the guide
- A thin form: add `thin` as the last argument of `extrude`, `revolve` (after the angle) or `loft` (after smooth), and draw an open line of 2 points or more. `thin` is a thickness, or `{t = 5, side = "right", ends = "round"}` (Python: a dictionary). `sweep({path}, {{u, v}, ...}, thin)` carries a thin line along a path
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

## Smallest and largest values

A length, angle, number or whole number that you type (no formula and no table) can have a **Smallest** and a **Largest** value: the two boxes under its formula on the {{ui:Parameters}} tab. Either may be left empty. A value outside the range is then refused, in words that give the range: a new size, a pasted or imported size, the width typed on a placed window, a value set on one element. A family without ranges is saved exactly as before. A family with a range needs this version of BimCraft or a newer one to open.

## Check a family

{{ui:Check}}, beside {{ui:Save the family}}, draws the family over every size, every yes / no switch (and a script's choices) that something in the family reads, and, for each number with a range, the smallest value, the largest and seven steps between, one number at a time, and then all at their smallest and all at their largest. Where a number fails at some steps only, the edge of the failing range is found by halving. It lists each failure with the sizes and switch settings it was found under, for example "Width from 250 to 400: "Glass" has no size in one direction. Sizes: 600, 900. With Louvre Yes". Click a line to see that case in the preview. Switches that nothing reads are listed at the end. Nothing is changed or saved.

What counts as a failure: the family cannot be drawn (a formula, a flat solid, an array count, a nested family); a sketch whose relations cannot all hold; an outline that crosses itself; a solid turned inside out by a value (the edge that should be on the right ends up on the left); a cut that leaves nothing; or, built in full, a shape that is empty or not closed.

Most cases are **checked by formula**, which is fast. Up to 40 of them, every size once and round each failure, are also **built in full** as a real shape, and the first line says how many. When there are more cases than the limit (2,000; 600 for a script family), a sample is taken: each size with all switches off, all on and each alone changed, then every pair of switch settings, then the range steps. The report then says it was sampled, and also when the limit was too small to run every size with every setting. A sample can miss a failure. {{ui:Stop}} ends a check early. An assistant can run the same check with the tool `family_check`.

## Saving

{{ui:Save the family}} checks the family, then draws every size of it again and makes every element of it again, as one step you can undo. If a size cannot be drawn with the change (for example a solid would have no width at that size), nothing is saved and the editor says which size.

If someone else saved the same family while your editor was open (in a TeamWork session, or in another window), {{ui:Save the family}} refuses and says so instead of replacing their change with yours. Close the editor, open the family again to see their change, and make yours again.

:::note
The geometry is saved as IFC's own solids: extrusions, revolves, swept disks, and Boolean results. Nothing is turned into a list of triangles, so files stay small and other programs can read the shapes as shapes. Profiles with arcs are saved with arcs in IFC4; IFC2X3 has no arc segments in a profile, so there the arcs are saved as short straight pieces.
:::

See also [Families and their sizes](topic:families).
