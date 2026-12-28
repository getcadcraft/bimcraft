---
title: Snapping
summary: What the pointer snaps to in the plan (ends, middles, centers, crossings, perpendicular, door and window edges), the markers, the angle and length steps, the plan bar switches and keys, and the Studio-wide defaults.
section: tasks
order: 17
keywords: snap, snapping, object snap, osnap, endpoint, midpoint, centre, center, intersection, perpendicular, nearest, edge, ortho, polar, angle step, length step, tracking, F3, F8, F11, OBJ, SNAP, ORTHO, settings
---

## What you'll do

Point at a place on the plan and the pointer jumps to the nearest useful point: a wall end, the crossing of two walls, the center of a column. A small marker shows which kind you got, and (if you leave **Show the kind's name** on) a word beside it. Every tool that picks points uses the same list: {{ui:Wall}}, {{ui:Move}}, {{ui:Rotate}}, {{ui:Mirror}}, {{ui:Array}}, {{ui:Dimension}} and the other dimension and text tools, drafting lines, columns, beams and floors.

## The kinds

When several are in reach the first in this list wins, except that Nearest is the last resort.

| Kind | Marker | Where |
|---|---|---|
| Endpoints and corners | square | wall ends and face corners, column corners, beam ends, floor corners, ends of drafting lines |
| Grid crossings and ends | circle with a cross | where grid lines cross, and their ends |
| Door and window edges | two jambs and a line | the two edges of a door or window on each face of its wall |
| Intersections | cross in a square | two walls crossing, center line to center line or face to face; a wall and a grid line |
| Centers | circle round a dot | the center of a column; the center of a door or window |
| Midpoints | triangle | the middle of a wall, a beam, a floor edge, a drafting line |
| Perpendicular | right angle | the foot of the perpendicular on a wall (center line or face) from the last point |
| Scan wall faces | diamond on a line | in the lab build (0.16): a line fitted along a wall face in the slice of a point cloud, while the slice is shown. It catches ahead of single scanned points; a point standing more than 40 mm clear of the face is still caught when you are nearer to it. Both faces of a wall scanned from both sides give a line (about 30 mm apart or more). Only faces square to the rest of the building are fitted, at least 0.8 m long. |
| Scanned points | diamond | a point of a scanned point cloud drawn on the plan |
| Nearest on a wall | cross | any point on a wall's center line or face, or a grid line |

## Switch them on and off

- **On the plan bar** (the View row): {{ui:Snap}} turns the angle and length steps on and off; {{ui:Ortho}} ({{key:F8}}) keeps a line or wall square to the last point (hold {{key:Shift}} to draw free while it is on); {{ui:Object snaps}} ({{key:F3}}) turns every kind above on and off, and the arrow beside it (or a right-click on it) lists the kinds so you can tick them one by one; {{ui:Tracking}} ({{key:F11}}) is object snap tracking, see [Draw walls](topic:draw-walls). The same switches are in the status bar of the layouts that have one.
- **In Settings**, {{ui:BimCraft}} tab, {{ui:Snapping}}: each kind has a row, with one line under it saying what it does. A row reads **Use the Studio setting** or holds BimCraft's own On or Off.
- **Angle step**: off, 5, 10, 15, 22.5, 30, 45, 90 degrees, or any angle you type with **Other**. A direction from the last point is pulled to a multiple of it when it is within 3 degrees. 15 to start.
- **Length step**: Automatic (10 mm or 1/2 inch), off, or a length you type in the project's units. A free length is rounded to it, so clicks give round numbers. Typing a length always wins.
- **Start with tracking on**: tracking is on when BimCraft starts.

Turning Object snaps off leaves the angle and length steps working, and a wall you are drawing still closes on its first point.

## Studio-wide defaults

{{ui:Settings}}, {{ui:Global}} tab, {{ui:Snapping}} holds the defaults for the snap kinds, the angle step and starting with tracking on. They are kept in this browser. BimCraft's own rows say **Use the Studio setting** until you pick a value of your own; your own value wins. Resetting BimCraft's settings puts every row back to **Use the Studio setting** and leaves the Studio's own defaults as they are.

## Not built yet

Snapping to arc centers and tangents. In the 3D view only {{ui:Move}} snaps (to wall ends and corners, crossings, centers and middles on the level's plane); the points of {{ui:Rotate}}, {{ui:Mirror}} and {{ui:Array}} are clicked in the plan. See [What is not built yet](topic:not-built-yet).
