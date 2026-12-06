---
title: Doors and windows
summary: Put doors and windows in drawn walls: point at a wall, see the swing and the distances to the corners, click; the wall opening cuts itself.
section: tasks
order: 17
keywords: niche, niches, recess, shelf, shampoo shelf, door, doors, window, windows, opening, swing, hinge, hand, flip, sliding door, pocket door, garage door, double door, casement, single hung, double hung, slider, fixed window, sill, header, bifold, closet door, French doors, barn door, sidelites, entry door, awning, picture window, transom, sunshade, canopy, overhang, fins, louvres, louvers, brise-soleil, shading
---

## What you'll do

Put doors and windows in walls you drew ([Draw walls](topic:draw-walls)). Point at a wall and the door or window shows where it would go, which way it swings and how far it is from each corner. Click, and the opening cuts itself out of the wall in the plan and in 3D.

## Place a door

1. With {{ui:Draw}} on, click {{ui:Door}} (or press {{key:D}}).
2. Choose the type: **Single swing door**, **Double swing door**, **Sliding door**, **Pocket door**, **Garage door**, **Bifold closet door**, **French doors**, **Barn door (on the wall)** or **Entry door with sidelites**. Its usual size fills **W** and **H**; pick another from the size list beside it, or type others, for example `2'-8"` or `800`. The list also offers the door families of this model (see [Families and their sizes](topic:families)).
3. Point at a wall. The door's symbol follows the pointer along the wall, and the distance from each end of that face shows on the plan.
4. The door swings to the side of the wall the pointer is on. Press {{key:H}} (or click {{ui:Flip}}) to put the hinges at the other end.
5. Click. The door is placed and the tool stays on for the next one. Point at the middle of a wall and the door centers itself.

To place it at an exact distance, point at the wall near the corner you measure from, type the distance (for example `2'` or `600`) and press {{key:Enter}}. The distance runs from the nearer end of the wall face to the edge of the door.

## Place a window

1. Click {{ui:Window}} (or press {{key:N}}).
2. Choose the type: **Fixed window**, **Single hung window**, **Double hung window**, **Casement window**, **Sliding window**, **Awning**, **Picture window** or **Transom**, and its **W**, **H** and **Sill** (the height of the bottom of the window above the floor).
3. Point at a wall and click, or type a distance and press {{key:Enter}} as for doors. A window sits on the outside of the wall.

## Set how it opens from the picture

Pick a door or window and **Properties** shows a small **Picture** of it in its wall: the wall from above (its outside face marked in color) with the opening drawn as the plan draws it, and the opening seen from the front below. Point at a place in the top picture and the result shows ghosted, with a line of words saying what it is; click and the hinges and the swing are set. The plan and 3D follow, and one {{ui:Undo}} puts it back.

- **A door with one leaf** has four places, one in each quarter: the end where the hinges are, and the face it swings to. The left face is the left side of the wall looking from its start to its end.
- **Sliding, pocket and barn doors** have two places: which end of the wall they open to.
- **Double, French and bifold doors and garage doors** have two places, one for each face they swing or sit toward.
- **A casement window** has two places on the sash (which edge the hinges are at) and two on the wall (which face the frame is on). Other windows have the frame side.
- **Several selected:** the picture shows the first; a click sets all of them.
- **With the keyboard:** press {{key:Tab}} to the picture, the arrow keys move between the places (each is read out), {{key:Enter}} sets it.
- **Before placing:** the {{ui:Door}} and {{ui:Window}} tools show the same picture in their options. A click sets how the next one comes in; {{key:H}} flips the hinges and the picture follows. After you click a side, the door keeps that side wherever the pointer is: press **Follow the pointer** to give the side back to the pointer.

The Flip buttons stay. Doors and windows from the Library have their own shape and show no picture; use their Flip buttons. The picture shows a curved wall as straight. Not set from the picture: type, size and sill.

## Move, flip, delete

- With {{ui:Select}} on, drag a door or window along its wall. Drag it onto another wall to move it there.
- {{key:Delete}} deletes the picked doors and windows; the wall closes up.
- Moving or deleting a wall moves or deletes what is in it. When a wall's start moves along its own line, its doors and windows keep their place.
- {{ui:Undo}} and {{ui:Redo}} take each placement, move or delete back and forth.

## Niches

A niche is a recess in one face of a wall, such as a shelf in a shower wall. It is placed like a door or window, but it does not go through the wall.

1. Click {{ui:Niche}}.
2. Type its **Width**, **Height**, **Sill** (the height of its bottom edge above the floor) and **Depth** in the bar. The bar says the rule: the depth is at least 20 mm, and the wall always keeps a back of at least 40 mm. A depth that leaves less is held at the deepest allowed, and a line in words says so.
3. Point at the wall. The recess goes on the side of the wall the pointer is on; choose **Left face** or **Right face** in the bar to hold a side. Click to place it.

Click a niche with {{ui:Select}} to change its sizes, its depth or its place along the wall in Properties, to **Flip side**, or to delete it. Drag the grip in its middle to slide it along the wall: it stops at a door, a window or another niche. Undo and redo work for each of these.

In a plan whose cut height passes through the niche, the wall's outline steps in by the depth over the niche's width; when the niche lies wholly above or below the cut, its outline is dashed on the wall face. Sections, elevations and 3D cut the wall to the depth only. The Schedules list has a **Niches** table.

