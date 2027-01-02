---
title: Dimensions and notes on the plan
summary: Dimension between any two points, in a chain or around an angle, put a spot level on the plan, and write text with an arrow. Each one remembers what it was picked on and follows it when that moves.
section: tasks
order: 28
keywords: add a point, remove a point, dimension point, witness line, split a dimension, dimension, dimension between two points, aligned dimension, horizontal dimension, vertical dimension, chain, chained dimension, continuous dimension, dimension this wall, angle, angular dimension, spot level, spot height, level mark, text, note, leader, arrow, annotate, dim, dimchain, dimangle, spot, text, leader, note frame, frame, box, pill, insert field, field code, autotext, grid line, column centre, window edge, door edge, wall face, column center, move a door by distance, move a window by distance, distance to wall end, distance between windows, units of one object, units per element
---

## What you'll do

Put the figures a builder needs on a floor plan: the distance from a wall face to a window edge, from a grid line to a column center, a whole wall's openings in one row, the angle of a slanted wall, the height of a floor, a note with an arrow to what it is about. They are all in {{ui:Annotate}} (the {{ui:Annotate}} menu of the toolbar, the {{ui:Annotate}} tab of the docked ribbon, the {{ui:Annotate}} menu or tab of the other layouts). Turn on {{ui:Draw}} and open a floor plan first.

## They follow what they were picked on

Each end of a dimension remembers what it was picked on: a wall face, center line or end, a door or window edge or center, a column center or corner, a grid line, the crossing of two grid lines, or a free point. Move, turn or mirror the wall, window or column and the dimension follows and its figure changes. If you delete what an end was picked on, that end stays where it was and becomes a free point, and the dimension is kept. A dimension only reads the model: changing one never moves a wall, and a pinned element is never touched by one.

They are drawn on floor plans, ceiling plans and callouts, saved in the file and in the IFC export, printed on sheets and written to DWG and DXF. Text, figures and arrows are sized on paper, like every other annotation: see [Draw at full size, annotate by scale](topic:annotation-sizes). Each one is one undo step.

## The figures on the walls of the plan

A plain rectangle of walls shows no dimensions. Click one wall and its length and the distance to the nearest parallel wall on each side show; click a figure and type a new value, {{key:Enter}} sets it exactly (one undo step). They go away when you select something else. To have every wall's length on the plan all the time, open {{ui:Settings}}, {{ui:BimCraft}}, {{ui:Walls}} and choose {{ui:On every wall}} under {{ui:Dimensions on the plan}} (the {{ui:Dimensions}} button of the plan bar turns them on for the moment). Printing and the PDF of the plan are as shown, so turn them on first when you want wall lengths on paper; sheets always carry them. Dimensions you put on with the commands below are always kept.

In the lab: click one door or window and the figures of its place in the wall show: the distance to each end of the wall and to the next door, window or opening on each side. Where another wall crosses or butts into its wall nearer than those, the figure on that side runs to that wall's face instead. Ticks mark the edges of the opening, and on a curved wall the distances are measured along the curve. Click a figure, type the distance and press {{key:Enter}}: the door or window moves there (one undo step). Zero is allowed; a distance that would take it past the end of the wall or into another opening is refused ("It doesn't fit in that wall.") and nothing moves. A distance too short to draw at the current zoom shows no figure: zoom in, or use {{ui:From the start}} and {{ui:From the end}} in {{ui:Properties}}. A wall that crosses the host wall is measured to, but does not stop a typed distance: only the ends of the wall and other openings refuse it, so check the figures after the move. To hide these figures on plans, use the {{ui:Click-and-type dimensions}} button of the plan bar and untick {{ui:Floor plans}}.

## Dimension: between any two points

1. Choose {{ui:Dimension}} (type `DIM`). Pick the direction in the bar: {{ui:Aligned}}, {{ui:Horizontal}} or {{ui:Vertical}}, and what to measure to ({{ui:Nearest}} takes the wall face nearest the pointer; or fix the finish face, core face or center line).
2. Click the first point and the second. The pointer names what it is on: wall end, wall face, door edge, window center, column corner, grid line, free point.
3. Click where the dimension line goes.

{{ui:Horizontal}} and {{ui:Vertical}} measure along the project's X and Y, also in a [turned plan view](topic:views-and-sheets); the text always reads from the bottom or the right.

## Both faces of a layered wall

A wall made of layers (cladding, a structural core, a lining) has more faces than the two you see. While you pick a point with {{ui:Dimension}} or {{ui:Chained dimension}}, or an end of a {{ui:Reference dimension}}, put the pointer on the wall and press {{key:Tab}}: it steps through the faces of that wall, from the outside to the inside: the outside finish face, any layer face in between, the core face on the outside, the core face on the inside, the inside finish face, then the wall's center line and the core center line. {{key:Shift+Tab}} goes back. The face it is on is drawn along the whole wall, named at the pointer ("Core face: interior"), and the status line says which one it is ("face 3 of 6"). Click to take it.

