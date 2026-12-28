---
title: Draw walls
summary: Draw walls on the plan of a level by clicking their corners or typing lengths; corners join by themselves, and the walls are saved as IFC.
section: tasks
order: 16
keywords: stacked wall, stacked walls, stack, unstack, stacked wall type, step, plinth, tracking, object snap tracking, otrack, f11, curved, arc, location line, justification, wall, walls, draw, plan, floor plan, room, corner, join, wall type, 2x6, 2x4, cmu, concrete, height, level, levels, storey, typed length, ortho, snap
---

## What you'll do

Draw the walls of a building on a plan of each level. Click where a wall starts and then each corner; BimCraft joins the corners for you, gives each wall its layers (siding, sheathing, studs, drywall …) and runs it up to the level above. The 3D view shows the walls as you go.

## Open the plan

1. Start a new building ([Start a new building](topic:start-a-new-building)) or open an IFC model.
2. Click {{ui:Draw}} in the toolbar. A new building opens with it on already.
3. The plan of a level shows on the left and the 3D view on the right. Pick the level in the list at the top of the plan, or with the round button beside it in the **Levels** panel.
4. {{ui:Plan}}, {{ui:Split}} and {{ui:3D}} are tools in the {{ui:View}} row of the toolbar (the commands PLAN, SPLIT and the keys work as before). Use {{ui:Plan}} for the plan alone, {{ui:Split}} for both, {{ui:3D}} to close the plan. When the window is narrow (or the interface size large), {{ui:Split}} puts the plan above the 3D view instead of beside it.

The plan cuts the level 4'-0" (1200 mm) above its floor, as a floor plan does. Scroll to zoom, drag with the middle or right button (or hold {{key:Space}} and drag) to pan; with {{ui:Select}} on, a plain drag pans too. {{key:F}} with the pointer over the plan fits it.

## Draw a room