The wall's net volume in Quantities is its volume less width × height × depth. Its side area is not changed: the niche's inner faces are not counted. A niche is saved as an IFC opening element of type recess with no filling, and opens again with its sizes. Curved walls take no niche (the tool says so). Recesses written by other programs are left as they are. Arched niches, shelves and linings, and wall layers wrapped into the recess, are not built.

## What gets refused

- **It doesn't fit in that wall.** The door or window is wider than the wall, or would stick out of its end. Try a shorter width or a longer wall.
- **It is taller than the wall.** The sill plus the height is above the top of the wall.

## What is saved

Each door or window is an IFC door or window with its size, operation (for example single swing left), its size's type (one type for each size of its family), `Pset_DoorCommon` or `Pset_WindowCommon` and base quantities, filling an IFC opening in its wall. The wall's net side area and volume leave the opening out. Other BIM programs open it as a door in a wall.

## Good to know

- The plan shows doors open at 90° with their swing, sliding doors as two panels, pocket doors sliding into the wall, garage doors as a dashed line overhead, and windows with their frame and glass lines.
- The width is the overall width of the frame; the door leaf is the width less the two jambs.
- Copying drawn doors and windows is not built yet: place another one.

## Tag shapes

The mark of a door or window (D1, W3) on elevations, sections and interior elevations, and so on their sheets, PDFs and DXF files, is drawn in a shape you choose once for the building. In the Project browser, under Sheets, choose **Annotation sizes…**; under **Door tags** and **Window tags** set:

- **Shape**: Box, Circle, Hexagon or Pill (a box with half-round ends). A building that has not been set draws doors in a box and windows in a hexagon, as before.
- **Second line**: None, Size (width × height in the building's length unit), Type name, or a property you defined as a tag (for example Fire rating). The mark is drawn above a thin rule and the second line below it, smaller; the shape grows to hold both. A long second line is shrunk, then cut with … so it stays inside the shape. An element without the value shows the mark only.

The choice is saved in the building's file, so every sheet follows it; Save in the dialog is one undo step.

Not built: shapes you draw yourself, leader lines, and shapes for room tags.

## Basement egress window and well

Choose **Basement egress with well** in the window type list. It starts as a 36 × 48 inch casement with a sill 36 inches above the level. The well is on the wall's outside, with at least 48 inches clear width, 36 inches projection, and a bottom 6 inches below the sill. It appears as dashed lines in plan and as three open-topped sides in 3D. The well is part of the window's IFC body, so saving, moving, resizing or deleting the window carries it along. Resizing keeps at least 6 inches beside each jamb.

These are modeling defaults, not a certification of egress compliance. Check the manufacturer's actual clear opening, local requirements, grade, drainage and any required ladder separately. Well depth and height are preset dimensions; they do not follow terrain.

## Sunshades

A window can carry a sunshade. Pick the window and, in the **Sunshade** part of Properties, set **Kind**:

- **Canopy**: a slab over the window, set out from the wall by its **Projection**, with its underside a set distance above the window head and reaching a set distance past each side.
- **Fins**: two or more vertical plates, as tall as the window and set out from the wall. Two stand one at each jamb, outside the opening.
- **Louvres**: a rack of blades over the window's height, each a set depth, a set spacing apart and a set distance off the wall, tilted down towards the outside if you ask, with a rail at each side.

The sunshade is part of the window's body: it shows in 3D and in the elevations (the elevations have not been checked yet), it is drawn dashed in the plan outside the wall, and it moves, resizes and is deleted with the window. Each change is one undo step. The starting figures are ours, round numbers you can change.

### Work out

**Work out** sets the **Projection** (canopy) or **Blade depth** (louvres) to the smallest figure, rounded up to 10 mm, that keeps the sun off the whole glass. It works out one moment only: **solar noon on the longest day**, 21 June north of the equator and 21 December south of it. It uses:

- the **latitude**: the project's place when it has one, otherwise the number you type in the Latitude field, which is kept with the window;
- the direction the window's outer face looks at: from the wall's direction in the plan, the side the window's frame is on (its outside) and the project's north, which may be turned;
- the sun's height and compass direction at that moment, and from them the shadow angle across the wall: a sun to one side stands higher in profile, so less projection is needed.

Three read-outs show the noon sun ("Noon sun on 21 June: 73.4° high"), the figure needed for full shade, and whether the figure you have typed gives it (**Shaded**: yes or no). A canopy must reach the sill with the shadow of its front edge; louvres must keep the sun off the glass between each pair of blades.

It refuses in two cases. When the wall is not in the sun at noon on that day (it faces away from the sun), it says so and works nothing out. For **Fins**, it works nothing out: a sun straight ahead passes between them, so the part says that fins are not worked out.

Worked out for solar noon on the longest day only. It is not an energy or daylight calculation.

### Schedule

The **Sunshades** schedule lists each window that has one: window mark, level, kind, width, projection or blade depth, the figure needed, shaded, and the sun height used. It downloads as CSV and goes on sheets as a table. See [Schedules, sheets and PDF](topic:plan-schedules-and-pdf).

### Not built

Fabric awnings, pergolas, screens and blinds; other days or hours; the sunshade as a shading element of its own in the IFC file; its effect in the daylight and heat-load studies; sunshades on doors and curtain walls. Not tested yet: windows in curved walls, projects with north turned (checked in Node only), section drawings, Studio windows.