To measure the structural core, pick the exterior core face with the first click and the interior core face with the second: a 100 mm frame reads 100, whatever the cladding and lining add. Without {{key:Tab}} nothing changes: the pointer still takes the face nearest to it, or the one fixed in {{ui:Measure to}}.

Each end keeps the wall and the face it was picked on (not a spot on the screen), like every other end, so the dimension follows when the wall moves or its type changes thickness: make the frame 140 mm in {{ui:Wall assemblies}} and the figure reads 140. A layer face names a boundary by its place in the type; if you later change the type so that boundary no longer exists, the dimension shows no number until you rebind it or undo. In a section or elevation the faces are not offered yet: these tools work on floor plans, ceiling plans and callouts.

## Chained dimension

Choose {{ui:Chained dimension}} (`DIMCHAIN`), click point after point along one direction, press {{key:Enter}} or double-click to end the row, then click where the line goes. It is one dimension line with every part its own figure; tick {{ui:Overall line}} for a second line with the whole length.

## Dimension this wall

Choose {{ui:Dimension this wall}} (`DIMWALL`), click a wall, then click on the side of it where the chain goes. You get the wall's ends and the edges of each door and window in it as one chain on the face on that side, and a second line with its overall length. It works for interior walls and walls at an angle: the chain runs along the wall.

## Angular dimension

Choose {{ui:Angular dimension}} (`DIMANGLE`), click two walls, then click inside the angle you want: the figure is in degrees and follows the walls when they turn. Click away from walls to dimension three points instead (the corner, then a point on each side).

## Spot level