1. Click {{ui:Wall}} (or press {{key:W}}).
2. Choose the wall type in the first list, for example **Exterior 2×6** or **Interior 2×4**.
3. Choose its height: **Up to the level above** (the wall follows if that level moves), **Up to** a level further up for a wall that runs through several levels (a stair hall, a double-height room, a tall gable), or **Fixed height** and type it. A wall like that belongs to the level you drew it on; the plans of the levels it passes show it lighter, the rooms there close against it, and you can click doors and windows into it from those plans (a door stands on that level's floor). To move or reshape the wall itself, go to the level it starts on.

   Pick the wall on its own level and use **Show on levels** in Properties to choose which plans show it: **Every level it passes** (the default), **Home level only**, or **Chosen levels** with a tick for each level it passes. **Drawn there as** sets the look on those plans: **Lighter** (the default), **Cut** (drawn like that level's own walls, with its fills and pens; you can click it there, but moving or reshaping it is refused until you go to its own level, and Properties has a button for that) or **Outline only**. A wall type made in the type editor can carry the same two choices; a wall follows its type until you change its own value (**By type**). The 3D view does not change. Columns and stairs have the same choice: see [Grids and columns](topic:grids-and-columns) and [Stairs and railings](topic:stairs-and-railings). Pick walls, columns and stairs together and one choice sets all of them, in one Undo step. Walls whose top is attached to a roof have not been tried.
4. Click where the first wall starts.
5. Click each corner. Every click makes a wall; the next one starts where it ended. The length and angle show beside the pointer.
6. Click the first point again to close the room. The status line says how many walls the room has, and in centerline mode every wall gets its outside layer on the outside of the room.
7. Press {{key:Esc}} (or right-click, or double-click) to stop without closing.

The corners join by themselves: two walls meet at a miter, a wall that ends on another one stops at its face (a T), and three or more walls at one point share the corner. Walls that cross are left as they are.

A whole room at once: open {{ui:Shapes}} for a rectangle, a rotated rectangle, a polygon, arcs, walls on picked lines or round an outline (see [Wall shapes, split, offset, stretch and lock](topic:wall-tools)).

## Choose the drawing reference

Choose **Centerline**, **Inside face** or **Outside face** before the first click. With a face selected, your clicks and typed lengths describe that face; BimCraft offsets the wall centerline by half the total thickness and joins consecutive corners. Choose **Outside on left** or **Outside on right** relative to the direction you draw. For a closed outline drawn counterclockwise, the outside is on the right; clockwise, on the left. With **Inside face** the wall's body goes to the outside side of your line; with **Outside face**, to the other side. Face drawing keeps your chosen outside side when you close the loop. On the centerline, walls that do not close a room take the outside side you chose; closing a room sets every wall's outside to the outside of the room by itself, whichever way you drew it.

Changing the wall type, reference or outside side ends the current chain. Near a reversing corner, long miters are capped by leaving square ends.

While you draw, the preview is the wall that will be built: it follows the reference line, the outside side and the {{ui:Offset}} of the Wall row. A thin dash-dot line in the preview is the location line. It runs through the points you click (moved sideways by the Offset, on straight walls).

While drawing, an endpoint across empty space can align horizontally or vertically with a wall endpoint or an earlier corner. A dashed guide joins that point to the snapped pointer. Shift keeps the drawing direction square; alignment then stops along that direction. Nearby endpoints, midpoints and wall intersections keep priority over distant alignment.

## Track from a corner

Turn on {{ui:Tracking}} (the target button in the plan's {{ui:View}} row, or {{key:F11}} with the pointer over the plan) to line points up with corners you have rested on, without drawing helper lines. It works in {{ui:Wall}}, the drafting tools ({{ui:Line}}, {{ui:Polyline}}, {{ui:Rectangle}}, {{ui:Hatch region}}) and the other tools that snap on the plan.

1. Start a tool, then rest the pointer on a wall end, a face corner, a middle or a grid crossing for half a second, without clicking. A small cross marks it: it is acquired. Rest on it again to drop it.
2. Move straight away from it, across or up and down. A dotted line runs through it and the pointer, and the label adds `Track: 1200 < 0°`. Click, or type a length and press {{key:Enter}}: the length is measured along the dotted line from the acquired point.
3. Acquire a second point and move to where a line through one meets a line through the other (or a line from the last point you clicked): the pointer snaps to that crossing.

The same tracking works when you drag a grip. Pick a wall and hold an end handle (or the middle handle), rest the pointer on another wall's end or corner until its cross shows, then move: the dotted line runs through it and the end you hold lands exactly on that line, or on the crossing of two lines (the line up from the wall's other end counts). Letting go keeps the move as one undo step and drops the acquired points; {{key:Shift}} drags free; with {{ui:Tracking}} off nothing changes. A grid line's end handles track the same way.

Up to seven points are kept until you change tools. {{key:Shift}} keeps the direction square from the last point instead. The switch is remembered in this browser.

## Location line

With **Reference** on **Outside face** or **Inside face**, the wall keeps that face as its location line. Later, if the wall gets thicker or its outside is flipped, that face stays where it is and the wall grows or flips around it. A straight wall that meets it at a corner follows, so the corner still closes. You can change the location line afterwards in **Properties**: see [Change a wall, door or window](topic:change-a-wall-or-door).

The docked and toolbox layouts also offer the three core lines (core center, exterior core face and interior core face) for a type with a core. A curved wall drawn by a core line runs through your three points on that line; choose the line there, then switch to the standard layout, which draws curved walls.

## Draw a curved wall

1. Click {{ui:Wall}}, then choose **Curved** in the **Shape** list of the options row.
2. Click where the wall starts, then where it ends.
3. Click a point on its arc. Or type the arc height and press {{key:Enter}}.
4. The chain goes on from the end of the wall. Press {{key:Esc}} to end it.

For a ring, an oval or a smooth run through points, use **Circle**, **Ellipse** or **Curve through points**: see [Wall shapes](topic:wall-tools).

A curved wall joins the walls at its ends (corners and T joins work), makes rooms, and holds doors and windows along its arc. They stay straight units, square to the wall at their middle, and their distance is measured along the arc. A wall can turn at most three quarters of a circle. It snaps to its ends and to the middle of its arc.

Not built yet for curved walls: {{ui:Trim / extend}} and {{ui:Corner}}, framing, automatic plan dimensions and snapping along the arc. See [What is not built yet](topic:not-built-yet).

## Stacked walls

A stacked wall is two or more wall types, one above another on a shared line, drawn in one go: a thick base under a thinner wall, or a masonry plinth under a framed upper wall.

1. Click {{ui:Wall}}, then choose **Stacked wall types…** in the **Stacked wall** list of the options row.
2. Name the type, choose how the steps line up (**Center line**, **Outside face** or **Inside face**) and give each step its wall type and height, lowest first. Leave the top step's height empty and it takes the rest up to the wall's top (the level above, or your fixed height). **Add a step on top** adds one; a stack has two to twelve. {{ui:Save}} keeps the type in the project and in the IFC file, and chooses it.
3. Draw as you draw any wall. Each step is an ordinary wall with its own type, base offset and height, so quantities and schedules count it under its wall type. The line you draw is the lowest wall's.

Pick any step and **Properties** shows the stack it belongs to.

- Moving, dragging an end, {{key:Delete}}, copying and mirroring act on the whole stack, in one step that {{ui:Undo}} takes back.
- A base offset or a top changes the whole stack. The heights of the lower steps come from the stack type: edit the type, or choose another in **Properties**. Saving a type changes every placed stack of that type.
- Walls that meet join step to step: lowest with lowest, the next with the next. A wall that is not stacked joins the lowest step.
- A door or window goes into the step that holds it (its sill is still measured from the level), and moves with that step if the step's base moves. One that would cross the joint between two steps is refused, and so is a change that would push one across: set the window's **Sill** in the tool row so that it fits inside one step.
- **Unstack** leaves the steps as plain walls where they are.

Not built: one opening cut across two steps, and a molding or sweep along the joint. A stacked wall cannot be split, divided or rejoined; unstack it first. If another program deletes one step, the others open as plain walls.

## Type a length instead of clicking

After the first click, type and press {{key:Enter}}:

| Type | Draws |
|---|---|
| `12'6"` or `3810` | a wall that long, in the direction the pointer shows |
| `12'6"<90` | that long, at that angle (degrees, counter-clockwise from the right) |
| `@3000,0` | to a point that far from the last one, across and up |
| `1200,3400` | to that point on the plan |

Typing a number while the Wall tool is on goes straight into the {{ui:Length}} box. In feet and inches a plain number is inches; in millimeters it is millimeters. You can always type the unit: `3.5 m`, `10 ft`, `6 1/2"`.

The box reads units, a sign and sums, such as `2400/3` or `1200 + 45mm`: see [Typing a length](topic:menus-keys-and-mouse#typing-a-length).

## Snaps

Every tool that picks a point on the plan (Wall, {{ui:Move}}, {{ui:Rotate}}, {{ui:Mirror}}, {{ui:Array}}, the dimension and text tools, drafting lines, columns, beams, floors) snaps by one list. See [Snapping](topic:snapping) for every kind, its marker and the settings. For walls:

- Wall ends and face corners, and the middle of a wall, snap when the pointer is near them (a square, a triangle).
- Where two walls cross, center line to center line or face to face, the pointer snaps to the crossing (a cross in a square). The crossing wins over a wall's middle and over the nearest point on a wall.
- From the last point, the pointer snaps to the foot of the perpendicular on a wall, so a new wall meets it at 90 degrees (a right angle).
- The pointer snaps to a wall's center line or either face (a cross).
- With the {{ui:Wall}} tool, the lines inside a wall are caught too: both faces of its structural core, the core's center line, each boundary between layers and the wall's own location line, with their ends, middles and crossings. The middle of each face is caught as well. The word beside the marker says what was caught: **Core face**, **Core center**, **Location line**, **Layer line** or **Midpoint of face**.
- When several of these lie within reach, the Wall tool takes first the same kind of line as your reference (drawing by the exterior core face catches exterior core faces first, by the centerline centerlines, by a finish face faces), then the existing wall's location line, then the nearest of the rest. A point (an end, a middle, a crossing) still comes before the nearest point on a line. A wall without a core has no core lines, so a core reference catches its face or centerline instead.
- From the last point, the direction holds at every 15 degrees when it is close (change the step in {{ui:Settings}}, {{ui:Snapping}}); hold {{key:Shift}} to keep it at 0, 90, 180 or 270 degrees.
- Free directions round the length to 1/2" (or 10 mm); set your own step in {{ui:Settings}}, {{ui:Snapping}}.

## Change, undo, delete

- Every wall is one step in **Changes**: {{ui:Undo}} and {{ui:Redo}} take walls back and put them back.
- With {{ui:Select}} on, click a wall in the plan to pick it; the 3D view and **Properties** follow. {{key:Delete}} deletes the picked walls, and the walls they joined are cleaned up again. A wall can be hosted on another wall so that it follows it: see [A wall hosted on another wall](topic:wall-tools#a-wall-hosted-on-another-wall) (in the lab build).

## Levels

The **Levels** panel lists every level with its elevation and height.

- Type a new name, elevation or height and press {{key:Enter}}. Changing a level's height (or elevation) moves the levels above it by the same amount, and walls that run up to a level follow.
- {{ui:Add a level on top}} adds a level above the top one, as tall as it.
- {{ui:Add a level below}} adds a level under the lowest one (a basement), as tall as that one: its elevation is negative when the lowest level is at 0, and no other level moves. Undo takes it off again.
- {{ui:Copy this level…}} draws what is on the level you are looking at again on another level, or on a new one on top: its walls with their doors and windows, floors and ceilings (not roofs). Walls that ran up to the level above run up to the level above the new one; rooms appear by themselves. One {{ui:Undo}} takes all of it back. If the other level already has walls, the copy is added to them. To copy only what you pick, to several levels at once (in the lab build, 0.14), use [Copy to levels](topic:copy-paste#copy-to-levels).
- {{ui:Units}} on the toolbar chooses the units (feet and inches, inches, decimal feet, millimeters, centimeters or meters) for everything the drawing tools show and read.

## Cabinets and slatted panels on a wall

In the lab build, the CabinetCraft add-on has a {{ui:Fill wall}} tab. It fills a straight wall, or a stretch of it, with even cabinets, fillers and a countertop, or fits a slatted panel with whole slats, each as one {{ui:Undo}} step. Switch CabinetCraft on; its own help topic, {{ui:Fill a wall with even cabinets and slatted panels}}, has the steps and the limits.

## Save

Click {{ui:Save as IFC}}. Each wall is an IFC wall with its center line, its joined shape, its type and layers, `Pset_WallCommon` and base quantities (length, height, areas and volumes), so other BIM programs open it and schedule it.

## Good to know

- Walls are drawn on their center line. The thickness comes from the wall type.
- The plan shows walls drawn here filled, and everything else (library items, models from other programs) cut by the same plane, with what lies below the cut in thin lines.
- Walls made by other programs show in the plan but can't be changed with these tools yet.

For endless construction lines that tools snap to and that never print, see [Guide lines](topic:guide-lines).

To cut a column, floor or beam out of a wall, or a wall out of them, see [Join walls, floors, columns and beams](topic:join-elements).
