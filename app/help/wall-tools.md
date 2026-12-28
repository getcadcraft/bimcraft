---
title: Wall shapes, split, offset, stretch and lock
summary: Draw walls as a rectangle, polygon, arc, circle, ellipse or curve through points, on picked lines or round an outline; split them, divide them into parts, panels or courses, take a piece out, offset, box stretch, line them up and lock them to each other, to a dimension or to a grid line. Every change keeps the walls joined and is one undo step.
section: tasks
order: 17
keywords: split beam, split pipe, split duct, split railing, offset beam, offset grid line, align beam, finish wall, finish walls, host on a wall, hosted wall, set free, cladding, lining, lining wall, tiled lining, flip finish wall, swap type, change type, retype, what moved, lod, level of development, join style, mitre, miter, butt, square off, wall joins, next, runs through, disallow join, allow join, layer priority, core, priority, junction, rectangle, rotated rectangle, polygon, inscribed, circumscribed, arc, centre, center, tangent arc, circle, rotunda, ellipse, oval, curve through points, spline, smooth wall, garden wall, tolerance, wall pieces, WALLCIRCLE, WALLELLIPSE, WALLCURVE, pick lines, tab, trace, outline, magic wand, split, split with gap, divide, equal parts, panels, panel length, courses, course height, remainder, rejoin all, wall mark, gap, delete segment, rejoin, offset, copy, box stretch, marquee, stretch, align, lock, padlock, constraint, lock dimension, make equal, equal dimensions, EQ, lock to column, lock door, lock window, edit dimension, grid, lock to grid, move grid line, placement offset, join off, free-standing, grow from, measure from, centre line, inside face, outside face, disjoin, alt, center line
---

## What you'll do

Make and change walls with the wall tool's recipes. Each one ends the same way as drawing a wall by its corners: the corners join by themselves, the joins are stored in the file, and the whole change is one step in **Changes** that {{ui:Undo}} takes back. The walls keep their identity: a wall you split, offset or stretch is still the same wall, with its doors, windows and dimensions.

## Draw a rectangle, polygon or arc

