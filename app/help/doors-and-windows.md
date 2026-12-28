---
title: Doors and windows
summary: Put doors and windows in drawn walls: point at a wall, see the swing and the distances to the corners, click; the wall opening cuts itself.
section: tasks
order: 17
keywords: niche, niches, recess, shelf, shampoo shelf, door, doors, window, windows, opening, swing, hinge, hand, flip, sliding door, pocket door, garage door, double door, casement, single hung, double hung, slider, fixed window, sill, header, bifold, closet door, French doors, barn door, sidelites, entry door, awning, picture window, transom, sunshade, canopy, overhang, fins, louvres, louvers, brise-soleil, shading, pivot door, revolving door, louvred door, louvered, tilt and turn, louvred window, roof window, skylight, glazing bars, muntins, sectional garage door, bay window, bow window, box window, oriel, projecting, window seat
---

## What you'll do

Put doors and windows in walls you drew ([Draw walls](topic:draw-walls)). Point at a wall and the door or window shows where it would go, which way it swings and how far it is from each corner. Click, and the opening cuts itself out of the wall in the plan and in 3D.

## Place a door

1. With {{ui:Draw}} on, click {{ui:Door}} (or press {{key:D}}).
2. Choose the type: **Single swing door**, **Double swing door**, **Sliding door**, **Pocket door**, **Garage door**, **Bifold closet door**, **French doors**, **Barn door (on the wall)**, **Entry door with sidelites**, **Pivot door**, **Revolving door** or **Louvred door** (more about these under **Pivot, revolving and louvred doors** below). Its usual size fills **W** and **H**; pick another from the size list beside it, or type others, for example `2'-8"` or `800`. The list also offers the door families of this model (see [Families and their sizes](topic:families)).
3. Point at a wall. The door's symbol follows the pointer along the wall, and the distance from each end of that face shows on the plan.
4. The door swings to the side of the wall the pointer is on. Press {{key:H}} (or click {{ui:Flip}}) to put the hinges at the other end.
5. Click. The door is placed and the tool stays on for the next one. Point at the middle of a wall and the door centers itself.

