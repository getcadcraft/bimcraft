---
title: Move, copy, rotate, mirror, array, align, distribute and pin building elements
summary: Move, copy, turn, scale, mirror and repeat walls, floors, columns, stairs and placed items, line them up or space them evenly, and pin what must not move, on the plan or from a pick in 3D.
section: tasks
order: 157
keywords: move, copy, rotate, turn, scale, resize, scale a floor plan, scale curtain wall, scale ducts and pipes, scale cable tray, scale traced drawing, SCALE, mirror, flip, array, repeat, pin, unpin, lock, align, distribute, line up tags, straighten leaders, spacing, offset, base point, displacement, walls, columns, floors, MOVE, COPY, ROTATE, MIRROR, ARRAY, PIN, UNPIN, ALIGN, DISTRIBUTE, Shift+M, Shift+R, Shift+S, Shift+I
---

## What you'll do

Shift a wall, a column, a floor or a placed library item to a new place, make copies of it, or line several up, without redrawing them.

## Names and keys

The commands are called {{ui:Move}}, {{ui:Copy}}, {{ui:Rotate}}, {{ui:Scale}}, {{ui:Mirror}}, {{ui:Array}}, {{ui:Align}}, {{ui:Distribute}}, {{ui:Pin}} and {{ui:Unpin}}. You can type `MOVE`, `COPY`, `ROTATE`, `MIRROR`, `ARRAY`, `ALIGN`, `DISTRIBUTE`, `PIN`, `UNPIN` and `UNPINALL` in the command line, as in the CadCraft drafting app. They are all in the {{ui:Modify}} menu (next to {{ui:Edit}} in the toolbar; a {{ui:Modify}} menu or tab in the other layouts), and in the docked ribbon's {{ui:Modify}} tab. In BimCraft {{key:M}} is Measure, so Move has its own key, {{key:Shift+M}}; Rotate is {{key:Shift+R}} and Mirror is {{key:Shift+I}} ({{key:R}} alone still turns a placed item and {{key:I}} alone is Insert). Press {{key:Esc}} to step back or stop.

## Move

1. Pick what to move, on the plan or in the 3D view. Walls, floors, columns and placed library items can all go in one pick.
2. Press {{key:Shift+M}} or choose {{ui:Move}}.
3. Click a base point, then a second point. Or, after the base point, type a distance and press {{key:Enter}}: it goes the way the pointer points from the base point. You can also type `dx,dy` (or `@dx,dy`), or `length<angle`.
4. Press {{key:C}} to switch {{ui:Copy}} on: every move then makes copies and stays ready for the next. Press {{key:Esc}} to stop.
Both points can be clicked in the 3D view as well: with Move on, the pointer meets the level's floor height, so a click there is a point of the plan. Hold {{key:Shift}} while you click to pick another element instead. Use a plan, Top, Front or Side view as you like: the points always lie on that level. The pointer snaps there to wall ends and corners, crossings, centers and middles, with the marker and its name beside it. Looking level with the floor (a Front or Side view at the floor's height), a click has no point on the floor: BimCraft says to look from above or use the plan.

### Hold an axis and move up and down in 3D

After the base point, with {{ui:Move}} or {{ui:Copy}}, press an arrow key to hold one axis, in the same colors as the drawing tools: {{key:Right}} holds the red X axis, {{key:Left}} the green Y axis, {{key:Up}} the blue Z axis, which goes up and down. The held axis is drawn through the base point and named beside the pointer. Press the same arrow again, or {{key:Esc}}, to let go.

- Click to take the point of the axis under the pointer, or type a distance and press {{key:Enter}}. On X and Y the distance goes to the side of the base point the pointer is on. On Z it goes up; type a minus to go down.
- When an axis points almost straight at you (Z in a Top view), a click has no point on it: turn the view or type the distance.
- Up and down changes the element's own height setting: a wall's base offset (its top offset too, so it keeps its height), a column's base offset, a drawn floor's height offset, a beam's top offset, a railing's base, a roof plane's eave height, a light or other device's mounting height, and the elevation of equipment and placed library items. A wall takes its doors and windows up with it.
- Stairs, ramps, pipe and duct runs, paving, trees, pictures, grid lines, a column whose base is the ground and a wall held by an attached top or base have no height to change here. They stay where they are and the status line names them.

With no command running, the arrow keys nudge the pick as described below.

### Tracking guides in 3D

While a command picks points in the 3D view, rest the pointer for a moment on a snap point such as a wall end. It is remembered and gets a small cross. When the pointer then comes level with it along X or Y, a dashed line shows, the point lands on it and the distance along it is shown. This works for {{ui:Move}}, {{ui:Copy}}, {{ui:Rotate}}, {{ui:Scale}}, {{ui:Mirror}} and {{ui:Array}}. Hold {{key:Shift}} to ignore the guides, rest on a remembered point again to drop it, or switch {{ui:Tracking}} off in the plan's bar.

A wall takes its doors and windows with it. A drawn floor takes its openings. Rooms, floors and ceilings that follow the walls are brought up to date. Walls that joined the moved wall stay where they are.