With {{ui:Draw}} on, open {{ui:Shapes}} in the Draw group (or pick a shape in the Wall row's **Shape** list). The Wall row shows the wall type, the drawing reference, the outside side and the top, as for the {{ui:Wall}} tool. Then click, or type the points (x,y · @dx,dy · @length<angle · a length along the pointer):

- **Rectangle**: two opposite corners. Four walls, four corner joins, one step.
- **Rotated rectangle**: where the first side starts and ends (that sets its turn and length), then a third click for the other side.
- **Polygon**: the center, then a corner (**Inscribed**) or the middle of a side (**Circumscribed**). Set **Sides** (3 to 64) first.
- **Arc, center**: the center, the start (that sets the radius), the end. **Way round**: the shorter way, counterclockwise or clockwise. A sweep over three quarters of a circle is drawn as two walls.
- **Tangent arc**: click the end of a wall, then where the arc ends. The arc leaves the wall's end in the wall's own direction.

A closed shape gets its outside outward. Drawn on the **Outside face** or **Inside face**, the face you click is the face that stays put.

## Walls on a circle, an ellipse or a curve

These three are in {{ui:Shapes}}, in the **Shape** list, and as the commands **Wall circle**, **Wall ellipse** and **Wall curve through points** (typed: WALLCIRCLE, WALLELLIPSE, WALLCURVE). Each makes a run of curved walls that meet without a kink. The pieces are ordinary curved walls: they take doors and windows, are measured and scheduled along their arcs, and are saved to IFC as curved walls.

- **Circle**: click the center, then a point on the circle, or type the radius. A circle is two half-circle walls.
- **Ellipse**: click the center, the end of the first half width (that sets its direction), then the second half width, or type it.
- **Curve through points**: click the points, three or more. {{key:Enter}} (or **Finish**) ends the curve, {{key:C}} (or **Close**) joins it back to its first point, {{key:Backspace}} takes the last point back.

**Tolerance** (Ellipse and Curve) is how far the walls may stand off the true curve: 10 mm, or 3/8 in with feet and inches, until you change it. A smaller value makes more pieces. The count is shown at the pointer before you click. The whole run is one step for {{ui:Undo}}, and it uses the wall type, top, drawing reference, **Offset** and **Join** of the Wall row.

A curve tighter than the wall can follow (a radius under half the wall's thickness) is refused, and the message gives the radius.

A wall drawn to a point where two pieces meet is joined to them. A wall drawn to the middle of a piece is cut back to its face, as with any curved wall, but is not recorded as joined, so it does not follow if the curve is moved. Each piece is a wall of its own afterwards: there is no one curve to edit.

## Walls on lines you already have

- **Pick lines**: click a line and a wall goes on it. Press {{key:Tab}} (or hold {{key:Shift}} as you click) to take the whole chain of lines joined end to end. The lines are this view's drafting lines, the trace reference and the grid lines.
- **Trace outline**: click inside an area closed by those lines or by walls. The walls go round the smallest area around the click.

## Set before you draw: offset and join

The Wall row has two more fields, used by the {{ui:Wall}} tool and the shapes:

- **Offset**: the walls are drawn this far from the line you click: + to its left, − to its right, seen the way you draw. The preview already stands where the walls will be built, with the location line shown dash-dot through your points moved by the offset. A curved wall drawn with the plain {{ui:Wall}} tool takes no offset.
- **Join**: untick it to draw free-standing walls. Their ends get **Disallow join** and stay free wherever they go (see [Change a wall](topic:change-a-wall-or-door)).

## The same tools in the docked ribbon

In the docked ribbon the {{ui:Modify}} tab has {{ui:Offset}} and {{ui:Split Element}} beside {{ui:Move}}, {{ui:Rotate}}, {{ui:Mirror}}, {{ui:Align}} and {{ui:Pin}}. They start the wall tools of this topic: {{ui:Offset}} is the Offset recipe below and {{ui:Split Element}} is Split. When a wall is picked, the {{ui:Modify | Walls}} tab also shows {{ui:Wall Joins}} in its geometry group, which starts the Join style tool (click a corner to step through Miter, Butt and the other styles), and {{ui:Attach Top/Base}} and {{ui:Edit Profile}}. The {{ui:Dimension}} button in the {{ui:Annotate}} tab places an aligned dimension between any two points: see [Dimensions on the plan](topic:plan-dimensions).

## Split, take a piece out, rejoin

Open {{ui:Walls}} in the Edit group.

- **Split**: click a wall where it should be cut, or type the distance from its start. Near a wall that crosses it, the cut snaps to where they meet. The two parts have the same type and stay joined end to end. **Gap** leaves a space of that length centered on the cut. **Free ends** gives the cut ends Disallow join instead (Settings › BimCraft › Walls › **When a wall is split** sets which one is ticked to begin with). A door or window goes with the part it stands in; a cut through one is refused.
- **Delete segment**: click where the piece starts and where it ends. A door in the piece goes with it.
- **Rejoin**: click the two parts of one wall (in line, the same type). They become one wall again, the first one you clicked, with the doors of both.

Split also cuts a drafting spline or polyline where it lies (the command is BREAK too): see [Trim and split a spline](topic:drafting-views#trim-and-split-a-spline).

## Split, Offset and Align for beams, pipes and other lines

In the lab build (0.14) the same tools take beams, pipes, ducts, railings, curtain walls drawn along a line, room separators, upright reference planes and grid lines. See also [Trim and extend](topic:trim-extend-walls).

- **Split**: click the element where it should be cut, or point at it and type the distance from its start. You get two of the same type and settings that meet at the cut. A railing's posts and a run's valves stay with their own part. No coupling is added to a split pipe or duct. A grid line keeps its one label and is not split.
- **Offset**: set the **Distance** (or use Through), click the element, then the side. A copy is made; the original stays.
- **Align and lock**: click a grid line or a wall face, then the beam or other element that runs parallel to it. It moves squarely onto that line. Only walls can be locked there. The {{ui:Align}} tool for picked elements takes beams, pipes, ducts, curtain walls, separators and reference planes too.

## Divide into equal parts, panels or courses

{{ui:Divide}} cuts one wall into several pieces at once (in the lab build, 0.14). Pick a wall and choose {{ui:Divide}} in {{ui:Walls}} in the Edit group, or {{ui:Divide Element}} on the {{ui:Modify}} tab of the docked ribbon; or choose the tool and then click a wall. Choose **Divide into**:

- **Equal parts**: type the number of **Parts**. With a **Gap** the pieces stay equal.
- **Panels of a length**: type the **Panel length** and say where the **Remainder** goes: **At the end**, **At the start**, **Half at each end**, or **Spread over all panels** (all the same, none longer than the length typed). The length is measured from joint to joint, so a **Gap** takes half its width from each panel beside it. Start and end are the wall's own, the way it was drawn.
- **Courses**: type the **Course height** and put the remainder **At the top** or **At the bottom**. The wall becomes the bottom course and each course above is a wall of the same type standing on the one below. Look at an elevation or the 3D view to see them.

The plan shows a mark at every cut and the length of every piece before anything changes. Press {{key:Enter}} or {{ui:Divide}} to accept; {{key:Esc}} lets the wall go. One {{ui:Undo}} takes the whole division back.

- A cut that would pass through a door or window moves to the nearer side of it, 50 mm clear, and is ringed on the plan. A piece of 50 mm or less is joined to its neighbour. The options row says how many of each.
- The pieces are numbered in their **Mark** (the one the properties spreadsheet shows): P1, P2 and so on, or the wall's own mark with -1, -2. [Panel drawings](topic:panel-drawings) list each wall with its mark.
- The pieces stay joined end to end, unless Settings › BimCraft › Walls › **When a wall is split** says free ends.
- To put the pieces back, select them all and choose {{ui:Rejoin}}: one wall again, in one step.

Courses have some limits. A door, window or niche that a course line would cross stops the division, and the message names it. A wall with an edited profile, a slant, an attached top or base, or a half wall is not divided into courses. Each course is a wall of its own afterwards: moving or stretching a wall joined at its end takes the bottom course only, so use **Box stretch** to take all of them. The walls schedule counts each course as a wall; the side areas add up to what the one wall had. Courses are not put back by {{ui:Rejoin}}: use {{ui:Undo}}, or delete the courses above and give the bottom one its height again.

Divide also takes beams, pipe and duct runs, railings and the other line elements that Split takes: click one with the tool, and choose equal parts or panels. They have no courses, no gap and no mark numbering, and no doors to steer around. Curved walls and walls with a sloped top have not been tried.

## Join style, Disallow join, layer priority

Open {{ui:Walls}} in the Edit group.

- **Join style**: click a corner where two straight walls end. Each click goes to the next style: **Miter** (both ends cut on the line from the inner to the outer corner, what every corner starts as), **Butt** (one wall runs through to the outer face of the other, which stops against its side) and **Square off** (as butt, and the wall that runs through ends square; at a right angle it looks like butt). **Next**, or {{key:Tab}}, makes the other wall the one that runs through. The **Style** list in the bar shows the corner you clicked last. The same two choices are in **Properties** of one wall: **Join style at start / at end** and **Runs through**. Each change is one step in **Changes**. The plan, the 3D body, the rooms and the quantities follow.
- At a T the wall whose side is met always runs through. Where two walls cross, a click (or **Continuous where it crosses** in Properties) says which of the two is continuous; that decides which wall's layers are drawn through the crossing.
- The style belongs to the join: it stays when the walls move and goes only when the join goes (the wall is deleted, split at that end, or the end gets Disallow join). A corner with a curved wall, or where three or more walls meet, keeps the miter. A corner sharper than about 30 degrees, or flatter than about 150, also falls back to the miter.
- **Disallow join**: click near a wall end. That end is freed: it joins nothing, wherever the wall goes, until you click it again. Free ends are marked with a cross while the tool is on. The same switch is **Join at start / Join at end** in Properties.
- **Layer priority**: where walls with layers meet, the stronger layer cuts the weaker, so cores join to cores and a finish stops against the stronger layer. Each layer has a priority from 0 to 999; by default it comes from the layer's function (structure 800, substrate 600, insulation 400, membrane 300, finish 200, a cavity 100). {{ui:Layer priority}} opens the wall assembly, where the **Priority** column sets a layer's own number. Layers of equal priority stop against each other, and a line is drawn only between different materials. You see it on plans with **Medium** or **Fine** detail, at corners, T joins and crossings of two straight walls; Settings › BimCraft › Walls › **Clean wall layers where walls meet** switches it off. It changes what is drawn inside the walls only: the walls' outlines and quantities stay as the join style gives them. For whole elements that overlap in a section (a wall and a floor) see [Place an elevation and open its view](topic:place-an-elevation).

## Swap the type of many walls

Going from sketch plans to working drawings is mostly a change of type: a generic wall becomes the specific build-up. You do not redraw anything.

1. Pick the walls (one, or many with {{key:Ctrl}} or {{key:Shift}}).
2. In Properties, press **Swap type…** under Wall type (or open {{ui:Walls}} in the Edit group and choose {{ui:Swap type}}, which opens the same list). The list opens inside Properties, in the picked walls' own block. It is not a dialog and it covers nothing: the plan, the 3D view and the pick keep working while it is open, and it follows the walls you pick.
3. The list shows every wall type with its thickness and its LOD tag, for example "Wall 230 generic, LOD 200" and "230 clay brick, plastered both sides, LOD 300". The types the picked walls have now are marked. Type in **Find** to narrow it: a name, a thickness, or `lod 300`.
4. Click a type. Every picked wall changes to it in one step, so one {{ui:Undo}} takes the whole swap back. The small x closes the list.

Each wall keeps its location line. A wall on its center line grows to both sides; a wall whose location line is a face keeps that face and grows the other way, and the walls joined to it follow at the corners. Walls locked to a swapped wall follow it too. Doors and windows stay in their walls and are cut again for the new thickness.

After the swap the list shows **What moved**: how many walls changed and to what, the thickness and LOD before and after, the walls that moved sideways to keep their location line, the joined walls that followed, the doors and windows hosted again, and each room whose area changed with its area before and after. The status bar says the same in one line. The report only tells you; it never stops a swap. Choosing a type in **Properties › Wall type** does the same swap and gives the same report.

Two things do stop a swap, and then nothing is changed at all: a door or window that would no longer fit in its wall (a wall gets shorter where a corner follows; make the door narrower or move it away from the corner first), and a lock the swap would break (a wall locked to a grid line by its center line while its location line is a face; unlock it or put its location line back on the center line).

An assistant connected to BimCraft can do the same swap (tools `wall_types_list` and `walls_swap_type`) and gets the same report back.

The LOD tag of a type is set in the wall assembly editor: see [Wall assemblies](topic:wall-assemblies).

## Offset and box stretch

- **Offset**: it asks the way an offset does, one question at a time, and the prompt line shows the question.
  1. **Offset distance or [Through]**: type a distance, or press {{key:T}} for **Through** (the side you click sets the distance). {{key:Enter}} keeps the last one, shown in `<>`.
  2. **Copy [Yes/No]**: press {{key:Y}} or {{key:N}}, or {{key:Enter}} to keep the last choice. Yes makes a parallel copy (not joined to the original); No moves the wall square to itself and the walls joined to it stretch.
  3. **Click the wall to offset**, then **Click the side** to move or copy it to. The wall is asked once per offset.

  Then it asks for the next wall with the same distance and Copy choice, until you press {{key:Esc}} (or {{key:Enter}} at the wall question). The distance and Copy choice are kept for the session. Every offset is one undo step. The Tool options bar shows the same two choices, **Distance** (empty means Through) and **Copy**, so with the mouse you can set them and click a wall at once: a click on a wall answers the distance and Copy questions with what is set. At the side question you can still type a distance for this one offset.
- **Box stretch**: click two corners of a box, then a point to move from and a point to move to. Every wall end inside the box moves; a wall wholly inside moves and the walls butting into it come too; walls crossing the box stretch.

## Edit a dimension and lock it

Pick a reference dimension (Annotate › {{ui:Reference dimension}}) and type its value in **Properties**: the wall of its second reference moves square to itself, the first reference holds and the joined walls follow. Tick **Lock this dimension** to keep the value: when either wall moves later, the other one follows. A locked value can't be typed over until you untick it.

## Lock a dimension to a grid line, column, door or window

*In the lab, 0.15.*

The {{ui:Reference dimension}} tool also measures to a grid line, the middle of a column, a door or window (its near edge, middle or far edge, by where you click) and the end of a wall. Click one, then the other, then place the dimension line. A wall picked together with its own door or window means the end of that wall nearest your click. Dimensions to a grid line are measured square to the line; the wall must run parallel to it.

Tick **Lock this dimension** and one side follows the other. **Properties** says which one before and after you tick it:

- wall and grid line: the wall follows the grid line;
- grid line and grid line: the second follows the first;
- column and grid line: the column follows;
- column and wall: the column follows the wall (a pinned column stays and the wall follows);
- wall end and door or window: the door or window moves along its wall, never off it.

Move the other side and the follower comes with it in the same step. Moving the follower away by itself is refused. So is a second lock in the same direction on an element that already follows one, a change that would push a door or window off its wall, and a move of a pinned follower. Without a lock, typing a value moves the element that would follow. Removing a grid line, column, door or window removes its lock, and so does rebinding the dimension to something else. The locks are saved in the IFC file.

Curved walls can't be measured to this way. Dimensions across linked models are untested.

## Equal dimensions

Select two or more reference dimensions that run in one line and share their ends, one after the other (a row of bays, windows, columns or grid lines): click the line of the first, then hold {{key:Mod}} or {{key:Shift}} and click the others. **Properties** offers **Make equal**: the elements between the two ends move so every space is the same, each dimension shows **EQ** in place of its value (the value is kept and shown in Properties, and EQ prints on sheets and in exports as text), and the chain is stored as a lock in the file. It is one undo step. **Remove equal** drops the lock and leaves everything where it is.

What a chain can be made of:

- **Walls**: the walls between the two ends move square to themselves, with the joins the normal Move keeps.
- **Doors, windows, columns, grid lines and wall ends** (0.15, in the lab): for example a wall end, three window centers and the other wall end; four grid lines; columns between two walls. A door or window slides along its wall, a column or a grid line moves along the chain, and a wall moves square to itself. The two end elements stay where they are.

Afterwards, when either end moves (a wall lengthened, a grid line dragged), the elements between spread again in the same undo step as the move.

**Equal reads as** in Properties chooses how the chain is drawn: **EQ only**, or **Value and EQ** (such as 2000 EQ).

Refusals, in words, with nothing moved: moving an element inside the chain by hand or typing over one value (use **Remove equal** first); an element that is pinned, or that follows a lock of its own, is named with the equal spacing it is in the way of; a space that is locked to a different value; a door or window that would leave its wall. A chain that is not in one line, two equal chains that share a dimension, and chains along curved walls are refused or untested. Deleting an element of the chain takes its dimensions and so the rule with it. Equal spacing kept inside arrays and groups is not built. Very long chains and dimensions across linked models are untested.

## Align and lock

**Align and lock**: click a wall face (or the center line, near the middle of the wall) or a grid line, then the face of the wall to bring onto that line. The wall moves square onto it. Tick **Lock** first to keep them lined up: a padlock shows on the plan, and when one wall moves the other follows. **Properties** of a wall lists its **Locks**, each with **Unlock**.

## Lock walls to grid lines

Pick a wall that runs along a grid line, or whose end sits on one, and choose the grid line in **Properties** › **Lock to grid**. Then pick the grid line with the {{ui:Grid}} tool and type a distance in **Move by**: the line moves square to itself and the walls locked to it follow, with their joined walls, in one step. A wall locked to a grid line can't be moved off it by itself (move the line, or unlock the wall); a grid line turned so a locked wall can't stay square on it is refused. Renaming the line keeps the lock; deleting it removes the lock.

## Length: which side holds, and what it measures

- **Grow from** (Properties of one wall): **Start holds** (the end moves), **End holds** (the start moves) or **Center holds** (both ends move by half). While you type the Length, the plan marks the point that holds. The wall joined at the end that moves moves square to itself and keeps its angle.
- **Measure from** (beside Dimensions on the plan, in Properties, and in Settings › BimCraft › Walls): the center line, the inside face or the outside face. The Length field and the plan's wall dimensions read the same one, so they agree. It starts on the center line.
- To move a wall free of its joins (they break, the wall keeps its identity), hold {{key:Alt}} while you drag its middle grip.

## Finish walls

A finish wall is a real, usually thin wall standing inside a room against its walls: a tiled lining, a boarded face. For finishes that are only named and counted, see [Room finishes](topic:room-finishes).

1. Choose {{ui:Rooms}} › {{ui:Finish walls}} in the Draw bar, or type FINISHWALLS in the command line (in the lab build, 0.14).
2. In the row pick the wall type (a {{ui:Thin lining}} of 25 mm is offered first), {{ui:All sides}} or {{ui:Picked sides}}, and a height; left empty it is the room's height.
3. All sides: click in the room. Picked sides: click near each side, then press Enter or {{ui:Make}}.

The walls are made inside the room, meet at the corners, and have a plain opening wherever a door, window or opening stands in the wall behind. One {{ui:Undo}} removes them. The room is measured to their faces.

In the Properties of a finish wall, {{ui:Flip to the other face}} moves that side to the other face of the wall behind it, and the linings beside it are trimmed to suit; {{ui:Select the room's finish walls}} picks them all. A lined room has the same button.

Finish walls are hosted walls (below): they follow their room's walls and take their openings (in the lab build). Rooms bounded by curved walls have not been tried, and a curved side gets no finish wall.

## A wall hosted on another wall

In the lab build: a wall can be hosted on another wall, as a lining, a cladding or a second leaf.

1. Pick the wall that is to be hosted. In **Properties** press {{ui:Host on a wall}}.
2. Click the other wall, near the face the picked wall is to lie against. It is laid against that face and runs along the stretch of the host it stood beside. {{key:Esc}} cancels.

**Properties** of a host shows how many walls are hosted on it.

A hosted wall follows its host when the host is moved, turned, made longer or shorter, given another type, split or rejoined, all in the same {{ui:Undo}} step. The host's doors, windows and wall openings go through it, and follow when they are added, moved, resized or deleted. An opening past the hosted wall's end or top is cut off there. Change an opening on the host: the copy in the hosted wall cannot be edited.

In **Properties** of a hosted wall you see the host and can type the **Face**, **Gap to the face** and how far in **From the host start** and **From the host end** it runs (a negative value runs past the end). Dragging the hosted wall along its host changes the two distances; dragging it off is refused. {{ui:Set free}} unties it: it stays where it is and its openings become ordinary openings.

Deleting a host asks once: {{ui:Set them free}}, {{ui:Delete them too}} or {{ui:Cancel}}. A copy made with its host stays hosted on the copy; a copy made without it is free.

Curved, two-thickness, slanted and stacked walls cannot be hosts or hosted, the two must be on one level, and a wall cannot host its own host. A pinned hosted wall stays where it is when its host moves. The wall's height does not follow the host's. The tie is kept in the IFC file (`CadCraft_FinishWall`); the openings are ordinary `IfcOpeningElement`s, so other programs read the walls with their holes.

## Good to know

- These recipes are the wall tool specification's (pages 4 to 9). Join style and layer priority are built for straight walls; layer priority shows on the plan only (not in sections, elevations or 3D, where a wall is one body), not at nodes of three walls or more, and membranes are not carried on.
- A join's style is stored in its record in the IFC file (the name of the `IfcRelConnectsPathElements`, for example `CadCraft join L butt 1`), so other programs still read the join and an older file opens with miters.
- The locks and the joins are stored in the IFC file (the locks as `CadCraft_WallHolds` on the project, the joins as `IfcRelConnectsPathElements`), so they are there when you open the file again.
- Curved walls can be split, rejoined and have a piece taken out; they are not offset or locked.
- See also [Draw walls](topic:draw-walls), [Change a wall, door or window](topic:change-a-wall-or-door) and [Shape a wall](topic:wall-shape).

To cut a column, floor or beam out of a wall, or a wall out of them, see [Join walls, floors, columns and beams](topic:join-elements).