In the lab, to move one that is already placed, click it: its distances to the wall ends, the next openings and any wall butting in show on the plan, and typing one moves it (see [Change a wall or a door](topic:change-a-wall-or-door#click-a-figure-and-type-it)).

To place it at an exact distance, point at the wall near the corner you measure from, type the distance (for example `2'` or `600`) and press {{key:Enter}}. The distance runs from the nearer end of the wall face to the edge of the door.

For a door or a window in a glazed curtain system (in the lab build), do not use these tools: pick the system and set it from Properties. See [A door or a window in a pane](topic:curtain-systems#a-door-or-a-window-in-a-pane).

## Place a window

1. Click {{ui:Window}} (or press {{key:N}}).
2. Choose the type: **Fixed window**, **Single hung window**, **Double hung window**, **Casement window**, **Sliding window**, **Awning**, **Picture window**, **Transom**, **Tilt and turn window**, **Louvred window** or **Roof window** (more about these under **Tilt and turn, louvred and roof windows** below), and its **W**, **H** and **Sill** (the height of the bottom of the window above the floor).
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
- A wall hosted on this wall gets the same openings and follows them (in the lab build): see [A wall hosted on another wall](topic:wall-tools#a-wall-hosted-on-another-wall).
- {{ui:Undo}} and {{ui:Redo}} take each placement, move or delete back and forth.

## Niches

A niche is a recess in one face of a wall, such as a shelf in a shower wall. It is placed like a door or window, but it does not go through the wall.

1. Click {{ui:Niche}}.
2. Type its **Width**, **Height**, **Sill** (the height of its bottom edge above the floor) and **Depth** in the bar. The bar says the rule: the depth is at least 20 mm, and the wall always keeps a back of at least 40 mm. A depth that leaves less is held at the deepest allowed, and a line in words says so.
3. Point at the wall. The recess goes on the side of the wall the pointer is on; choose **Left face** or **Right face** in the bar to hold a side. Click to place it.

Click a niche with {{ui:Select}} to change its sizes, its depth or its place along the wall in Properties, to **Flip side**, or to delete it. Drag the grip in its middle to slide it along the wall: it stops at a door, a window or another niche. Undo and redo work for each of these.

In a plan whose cut height passes through the niche, the wall's outline steps in by the depth over the niche's width; when the niche lies wholly above or below the cut, its outline is dashed on the wall face. In a section of a layered wall the layers on the niche's side stop at the recess and the back keeps its layers; an interior elevation outlines the niche on the face of the room it is in, with a thin inner line, and the room on the other side shows none. 3D cuts the wall to the depth only. The Schedules list has a **Niches** table.

The wall's net volume in Quantities is its volume less width × height × depth. Its side area is not changed: the niche's inner faces are not counted. A niche is saved as an IFC opening element of type recess with no filling, and opens again with its sizes. Curved walls take no niche (the tool says so). A recess written by another program is read as a niche when it is one plain box square to the wall face; any other shape is left as it is. Arched niches, shelves and linings, and wall layers wrapped into the recess, are not built.

## Door hardware

Hinges, locks, closers and the rest are kept as named sets that you give to doors: see [Door hardware sets](topic:door-hardware).

## A hole in the family's own shape

A door or window family with a [void](topic:family-editor#voids-a-family-that-cuts-its-host) cuts that outline instead of its width by height: a round window makes a round hole, an arched door an arched one. The plan gap is the hole's width at the cut height, and elevations, sections and 3D follow. The door's or window's **Area** stays width by height (the leaf or unit); the wall's net area and volume lose the true outline.

## What gets refused

- **It doesn't fit in that wall.** The door or window is wider than the wall, or would stick out of its end. Try a shorter width or a longer wall.
- **It is taller than the wall.** The sill plus the height is above the top of the wall.
- **The family's void.** It does not go through the wall, its outline is too complex, there is more than one, the wall is curved, or the hole would reach past the wall.

## What is saved

Each door or window is an IFC door or window with its size, operation (for example single swing left), its size's type (one type for each size of its family), `Pset_DoorCommon` or `Pset_WindowCommon` and base quantities, filling an IFC opening in its wall. The wall's net side area and volume leave the opening out. Other BIM programs open it as a door in a wall.

## Good to know

- The plan shows doors open at 90° with their swing, sliding doors as two panels, pocket doors sliding into the wall, garage doors with their two overhead tracks dashed, and windows with their frame and glass lines.
- The width is the overall width of the frame; the door leaf is the width less the two jambs.
- Copying drawn doors and windows is not built yet: place another one.

## Tag shapes

The mark of a door or window (D1, W3) on elevations, sections and interior elevations, and so on their sheets, PDFs and DXF files, is drawn in a shape you choose once for the building. In the Project browser, under Sheets, choose **Annotation sizes…**; under **Door tags** and **Window tags** set:

- **Shape**: Box, Circle, Hexagon or Pill (a box with half-round ends). A building that has not been set draws doors in a box and windows in a hexagon, as before.
- **Second line**: None, Size (width × height in the building's length unit), Type name, or a property you defined as a tag (for example Fire rating). The mark is drawn above a thin rule and the second line below it, smaller; the shape grows to hold both. A long second line is shrunk, then cut with … so it stays inside the shape. An element without the value shows the mark only.
- **Second line, Formula**: a worked-out value with the same formula language and units as a schedule column (see [Lay out, save and export a schedule](topic:schedule-layouts), Columns worked out by a formula). The fields are `width`, `height`, `sill`, `type` and `mark`. `width * height` shows 1.89 m² for a 900 × 2100 door, and ft² in a building shown in inches. The box under the choice shows a sample for a 900 × 2100 opening as you type. A formula that adds a length to an area is refused with the schedule's own reason, and Save does not go ahead. Any other name is read as a property of the door or window, the way a schedule's property column is (`FireRating`, or `[Pset_DoorCommon.FireRating]` for a name with a dot); a door without that property shows the mark only, and a misspelt field name reads as a property nobody has, so check the sample. A formula that cannot be worked out is listed in the Problems panel once for the tag style, not once per door. A door or window that lacks a field shows the mark only. A file with a formula opened in an older BimCraft shows no second line.

The choice is saved in the building's file, so every sheet follows it; Save in the dialog is one undo step.

Not built: leader lines on these marks. For a head you drew yourself, and for frames on room and area tags, see [Tag elements and schedule by tag](topic:tags-and-schedules) and [Room and area tags](topic:room-and-area-tags).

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

## Projecting windows

A window can stand out from its wall. Pick the window and, in the **Projecting** part of Properties, set **Kind**:

- **Box**: a front parallel to the wall and two sides square to it. Starts 450 mm out (18 inches in an imperial project).
- **Bay**: a front and two angled sides. **Side angle** is the angle between a side and the wall: 30°, 45°, 60° or your own, from 15° to 75°. Starts 600 mm out at 45° (24 inches). The part shows the **Front width**: the window's width less twice the distance out divided by the tangent of the angle.
- **Bow**: equal flat panes whose corners lie on one curve through the two jambs and a point in front of the middle. **Panes** is 3 to 9 and starts at 5, 500 mm out (20 inches). With an odd number of panes the front pane sits a little inside that point.

The figures you can change:

- **Stands out**: from the wall's outer face, 150 to 1500 mm.
- **Seat thickness** (40 mm, 10 to 200): the board at the sill, which runs from the front of the window back across the wall to its inner face. It is the underside of the projection: the window does not reach the floor.
- **Seat into the room** (0, up to 600 mm): how far that board carries on past the inner face.
- **Head** (100 mm, 10 to 400): the thickness of the board over the window, its underside at the window's head.
- **Overhang** (50 mm, up to 400): how far the head passes the glazed sides.
- **Frame** (60 mm, 30 to 150): the square frame round each side, with one post shared where two sides meet.
- **Sill thickness** (0 = none, else 10 to 200 mm) and **Sill past the frame** (30 mm, 0 to 150): a board of its own on the outside, under the frame. It follows the outer line of the box, bay or bow on every side, is as thick as you type, has its top at the sill level and stands the second figure past the frame, also past each jamb along the wall. The seat board inside is as before. On the plan the sill's outer line shows outside the frame line; in 3D and in the elevations it is the board under the window. With a thickness of 0, the starting figure, the window is exactly as it was before. In an imperial project the starting overhang is 1 1/4 inches.

In an imperial project the starting figures are 1 1/2 inches for the seat, 4 inches for the head, 2 inches for the overhang and 2 1/2 inches for the frame.

The part also shows the **Glass area**: for each side, its length and the window's height, each less twice the frame, added up.

The window is drawn this way in place of its flat frame and glass, on the plan (outline and a glass line for each side), in 3D and in the elevations. The opening in the wall keeps the window's width and height. It stands out on the side the window's outside is on; **Flip** under Frame side turns it round. A sunshade on the same window stays, measured from the wall. Moving or resizing the window takes the projection with it, and deleting it removes both. Each change is one undo step.

Copying the wall copies its window flat. This is so for a move, mirror or rotation with {{ui:Copy}} on, for an array and for a model group: set **Projecting** again on the copy. Moving, rotating or mirroring the original keeps the projection.

### Styles for projecting windows

A bay you use again can be kept under a name, in the project. In the **Projecting** part, under **Frame**, the **Style** row lists **None** and the names:

- **Save as a style…** asks for a name and keeps this window's figures (kind, how far out, side angle or panes, seat, head, overhang, frame, glass and the sill). The window's own width and height are not part of a style. A name already used is refused.
- Choose a name in the list and the window takes the style's figures, fitted to its width. When this window is too narrow for the figures, the line at the bottom says which was cut ("out cut from 600 to 200"); when no size fits, the line says why, as the refusals below do, and the window is left as it was. Choose **None** to let the window follow no style; it keeps its figures.
- **Update the style** makes the style take this window's figures. When other windows follow it you are asked "also the 1 other window that uses it?": Yes changes them all in one undo step; a window the new figures do not fit is named in the status line and left as it was. No changes the style only; the other windows keep their figures and still follow the style.
- **Rename** and **Delete**. Deleting leaves every window as it looks, with its own figures, and its Style reads **None**.

Each window keeps its own full figures next to the style's name, so the file opens in an older build with the windows drawn as they looked; that build ignores the sill figures and the style names (a window it redraws has no sill). The styles are saved with the project in the IFC file (the property set CadCraft_ProjectingStyles on the project; the figures of each window, with the sill, in its CadCraft_ProjectingWindow set). A flat copy of a projecting window (see above) has no style.

### Refusals

A figure that does not fit is refused, and the message names the one that would:

- the front of a bay stays at least 300 mm wide, so a 2400 mm window at 45° stands out 1050 mm at most;
- a bow stands out at most half the window's width;
- every side needs room for glass between its posts.

When the starting distance of a kind you choose does not fit the window, or you later make the window narrower, the distance is cut to the largest that fits and a line says so; if nothing of that kind fits, the window is flat again. The part offers nothing for a window from the Library or in a curved wall, and says why.

### Schedule

When a window in the model stands out, the **Windows** schedule has two more columns, **Projecting** (the kind) and **Stands out**, left empty for flat windows.

### Not built and not tested

Not built: a bay that reaches down to the floor with floor area of its own, a tiled or lead roof over the bay, opening lights in the side panes, projecting windows in curved walls and curtain walls, on doors, and on Library windows. Not tested yet: section drawings through the bay and Studio windows. The daylight and heat-load studies still read the flat opening in the wall, and the seat adds no area to a room.

## Pivot, revolving and louvred doors

Choose the kind in the Door tool. Its settings show in the options row beside the size, and later under {{ui:Kind settings}} in Properties. All sizes here are starting values: type your own.

- **Pivot door.** The leaf turns about an upright axis set in from the hinge side by **Pivot offset** (150 mm to start; never more than 45 % of the leaf). The plan shows the leaf open at 90° with two arcs, the long side and the short side. In Walk it turns about that axis. In IFC it is a single swing door with a **PivotOffset** value of ours.
- **Revolving door.** A round drum as wide as the opening, with two curved side walls and 3 or 4 **Wings**. The plan shows a circle with the wings. In Walk you go straight through it. IFC calls it revolving. The drum is wider than the wall is thick, so leave room on both sides.
- **Louvred door.** A leaf filled with level slats. Give the number of **Blades**, or leave 0 and give the **Blade spacing**.

## Garage doors

**Garage size** offers **Single** (2400 mm, or 8 ft with imperial units) and **Double** (4800 mm, or 16 ft), or type any width. A garage door has **Sections** (4 to start). The plan shows two dashed tracks running back from the jambs, on the side the door faces, by the door's height plus **Track beyond height** (300 mm to start). A garage door placed before sections existed stays one slab until you type a number of sections.

## Tilt and turn, louvred and roof windows

- **Tilt and turn window.** One sash that turns on its side or tilts in from the bottom. Elevations show both triangles: one pointing to the hinge side, one to the bottom. {{key:H}} moves the hinges to the other side. IFC records the hand.
- **Louvred window.** Level slats of **Glass** or **Solid** material, by number or spacing.
- **Roof window.** It goes on a slope of a roof made with the Roof tool, not in a wall. Make the roof first, show the level that carries it (or the level whose walls it stands on), choose **Roof window**, point inside one slope and click. **H** is measured up the slope. It cuts the roof, shows dashed on the plan and is listed in the window schedule with the roof as its host. Pick it to change its size or glazing bars, or press {{key:Delete}}. It follows its roof when the roof changes, and goes when the roof is deleted. It cannot be dragged: delete it and place it again. It is not copied with a level or a mirrored plan. A slope too small for it after a roof change leaves it without a shape until you change it.

The daylight study names roof windows but does not work out their light, and the building-regulation room checks do not count them.

## Glazing bars

Every window except a louvred one, and the glazed doors (French doors, sliding doors, the sidelites of an entry door), can take bars: **Bars across** (level) and **Bars up** (upright), 0 to 8 each, and the **Bar width**. They show on the glass in 3D and in elevations, are saved in the file, and are copied with the door or window. A hung or sliding window gets the bars in each of its two sashes.

## What the room checks assume

Where a building-regulation pack asks how much of a window opens: a tilt and turn window counts as fully open, a louvred window as half open for air and not open at all as a way out. A revolving door's clear way is one wing's length, from the centre post to the drum. These are estimates; check the product you will use.

## Styles

In the lab. A style is a name for a set of door or window settings: the kind, and what it keeps (bars across and up, bar width, pivot offset, blades, garage sections ...). Use it on many doors or windows, change it in one place, and pass it to a colleague as a file. Doors and windows of the other kind use styles of their own: a window style is not offered to doors.

- **Save as style**: pick one door or window, set it up, then in **Properties** choose {{ui:Save as style…}} and give it a name. Names are plain text, up to 60 characters, and no two styles share one. The door or window then follows the new style.
- **Use a style**: in the Door or Window tool, pick it in the **Style** list before you place. The kind, the settings and the start sizes (if the style has them) are taken; a start size only sets the next one placed. In **Properties**, the **Style** list puts a style on everything picked of the same kind, in one undo step.
- **Edit a style**: {{ui:Edit style…}} (or {{ui:Styles…}}) opens the list of styles with how many doors and windows follow each. Change a name or a setting there and every door and window that follows it changes with it, in one undo step. Start sizes are not pushed onto doors and windows already placed.
- **Free of style**: the door or window keeps its settings and no longer follows the style. Changing its type or its settings by hand frees it too.
- **Copy** makes a style under a new name; **Delete** says first how many follow the style. They keep their settings and are freed of it.
- **Save styles / Read styles**: a file in this app's own format (a name, a version, lengths in millimetres whatever the project shows). Reading cleans every value into the ranges the settings have, refuses a file that is not ours or comes from a newer version, says why, and asks when a name is already used: **Keep both** (the new one gets "(2)") or **Replace** (the doors and windows that follow the old one change).

The styles are saved in the project file, and each door or window also keeps its own full settings, so an older version draws every one as it looked. No maker's catalogue comes with it: frame and sash sizes are typed in, and there are no profile series.

Not built: frame profile systems by maker. Not tested: roof windows (they take no style), garage doors, a style file made in inches opened in a metric project, schedules grouped by style. Not tested: roof windows on curved roofs.

To number every door and window from a pattern, see [Number by rule](topic:number-by-rule).

To put a door's or window's mark on a plan, move it clear of the swing and give the other doors the same, see [Marks on the plan, and Tag like this one](topic:tags-and-schedules).