Choose {{ui:Spot level}} (`SPOT`) and click a point. The mark reads the floor height of the level the plan is on plus the {{ui:Offset}} you typed in the bar, from the project's zero or from the level ({{ui:Read from}}), with any text before and after it, in the project's units: metric reads +2.700, ±0.000, -0.150 in meters. Put on an element with [units of its own](topic:plan-dimensions#units-of-one-object), it reads in those. Change any of it later in {{ui:Properties}}. (A spot level that reads the height of a stair landing or the ground is not built, and none can be put in an elevation or a section yet.)

## Units of one object

An element can have units of its own, such as a wall, a door or window, a room, a floor, a ceiling, a roof, a column, a beam, a placed object, a pipe run, or a sweep or ceiling cove (click it in the 3D view). Pick it and choose from the {{ui:Units}} list in {{ui:Properties}}: {{ui:Drawing units}} (the default), Feet and inches, Inches, Decimal feet, Millimeters, Centimeters or Meters. Pick several to set them together. One element can then always read in feet and inches and another in centimeters: the lengths written about each use its units, with the unit after the figure when it is not the drawing's (600 cm, 20'-1"). That is its {{ui:Properties}} (where you also type in those units; a number without a unit in a spreadsheet you import is still in the drawing's), its tags and marks, the dimensions that measure it on plans and in elevations and sections, the spot levels put on it, the schedules with their CSV files and sheets, the sizes in the specification, the names of the wall and foundation items handed to TakeoffCraft, and the text the plan writes to PDF, DXF and DWG. The choice is saved in the IFC file with the element (property set CadCraft_ObjectUnits). The model stays in millimeters. Copies of the element keep its units (not those of a niche, of an opening without a door or window, or of a library item pasted into another model or after the original is deleted), and so do the pieces of a wall you split or divide; each instance of a group keeps its own; the rooms of a copied level are found anew and follow the drawing.

A figure about more than one thing is written like this:

- A dimension between a door or window and the wall that holds it uses the door's or window's units.
- In a dimension, a door or window with no units of its own counts as part of its wall, except for its own width: along a wall in centimeters the dimensions read centimeters, and the widths of such doors and windows stay in the drawing's.
- A dimension between two different elements uses their units when both have the same ones, else the drawing's. An end on a grid line or a free point gives the drawing's units.
- A dimension you place in an elevation or a section is not tied to an element. BimCraft looks at what its ends lie on; where that is not clear it is in the drawing's units. See [the units of a dimension in an elevation](topic:edit-in-elevations#the-units-of-a-dimension-in-an-elevation).
- A spot level uses the units of the wall, door, window, column or other element it was put on (a door or window with none of its own, its wall's). On a grid line or a free point it uses the drawing's. Every metric spot level reads in meters, so in a metric drawing an element in another metric unit changes nothing.
- A dimension or spot level given units of its own (below) keeps them.
- A schedule line or total about several elements, and the length in the title of an unrolled view of walls, uses their units when all have the same ones, else the drawing's. Schedules that gather alike elements into one row (walls by type, the layers of each type, roof types, trim sweeps, furniture, equipment, structural members, pipes and ducts) give elements in different units rows of their own. So a type with walls in two units has two rows for each layer in **Layers: area and volume**, each with its own count, area and volume. The takeoff data schedule of wall types keeps one row per type: its figures, the size of the brick or block too, are in the units of the type's walls when all have the same ones, else the drawing's.

Choosing a unit that nothing else on the drawing shows asks first, as for one dimension, and {{ui:Unify units}} takes every element and dimension back to one unit in one undo step.

These stay in the drawing's units: areas, volumes, angles, slopes and counts; types where you make and choose them, their drawn build-ups on sheets, and the profiles of sweeps; nominal pipe and duct sizes; grid dimensions; the level marks, the heights between levels and the building's width that elevations and sections write themselves (they measure levels or the whole building, not one element); the stock lengths of a lumber or purchase list; the number cells of an XLSX file (in a feet-and-inches drawing length cells are text, so there they show as on screen); the figures shown while you draw or drag; and the fields of the tools themselves.

## Units on one dimension

By default every dimension shows the drawing's units. To show one in other units, pick it (a {{ui:Dimension}}, {{ui:Chained dimension}}, {{ui:Spot level}}, or a wall's own dimension) and choose from the {{ui:Units}} list in {{ui:Properties}}: {{ui:Drawing units}} (the default), Feet and inches, Inches, Decimal feet, Millimeters, Centimeters or Meters. A dimension in other units than the drawing always prints its unit (for example 600 cm or 20'-1"), so nobody misreads a mixed sheet. The model stays in millimeters and the scale does not change. The choice is saved with the dimension, in the IFC file.

When a change would make the drawing show a second unit, BimCraft asks {{ui:Use more than one unit on this drawing?}} with three answers:

- **Use <unit> for all N dimensions**: every dimension takes that unit, and the drawing's units ({{ui:Entry units}}) switch to it so the view's own wall dimensions follow.
- {{ui:Yes, mix units}}: keep the mix. It is not asked again until you open the file again.
- {{ui:Leave it as it was}}: the change is not made.

While a drawing mixes units, {{ui:Properties}} says "This drawing shows dimensions in N units" and lists them, with a unit list and {{ui:Unify units}}. {{ui:Unify units}} takes every per-dimension {{ui:Units}} setting off in one undo step (a dimension's {{ui:Second unit}} stays), so all dimensions show the drawing's units again (or the unit you picked in that list, which also becomes the drawing's {{ui:Entry units}}).

## A second unit in brackets

For drawings read in both systems, a dimension can write a second unit after the first: 12'-6" [381 cm]. Pick a dimension (a {{ui:Dimension}}, {{ui:Chained dimension}}, {{ui:Spot level}}, or a wall's own dimension) and use the lists in {{ui:Properties}}:

- {{ui:Second unit, whole drawing}}: every dimension you have put on a plan or drafting view, every one you add there, and the figures BimCraft writes itself (below) show this unit in brackets. It is saved in the IFC file.
- {{ui:Second unit}}: this dimension only. {{ui:As the drawing}} (the default), {{ui:None}}, or a unit of its own.

These figures follow {{ui:Second unit, whole drawing}} and have no choice of their own:

- on a plan, the dimensions of the walls ({{ui:Dimensions}} on) and of the grid;
- in elevations and sections, the dimensions you place there, the width of the building, the heights between levels and the level marks, and the width and height in a room's interior elevations;
- the figures you click and type on a picked wall, door, window or grid line, in elevations, sections and the 3D view too. The field opens on the first unit alone, and what you type is read in that unit.

The list is in the {{ui:Properties}} of a dimension you have put on. On a drawing that has none, put one on, choose the unit, and delete the dimension if you do not need it: the choice stays. Tags, flood level lines, the stations of an unrolled elevation, and the lengths shown while you draw or place something keep one unit.

A second unit that is the same as the dimension's own is not written twice. On an element with units of its own (above), a second unit that is the drawing's own is not written either. A spot level writes any metric second unit in meters, and one that already reads in meters, centimeters or millimeters shows no metric second unit. Where both do not fit between the extension lines, the view, its PDF and the sheets show the first unit alone. A dimension you have put on a plan or drafting view still writes both on a sheet, and in a plan printed through a pen table. On a view with no scale of its own, zoom in to see both on screen. On a sheet, and in a DWG or DXF file, a level mark has its second unit on a line of its own under the first; one with [a head of your own](topic:grids-and-columns#your-own-grid-level-and-section-heads) writes the first unit alone there. In a DWG or DXF file each dimension carries its whole text, the second unit included even where the view leaves it out. At true size, a dimension with a second unit takes a copy of the Standard dimension style with alternate units turned on (for centimeters, Standard-alt-cm); a spot level is written as text.

Elements with units of their own (above) count in that line and in the question, as far as the dimensions and spot levels on plans show them. Dimensions placed in elevations and sections are not counted. While there are such elements, the first answer reads **Use <unit> for everything**, and it and {{ui:Unify units}} also take the elements' units off, in the same undo step.

## Text and leader

{{ui:Text}} (`TEXT`): click where the text starts and write it in the box; a new line starts a new line. {{ui:Leader}} (`LEADER`): click what the arrow points at, then where the text starts, then write it. Edit the words, turn the text, or take the arrow off in {{ui:Properties}}.

## A frame and fields in a note

Pick a note with {{ui:Select}}; both choices are in {{ui:Properties}}.

- {{ui:Frame}} draws a box, circle, hexagon or pill round the text. It starts as {{ui:None}}.
- {{ui:Insert field}} puts a field code into the text where the caret is. A code is replaced on the drawing by a value read from the element the note's arrow points at.

| Code | What it shows | Filled from |
|---|---|---|
| `{name}`, `{type}`, `{mark}`, `{level}` | the element's name, type, mark and level | doors, windows, walls, columns |
| `{width}` | the width | doors, windows, columns |
| `{height}` | the height | doors, windows, walls, columns |
| `{thickness}` | the thickness | walls |
| `{p:Pset.Name}` | a property: put the property set's name, a dot and the property's name. Type this one yourself. | an element that has the property |

For example, to label a door:

1. Choose {{ui:Leader}}, click the door, then click where the text should start.
2. Write `Door {mark} – {width}` and confirm. The plan shows the door's mark and width.
3. Change the door's width: the note changes with it.

Lengths are written in the drawing's units. A dash stands for a field that has no value, a code that is not known, or a note that points at nothing. The text you typed, codes and all, is what is kept; the filled text is what is drawn, put on sheets and written to PDF, DXF and DWG. A note pointing into a linked model is not filled yet. Long text makes the frame grow; try a very long value on your sheet before you send it.

## Ends: ticks, arrows or dots

Every dimension of a project ends the same way, set by its [drawing standard](topic:drawing-standard): a tick, a filled or open arrow, or a dot, with a size on paper.

## Change one

Click it with {{ui:Select}}. {{ui:Properties}} shows the figure, the line offset, the direction and what each end is on. Drag the round grip on the line to move a dimension line or an angle's arc; the square grips move text, the arrow's tip, a spot level's point, or a dimension's measured point (see below). {{key:Delete}} removes it.

### Add or remove a point

A {{ui:Dimension}} or {{ui:Chained dimension}} you have put on can gain points and lose them. Pick it with {{ui:Select}}, then:

- **Add**: right-click it and choose {{ui:Add point to dimension}} (the same command is in the command search, and {{ui:Add point}} is a button in {{ui:Properties}}). Click what to measure to. The pointer picks up the same things as the {{ui:Dimension}} tool: wall ends and faces ({{key:Tab}} steps through the faces), door and window edges, columns, grid lines, or a free point. A preview shows the figures you will get. Each click adds one point; press {{key:Enter}} or {{key:Esc}} when you are done. A single dimension that gains a point becomes a chain. Turn on {{ui:Overall line}} in {{ui:Properties}} if you want the whole length too.
- **Remove**: right-click and choose {{ui:Remove point from dimension}}, then click the witness line (the short line from the measured point to the dimension line) of the point to take out. It stays on until {{key:Enter}}, {{key:Esc}} or two points are left. A chain of two points is a single dimension again.
- **Move a point**: drag the square grip on a measured point onto another wall face, edge or line. Dropped on empty space it goes back. Dropped on another point of the same dimension it is removed.
- {{ui:Properties}} lists every point in order along the line, with what it is tied to and a button to remove it.

The dimension line stays where it is on the plan. An added or moved point stays tied to what you clicked, so it follows that element when it moves. Each change is one undo step.

BimCraft refuses, and says why: a second point at the same place along the line (within 1 mm), a 65th point, and removing a point when only two are left (delete the dimension instead). If you take out or move an end point of an {{ui:Aligned}} dimension, the line keeps its direction: it goes on following the two points that set it, even though one of them is no longer measured. Choosing another {{ui:Direction}} drops that.

## Not built

Dimension fonts, radius and arc-length dimensions (they need an arc to measure and a place to put the figure; the plan has no arc element but the curved wall), and editing a figure to move the walls (use {{ui:Reference dimension}} for that: see [Wall assemblies and reference dimensions](topic:wall-assemblies)). The older {{ui:Reference dimension}} tool still works and old files read as before. It is also the one that measures to a grid line, a column, a door or window or a wall end, locks a distance and makes a chain of spaces equal (EQ): see [Make and change walls](topic:wall-tools#lock-a-dimension-to-a-grid-line-column-door-or-window).
