---
title: Floors of any shape, raised and sunk areas, openings and ramps
summary: Draw a floor or slab by its outline (a balcony, a cantilever, a landing, a flat roof), cut openings in it, and draw ramps with their landings.
section: tasks
order: 30
keywords: fall, falls, slope, drain, floor drain, channel drain, screed, wet room, gully, shower floor, raised floor, sunk floor, sunken, conversation pit, platform, dais, step down, raised area, stairwell, ramp opening, headroom, curved ramp, spiral ramp, helical ramp, ramp round a dome, floor, slab, flat roof, roof slab, outline, balcony, cantilever, landing, deck, floor opening, hole, shaft, void, ramp, slope, accessible ramp, wheelchair ramp, 1:12, IfcRamp, IfcSlab
---

## What you'll do

Make floors that do not follow rooms, such as a balcony beyond the walls, and draw ramps between levels.

## Draw a floor by its outline

1. Turn on {{ui:Draw}}, choose the level, then {{ui:Build}} › {{ui:Floor by outline}}.
2. In the row under the tools, choose the kind (concrete slab or wood floor), its use (floor, landing or flat roof), its thickness and where its top is above the level (0 = level with the floor of the level; a negative value sets it lower).
3. Click the corners. The tool snaps to walls, grid lines and their crossings; hold {{key:Shift}} to keep an edge square. The length of each edge and the area show as you go. {{key:Backspace}} takes back the last corner.
4. Click the first corner again, double-click, or press {{key:Enter}} to finish.

### Three ways to give the outline

Choose one in the first box of the row; you can change between them part way, and the corners and walls you have given stay in one outline.

- **Corners**: click the corners, as above.
- **Rectangle**: click one corner and then the opposite one. The floor is made at the second click, and {{ui:Undo}} takes it away in one step.
- **Pick walls**: choose the face (**Inner face**, **Outer face** or **Centre line**) and click the walls one after the other. Each wall gives an edge on that face; neighbours are joined where their lines cross, so walls that do not quite meet still make a clean corner. The inner face is the one toward the middle of the walls you picked. Press {{key:Enter}} or **Finish**. {{key:Backspace}} takes the last wall back. A curved wall is refused with a reason; click its corners instead.

The same three ways draw the outline of an opening in a floor. **Ceiling by outline**, **Roof plane**, **Shaft** and **Vertical Opening** have them too, each in its own row.

### An arc edge

With **Corners**, the next edge can be an arc. After at least one corner, press **Arc** in the row, click where the arc ends, then click a point it passes through; the preview shows the arc before the third click. The arc is kept as short straight pieces (one every 7.5 degrees or closer, none farther than 5 mm from the true arc, at most 96), so afterwards they are ordinary corners; it is not stored as a true curve. {{key:Backspace}} takes the whole arc back in one go and {{key:Esc}} drops an arc you have not finished. Three points in a straight line are refused. To close the outline with an arc, click the first corner as its end.

### The check on Finish

When you finish, the outline is checked. If it is not good, no floor is made, the outline stays on the plan with your points kept, and the status line says what is wrong: a ring marks an end that is not closed (**the outline is not closed**) or a place where it crosses itself, and edges that lie over each other are drawn heavy. Fix it (for example {{key:Backspace}} for the last corner or wall, or pick the missing wall) and finish again. Two picked walls that run parallel, or meet farther than one wall thickness beyond their ends, are named in the same way.

A floor made from picked walls is an ordinary floor by outline: it does not follow the walls afterwards, so move or change the walls and the floor stays where it was.

Not built: a true curved edge and a floor that follows its walls. The three ways and the arc are checked in the lab; a check in the Studio window waits for the release build.

## Draw the outline again