Each move is one change: one {{key:Mod+Z}} undoes it, and it travels to everyone in a TeamWork session. Copy works for walls (with their doors and windows), floors, columns, stairs, ramps, railings, roof planes, lights and other devices that are not on a wall, paving and placed library items. A background picture is not copied.

## Nudge with the arrow keys

To move what is picked a small, exact distance, press an arrow key. There is no need to start {{ui:Move}}.

- One press moves by the step: 10 mm to start. Change it in {{ui:Settings}}, {{ui:BimCraft}}, {{ui:Arrow keys}}. Hold {{key:Shift}} to move ten times as far.
- On the plan the arrows follow the screen, on a turned plan too. In the 3D view they move along the ground, along the level's two axes nearest to the way you are looking. In Split, the view you clicked last decides.
- Presses that follow each other quickly are one step for {{key:Mod+Z}}.
- Walls take their doors and windows, and joined walls follow as with {{ui:Move}}. A wall joined at its ends moves only square to itself: an arrow that points along it changes nothing and the status line says so.
- Pinned elements, and elements of another (linked) model, stay where they are; the status line names them.
- The arrows keep their own job in a text box, list, menu or dialog. On a sheet they still move the placed view or note you picked there.

## Rotate

1. Pick what to turn, then press {{key:Shift+R}} or choose {{ui:Rotate}}.
2. Click the center of the turn.
3. Either type an angle in degrees and press {{key:Enter}} (a plus angle turns counterclockwise, a minus one clockwise), or click a reference direction and then the new direction. The turn follows the pointer in 15° steps; hold {{key:Shift}} for any angle. The bar also has an {{ui:Angle}} box and a {{ui:Rotate}} button.
4. Press {{key:C}} (or {{ui:Copy}} in the bar) to leave the originals where they are and turn a copy.

A wall takes its doors and windows round with it. A wall outside the pick that ends on an end of a turned wall follows that end, so a room stays closed. Columns and stairs turn with the pick; a library item goes round the center and turns by the same angle. The snaps are the ones Move uses. In the 3D view the center, the reference direction and the new direction are clicked on the level's floor the same way, with the same 15° steps and {{key:Shift}} for any angle, and the picked elements are shown turned as outlines while the pointer moves. It is one step in **Changes**.

## Scale

{{ui:Scale}} makes what is picked larger or smaller about a base point. Pick the elements (here or in 3D), click the base point (it stays where it is), then either click a reference point and then where that length should end, or type a factor such as 2, 0.5 or 50% and press {{key:Enter}}. With the reference point set, a typed length is the new length of the reference. The factor under the pointer shows while you move it. {{key:C}} makes copies instead. The key is {{key:Shift+S}}. In the 3D view the base point and the other points are clicked on the level plane, with the same snaps as Move and Rotate.

Walls, drawn floors, columns, beams, stairs and the other elements go to their scaled places; a wall's doors and windows stay at the same share of its length. A pinned element is not scaled. A factor of 0 or less, or 1, is refused with the reason. The whole change is one step for {{ui:Undo}}. The command word is SCALE.

### What is drawn with the plan

Pick these with the elements and they are scaled too:

- **Notes, dimensions, spot levels and marks**. A note moves. A dimension reads the new length, and its line moves as far out again. A mark stays beside its element.
- **Room and area tags** stay on their rooms. A room whose walls are all scaled keeps its number, name and tag.
- **Drafting** lines, arcs, circles, splines, hatches, masking regions and insulation lines. A detail piece moves and keeps its size; hatch spacing and insulation width stay.
- **Pictures and PDF pages** placed on the plan grow or shrink about the base point. In the Scale tool, click a picture to pick it, or {{key:Shift}}+click to add it.
- **Room separators, reference planes, model lines and grid lines**.
- **Curtain walls** drawn along a line. The base line is scaled and the panels and mullions are made again; the height stays. A grid set out every so much keeps that spacing, so a longer wall gets more panels. Grid lines placed one by one keep their share of the length. A curtain wall laid on a face is left as it is and named.
- **Duct and pipe runs**, and cable trays and conduits. Their points are scaled, their heights and sizes stay, and the fittings are made again, so joints stay joined. Valves keep their share of their leg. When only some runs are picked, the joined end of a run that was not picked follows. An end fixed to a piece of equipment stays on it, and the equipment moves to its scaled place when it is picked too, keeping its size. A scale that would leave a leg too short for its fittings is refused with the reason.
- **Traced drawings** kept under a plan, when the whole floor plan of their level is scaled.

{{key:Shift}}+click in the Scale tool, before the base point, adds or removes one thing at a time. For a **whole floor plan**, choose Select all ({{key:Ctrl+A}}), then Scale: everything the 3D view shows is scaled in one step, with the notes and drafting of its levels. Select all takes every level that is showing, so show only the level you mean first. What cannot be scaled is left as it is and named at the bottom: a linked model, a curtain wall laid on a face, a locked or upright picture, 3D model text.

With {{ui:Copy}} on, the elements, curtain walls, runs, notes, dimensions and drafting are copied. Tags, pictures, traced drawings, grid lines and equipment are not, and they are named. A copied run whose copy would join a run already there is not made, and it is named too.