To change the whole shape of a floor you drew, pick it with {{ui:Select}} (where a room takes the click, click the floor's edge or pick it in the model tree) and press {{ui:Draw the outline again}} in **Properties**. The Floor by outline tool starts on the floor's level. The old outline stays on the plan as a faint line, and its corners and edges catch the pointer, so you can trace the parts that stay. Draw the whole new outline with **Corners**, **Rectangle**, **Pick walls** and **Arc**, then finish.

The floor keeps its use, type, level and offset; its openings stay and its falls are carried over. One {{ui:Undo}} brings the old outline back. An outline that would leave an opening outside the floor, or crosses itself, is refused in words and your sketch stays for you to correct. {{key:Esc}}, or choosing another tool, keeps the old outline. A pinned floor is not redrawn.

A floor made in a room follows the walls, so it has no such button: draw a floor by outline in its place. Arcs are kept as short straight pieces, as above.

## A floor on the ground

A terrace, a patio slab or a garage floor can take its height from the site's ground. Pick the floor and in **Properties** set {{ui:Top}} to {{ui:On the ground}}.

- {{ui:Measured at}}: {{ui:Highest point}}, {{ui:Lowest point}} or {{ui:Middle of the outline}}. The ground is read at the corners, the middle of each edge and about every 500 mm inside the outline (at most 400 places).
- {{ui:Above the ground}}: a length added to that height (0 at the start).
- The typed top gives way to {{ui:Top now above the level}}, the height the ground gave.
- {{ui:Ground under the lowest corner}} says how far the ground lies below the underside where the ground is lowest, or how deep the floor is in the ground there.
- When the ground or a pad changes, the top follows in the same undo step, with its openings, finish and falls. Changing the outline or moving the floor reads the ground again.
- Where part of the outline is outside the ground, the places that found ground are used. With none, the floor stays where it is and Problems says so.
- A ramp or a stair landing on such a floor does not move with it.
- A floor standing high above the ground is not listed in Problems: read the gap under its lowest corner in Properties.
- A raised or sunk area has no {{ui:Top}} choice.
- Back to {{ui:At the level}} gives the typed height it had before.

## Raise or sink part of a floor

Draw a raised platform or a sunk area on a floor you already have, whether it was made with {{ui:Floor}} or drawn by its outline.

1. In the Draw group choose {{ui:Floor}} and set the first box to **Raised or sunk area**. (The same choice is in **Floor by outline** as a use, and a picked floor by outline has a button **Draw one on this floor** in {{ui:Properties}}.)
2. Choose **Sunk** or **Raised** and type **By** how much. Leave the thickness empty to make it as thick as the floor under it.
3. Click the corners inside the floor and finish as for a floor. The whole outline must lie on one floor; it may touch that floor's edge.

The floor around it is cut to the outline. The area is its own object: click it to change **Sunk/Raised**, **By**, its thickness, material and **Edge face thickness**. Move it, or drag its grips, and the cut follows; delete it and the floor is whole again. When the floor's own height changes, the area keeps its step. Its **edge faces** are the upright faces between the two floors: the sides of a platform, or the sides of a sunk area. An area can be drawn inside another area. 12 inches is the starting figure for **By**: it is ours, not from a standard.

**Guard the edge** in its {{ui:Properties}} adds a rail or a half wall all round the area, as an ordinary element of its own that you can then edit. It does not follow the area afterwards, it goes all the way round (delete or redraw it where there should be a way in), and nothing here says whether a guard is needed or is enough. If an area is dragged partly off its floor, only the part on the floor is cut. If the floor it was drawn on is deleted, the area stays as a floor on its own.

## Cut an opening

Click the floor (in the 3D view, or its outline on the plan), then in {{ui:Properties}} click {{ui:Add an opening}} and click the corners of the opening inside the floor, finishing as above. The floor's {{ui:Properties}} list its openings, each with {{ui:Delete}}, and its area without them.

## Falls to drains

A floor drawn by outline can carry a finish whose top slopes down to its drains, as in a shower room, on a balcony or in a garage. The finish is an element of its own lying on the floor; the floor under it is not changed. For a worked example with pictures see [Slope a shower floor to its drain](topic:falls-to-drains).

1. Click the floor. In {{ui:Properties}}, under **Falls**, press **Add a drain** and click where the drain is, or press **Add a channel drain** and click its two ends. Drains snap like the other drawing tools. {{key:Esc}} drops it. A floor takes up to 12 drains.
2. Set the **Fall**. Write it as a ratio (**1:80**) or a percentage (**1.25 %**), from 1:200 to 1:10; the other way of writing it shows beside the box. 1:80 is the starting figure (1:48 in feet and inches): it is ours, not from a standard, so check the rules where you build.
3. Set the **Least thickness**, the thickness of the finish at the drains (20 mm to start, 3/4 inch in feet and inches), and the **Limit** you do not want to pass (100 mm, or 4 inches).

The thickness anywhere is the least thickness plus the fall times the distance to the nearest drain. Heights are measured straight to the nearest drain, not the way round an opening or an inside corner. This is a drawing aid, not a drainage calculation.

On the plan a drain is a circle with a cross, a channel drain a narrow double line; arrows point down the fall with the fall written beside them, and a dash-dot **ridge** line shows where the fields of two drains meet. In 3D and in sections you see the sloped top itself. {{ui:Properties}} read out the thickness at the drains, the **thickest** point and where it is (from the floor's first corner), and the volume of the finish; a warning appears when the thickest point is over the limit. **Remove** takes a drain away; with the last one the finish goes. Each change is one step: {{key:Mod+Z}}.

The finish follows its floor when you reshape it, add an opening, or change its top; a floor that is moved or turned takes its drains along. A drain that is no longer on the floor after a change is removed and the status line says so. Delete the floor and the finish goes with it; select only the finish (in 3D) and {{key:Delete}} takes the falls off and leaves the floor. A copy of a floor has no falls. The finish is cut by the floor's own openings only: shafts, hatches, stair openings and sunk areas are not cut out of it.

**Heights you set** is a second way to shape the same finish: type heights at points and at the corners and draw fold lines, and the top is flat between them (see [Slope a shower floor to its drain](topic:falls-to-drains#heights-you-set)). The slab itself and roofs keep their own shapes.

The schedule **Floor falls** lists every floor with falls. In the IFC file the finish is an IfcCovering (FLOORING).

Not built: falls on floors made with {{ui:Floor}} that follow rooms (draw a floor by its outline over the room), a fall to a gutter outside the floor, a sloped structural slab, pipes joined to the drains, shaping the surface by hand, and measuring round a corner or an opening.

## Shape the slab
A floor drawn by outline, or a flat roof (use {{ui:Flat roof}}), can be warped: pick it and press {{ui:Shape the slab}} in Properties. Unlike [Falls to drains](topic:floors-by-outline-and-ramps#falls-to-drains), which shapes a finish on top, this changes the slab itself, in 3D, sections, elevations, schedules and the IFC file.

- {{ui:Add a point}}: type the {{ui:Height of the next point}} (from the top of the slab, down is negative) and click the floor. Each corner of the outline has its own height too. {{ui:Fold line}}: click two points or corners.
- In the plan, drag a point's grip to move it, click the grip to type its height in the box beside it, and press Delete to remove it. Each edit is one Undo step.
- {{ui:Underside}}: {{ui:Follows the top (same thickness)}} keeps the thickness everywhere. {{ui:Stays flat (thickness varies)}} keeps the underside level; a point that would leave the slab thinner than {{ui:Least thickness}} is refused. Properties shows the thinnest place and the volume.
- Openings and shafts still cut the slab. A finish with falls on the same floor lies on the shaped top. A typed floor's layers are not drawn one by one on a shaped slab. In the material quantities every layer keeps its thickness; with a flat underside the extra or missing volume is counted in the bottom layer.
- Walls, rooms, stairs and ceilings stay on the flat top you typed. A redrawn outline keeps the points that are still on the floor.
- A floor with joists takes a shape only with the underside following the top, and is then drawn as one solid. A beam and block floor and a raised or sunk area keep a flat slab. Sloped roof planes take no shape points.
- A floor takes 60 points and 80 lines at most; a height is from 2000 mm below to 2000 mm above the top.

**Copy and paste the points.** {{ui:Copy the shape points}}, pick another floor or flat roof, press {{ui:Paste shape points}} and click where the lower left corner of what you copied goes. Points that fall outside the outline are left out and counted. The same works with [the ground](topic:terrain#copy-and-paste-shape-points).

## Reshape a floor

Click a floor on the plan (with {{ui:Select}} on). A square grip shows at every corner and a round grip in the middle of each long edge.

- **Move a corner:** drag its square grip. The two edges meeting there follow. It snaps as the Wall tool does; hold {{key:Shift}} for right angles. The two edge lengths and the area show as you drag. Type a length and press {{key:Enter}} to set the edge being stretched (measured from the previous corner; hold {{key:Alt}} to measure from the next one).
- **Move an edge:** drag its round grip. The whole edge moves parallel to itself and the edges beside it stretch, which is how you make a rectangle wider. Type a distance and press {{key:Enter}} for an exact move.
- **Add a corner:** hold {{key:Ctrl}} (or {{key:Alt}}) and drag an edge's round grip: a new corner appears there and follows the pointer. A {{key:Ctrl}}-click without moving adds the corner and leaves it in place.
- **Remove a corner:** drag it onto the corner next to it, or click its square grip (it fills in) and press {{key:Delete}}. A floor always keeps at least three corners.
- {{key:Esc}} drops a drag. Each drag is one step: {{key:Mod+Z}} takes it back.

A change that would cross the outline over itself, leave an opening outside the floor, or shrink the floor below 0.1 m² (about 1 sq ft) is refused with a message and the outline springs back. Openings stay where they are. The thickness, kind, use, level and **Top above the level** do not change; the body, the plan symbol, the area in schedules, the rooms it bounds and what follows the floor are updated as after any other change to it.

A drawn floor's outline is made of straight edges, so there are no curved edges to edit. A floor with many short edges (the Dome generator's round floors have 48) is easier to handle after **Simplify the outline** in {{ui:Properties}}: type a tolerance and press {{ui:Simplify}}. Corners that lie within that distance of the new outline are dropped; nothing changes until you press the button, and the same refusals apply. {{ui:Properties}} also shows the number of corners.

## Draw a ramp

1. Turn on {{ui:Draw}} and choose {{ui:Ramp}} (in the **Stairs and ramps** menu of the Draw group). Set its width, and whether it goes **to the level above** or **up a rise** you type.
2. Choose how it is set: **by slope** (1:12 to start; the ramp is as long as the rise needs) or **by length** (your second click sets the length, and the slope follows).
3. Click the foot of the ramp (the middle of its bottom edge), then click the way up. The preview shows its length, its flights and its slope.

Beside the Shape box, **Ramp kind** chooses what you are drawing (see the next section), and **Rule set** the rules it is checked against. A rise of more than 30 inches (760 mm) is split into flights with a 5-foot (1525 mm) landing between them. These are common planning values, not your code: check the rules where you build. A ramp steeper than 1:12 is flagged in its {{ui:Properties}}.

In the lab build (0.17), a straight ramp takes the {{ui:Modify}} tools: {{ui:Trim / extend}} and {{ui:Corner}} set its length (the rise stays), {{ui:Split}} makes two ramps that meet at one height, {{ui:Offset}} makes a copy beside it and {{ui:Align}} moves it onto a line. A curved ramp can be trimmed to but is not changed. See [Trim, extend and join](topic:trim-extend-walls#what-can-be-trimmed).

## Wheelchair and driveway ramps, and the rule set

**Ramp kind** has three choices. They are presets of the same ramp: you can change the kind of a placed ramp in its {{ui:Properties}}.

- **Wheelchair ramp** (the first choice): starts at 1:12, with landings, a clear width from the rule set, an edge kerb along both sides and handrails on both sides when the rule set asks for them (a rise over 6 inches or 150 mm in the first two sets). The kerb and handrails are parts of the ramp: select one and you pick the ramp.
- **Driveway ramp**: starts at 1:8, one run with an easing at each end at half the slope (1:16 to start, 1000 mm long each), no landings, no handrails. The only check is the steepest slope you type in its {{ui:Properties}} (**Steepest slope**, 1:8 to start), and the length of the easing (**Easing length at each end**).
- **Plain ramp**: a ramp with no kind, as ramps were before kinds. Its slope is checked against the first rule set and nothing else; it gets no kerb or handrails. A ramp from an older model opens this way, unchanged.

The **Rule set** of a wheelchair ramp is **US accessibility (planning values)**, **International accessibility (planning values)** or **Your own**. Each set gives the steepest slope, the greatest rise of one flight, the least landing length, the least clear width, when handrails are needed and the edge protection height. The flights and landings of the ramp follow the set: change the set in {{ui:Properties}} and the landing and the verdict change with it. **Your own** shows its figures as boxes to type in; they are kept on that ramp in the model. {{ui:Properties}} writes the source of the set beside it.

All of these are planning values taken from our reading of the summaries of the published standards. They differ by edition, region and use, so they are not your code: check them against the rules where you build, or type your own. The first set keeps the figures ramps always had here.

In {{ui:Properties}} the line **Against the rules** says **Passes**, or says how many rules are broken, and under it each broken rule with the value measured and the value allowed (for example "Steepest slope: 1:10, allowed 1:12"). The same findings appear in **Model checks**, where a ramp's slope was reported before. A curved ramp has no kind and no rule set check yet; curved ramps under the new rule sets are untested.

In the IFC file the ramp stays an IfcRamp with the kind in its object type ("Wheelchair ramp" or "Driveway ramp"); the kerb and handrails are IfcRailing parts of it, and its set CadCraft_Ramp keeps the kind, the rule set and your own figures.

## Move, lengthen and turn a ramp

Click a straight ramp on the plan (with {{ui:Select}} on). Three kinds of grip show:

- **Round grip in the middle:** drag to move the whole ramp. It snaps as the other tools do.
- **Square grip at each end:** drag along the ramp's own line. The length changes and the slope follows (the rise stays). Hold {{key:Alt}} when you press it to keep the slope and change the rise instead; the level the ramp was set to is let go, and the rise is a number from then on. The foot's grip moves the foot and keeps the top where it is.
- **Round grip behind the foot:** drag to turn the ramp about its foot. It snaps to every 15° when you are within 2° of one.

Each drag is one step: {{key:Mod+Z}} takes it back, {{key:Esc}} drops a drag. A ramp pulled shorter than 300 mm (or a driveway shorter than its two easings) is refused with a message. A curved ramp keeps its editing in {{ui:Properties}}.

## Draw a curved ramp

1. Choose {{ui:Ramp}} in the **Stairs and ramps** menu of the Draw group and set **Shape** to **Curved**. A **Way round** box appears (**Where I click**, **Counter-clockwise** or **Clockwise**). **Top**, **Rise** and **W** (width) work as for a straight ramp.
2. Choose how it is set: **Slope** (1:12 to start; the ramp winds as far as the rise needs) or **Angle swept** (the angle between your second and third clicks, landings included; the slope follows).
3. Click the center of the curve, then the foot of the ramp: its distance from the center is the radius of the center line, and the line from the center through the foot is where the ramp starts. Then click the way round. By slope, that click only picks clockwise or counter-clockwise; by angle it also sets how far the ramp winds.

The slope is measured on the center line. The inner edge is steeper (the center slope times the inner radius over the radius) and the outer edge flatter: the preview, the plan and {{ui:Properties}} show the slope at the inner edge, and a note appears when it is steeper than 1:12, a common planning value, not your code. A radius so small that the inner edge would be steeper than 1:4, or the inner radius zero or less, is refused with a message. A rise of more than 30 inches (760 mm) is split into flights, with a landing 5 feet (1525 mm) long, measured along the center line, between them. A curved ramp may wind up to four times round.

In {{ui:Properties}} a curved ramp has **Radius**, **Way round**, **Slope** or **Angle swept**, and shows the slope at its inner edge; changing any of them draws it again. In the IFC file it is an IfcRamp (spiral ramp) of IfcRampFlight (spiral) solids and landing slabs.

## The cut in the floor above

You draw the ramp; the opening above it is worked out for you. With **Cut the floor above** ticked (it is, for a ramp you draw), every floor on a higher level is cut over the part of the ramp where the space between the ramp and the underside of that floor is less than the **Headroom** you type. It works on floors made with {{ui:Floor}} and floors drawn by their outline, drawn before or after the ramp. Change the ramp, its headroom or the floors and the cut follows; untick the box or delete the ramp and the floors are whole again. The plan of the level above shows the cut dashed. The starting headroom of 7 feet is a figure of ours, not from a standard.

What it does not do: floors on the ramp's own level (a platform the ramp climbs to) and flat roofs are never cut; the cut is the ramp's width, with no extra margin; walls, ceilings and beams in the way are not cut or reported; and the floor's net area in schedules is not reduced by a stair or ramp opening. A ramp made before this version, or made by an add-on, cuts nothing until you tick the box.

## What you should see

- Each floor, opening and ramp is one step: {{key:Mod+Z}} takes it back.
- On the plan, a drawn floor's outline (an opening is drawn crossed), and a ramp's outline, flights, landings and an arrow up with its slope.
- Properties for a drawn floor (kind, use, thickness, top, area, corners, simplify, openings, falls); grips on a picked floor and for a ramp (width, top, rise, slope or length; a curved ramp adds radius, way round and the slope at the inner edge); {{key:Delete}} removes either.
- A ramp to the level above, straight or curved, follows that level when its height changes.
- In the IFC file: a drawn floor is a slab (IfcSlab, a floor, a landing or, with the use **Flat roof**, a roof: PredefinedType ROOF, named "Flat roof", marked as outside) with its openings cut out (IfcOpeningElement); a ramp is IfcRamp made of sloped flights (IfcRampFlight) and landing slabs, with its slope and width.

:::note
Floors drawn this way stay where you drew them. Floors made with {{ui:Floor}} follow the rooms when the walls move: see [Rooms, floors, ceilings and roofs](topic:floors-and-roofs).
:::