### Sizes and text

Wall thickness and the sizes of doors, windows, columns and beams do not change unless {{ui:Scale sizes too}} is ticked. With it, each wall takes a new wall type whose layers are scaled, doors and windows grow in width and height (never taller than their wall), column and beam sections are scaled, ducts and cable trays grow in width and height, and curtain walls scale their spacing along the wall, their mullion sections and their panel thickness. Library items, library doors and windows, steel sections, pipes and conduits keep their own size. Level heights do not change.

{{ui:Scale text height}} makes the text of the scaled notes larger or smaller by the same factor. It is off to begin with, so notes stay as easy to read as before.

An assistant can do the same with the elements_scale tool: GlobalIds or a whole level, base point, factor, sizes too, text height, copy and dry run.

## Mirror

1. Pick what to mirror, then press {{key:Shift+I}} or choose {{ui:Mirror}}.
2. Click two points: they make the mirror line. Or hold {{key:Alt}} and click a wall to mirror about that wall's center line.
3. {{ui:Copy}} is on, so the originals stay and the mirror image is added. Press {{key:C}} before the second click to mirror the originals themselves.

In the 3D view the two points are clicked on the level's floor and snap as Move's do. The mirror line is drawn on the floor and the mirrored outlines are shown before the second click. {{key:Alt}}+click a wall is for the plan.

A mirrored wall keeps its outside outside: its exterior side, a left or right location line and a curve swap sides, so the layers of an exterior wall stay in the right order. Doors and windows come with it, swing to the mirrored face and keep their hinge end. A stair goes up the mirrored way (its turn and its railing side swap), and a curved ramp turns the other way.

Some things cannot be mirrored correctly yet: placed library items, background pictures, and walls with an edited profile, an attached top or a slant. BimCraft says which one it is and changes nothing; take it out of the pick and try again.

## Array

Pick what to repeat and choose {{ui:Array}}. The copies are plain copies: they are not linked to each other.

- **Row**: set {{ui:Count}} (how many in all, the original included) and the spacing. Click a base point and a second point to give the spacing, or type it in {{ui:Spacing}} (`1000`, `dx,dy` or `length<angle`) and press {{ui:Apply}}. With {{ui:Fit}} on, the distance you give is the whole run: the last copy lands there and the rest are spaced evenly between.
- **Round a center**: set {{ui:Count}} and {{ui:Fill angle}} (360 goes all the way round), then click the center. Each copy is turned with the center.

In the 3D view the base point, the second point and the center are clicked on the level's floor and snap as Move's do, and the outlines of the copies are shown before the last click.

The whole array is one step in **Changes**.

## Pin and unpin

{{ui:Pin}} fixes what is picked in place. A pinned element cannot be moved, turned, mirrored, trimmed, split, stretched by a joined wall's edit, or deleted until you {{ui:Unpin}} it. Trying says, for example, "Wall is pinned. Unpin it first." A pinned wall, column, beam or floor also keeps its heights: its base offset, top level, top offset and height (a floor's height offset), and the shape of a wall's top and base, cannot be changed in {{ui:Properties}}, by a grip in a section or elevation, or by an assistant. The refusal names the element and the property, for example "Wall W-12 is pinned: its top offset was not changed. Unpin it first.", and has an {{ui:Unpin}} button right in the message. When several walls are changed together, the pinned ones are left as they are, the others change, and the message says how many were left. A pinned element can still be copied, and its type, materials, name and other properties can still be changed. A level that is raised or lowered still carries a pinned element with it, because the level changes and the element's own offsets do not.

Pin works on anything you can pick, including elements another program drew. A small pin mark shows on a picked element that is pinned, and {{ui:Properties}} has a {{ui:Pinned}} tick box. {{ui:Unpin all}} in the {{ui:Modify}} menu frees every pinned element at once. The pin is kept in the file, so it is still there after you save and open it again.

## Align

Pick two or more elements, choose {{ui:Align}}, then a side (left, center, right, top, middle or bottom) and what to align to: the picked set, the first picked, the last picked, or a point you click. Press {{ui:Align}} in the bar.

## Distribute

Pick three or more elements, choose {{ui:Distribute}}, then a direction (across or down) and the spacing: equal gaps between them or equal centers. The two at the ends stay where they are.

### Tags too

{{ui:Align}} and {{ui:Distribute}} work on room tags, area tags, door, window and wall marks and text notes as well. Pick them with {{key:Ctrl}} or {{key:Shift}} click (click again to let one go), then use the same commands. The edges and middles are those of the tags as drawn at the view's scale, and left, right, top and bottom are those of the screen, on a turned plan too. Tags and elements picked together move in one step. See [Line up tags and straighten leaders](topic:room-and-area-tags#line-up-tags-and-straighten-leaders).

Walls that Align or Distribute moves keep their joins, as with Move: a wall joined to a moved wall slides its end along its own line to stay joined, partitions butting into it come with it, and two joined walls that are both moved keep their corner where their new lines meet. Rooms stay closed. It is one step in **Changes**.
