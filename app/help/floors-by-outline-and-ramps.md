---
title: Floors of any shape, raised and sunk areas, openings and ramps
summary: Draw a floor or slab by its outline (a balcony, a cantilever, a landing, a flat roof), cut openings in it, and draw ramps with their landings.
section: tasks
order: 30
keywords: raised floor, sunk floor, sunken, conversation pit, platform, dais, step down, raised area, stairwell, ramp opening, headroom, curved ramp, spiral ramp, helical ramp, ramp round a dome, floor, slab, flat roof, roof slab, outline, balcony, cantilever, landing, deck, floor opening, hole, shaft, void, ramp, slope, accessible ramp, wheelchair ramp, 1:12, IfcRamp, IfcSlab
---

## What you'll do

Make floors that do not follow rooms, such as a balcony beyond the walls, and draw ramps between levels.

## Draw a floor by its outline

1. Turn on {{ui:Draw}}, choose the level, then {{ui:Build}} › {{ui:Floor by outline}}.
2. In the row under the tools, choose the kind (concrete slab or wood floor), its use (floor, landing or flat roof), its thickness and where its top is above the level (0 = level with the floor of the level; a negative value sets it lower).
3. Click the corners. The tool snaps to walls, grid lines and their crossings; hold {{key:Shift}} to keep an edge square. The length of each edge and the area show as you go. {{key:Backspace}} takes back the last corner.
4. Click the first corner again, double-click, or press {{key:Enter}} to finish.

## Raise or sink part of a floor

Draw a raised platform or a sunk area on a floor you already have, whether it was made with {{ui:Floor}} or drawn by its outline.

1. In the Draw group choose {{ui:Floor}} and set the first box to **Raised or sunk area**. (The same choice is in **Floor by outline** as a use, and a picked floor by outline has a button **Draw one on this floor** in {{ui:Properties}}.)
2. Choose **Sunk** or **Raised** and type **By** how much. Leave the thickness empty to make it as thick as the floor under it.
3. Click the corners inside the floor and finish as for a floor. The whole outline must lie on one floor; it may touch that floor's edge.

The floor around it is cut to the outline. The area is its own object: click it to change **Sunk/Raised**, **By**, its thickness, material and **Edge face thickness**. Move it, or drag its grips, and the cut follows; delete it and the floor is whole again. When the floor's own height changes, the area keeps its step. Its **edge faces** are the upright faces between the two floors: the sides of a platform, or the sides of a sunk area. An area can be drawn inside another area. 12 inches is the starting figure for **By**: it is ours, not from a standard.

**Guard the edge** in its {{ui:Properties}} adds a rail or a half wall all round the area, as an ordinary element of its own that you can then edit. It does not follow the area afterwards, it goes all the way round (delete or redraw it where there should be a way in), and nothing here says whether a guard is needed or is enough. If an area is dragged partly off its floor, only the part on the floor is cut. If the floor it was drawn on is deleted, the area stays as a floor on its own.

## Cut an opening

Click the floor (in the 3D view, or its outline on the plan), then in {{ui:Properties}} click {{ui:Add an opening}} and click the corners of the opening inside the floor, finishing as above. The floor's {{ui:Properties}} list its openings, each with {{ui:Delete}}, and its area without them.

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

A rise of more than 30 inches (760 mm) is split into flights with a 5-foot (1525 mm) landing between them. These are common planning values, not your code: check the rules where you build. A ramp steeper than 1:12 is flagged in its {{ui:Properties}}.

## Draw a curved ramp

1. Choose {{ui:Ramp}} in the **Stairs and ramps** menu of the Draw group and set **Shape** to **Curved**. A **Way round** box appears (**Where I click**, **Counter-clockwise** or **Clockwise**). **Top**, **Rise** and **W** (width) work as for a straight ramp.
2. Choose how it is set: **Slope** (1:12 to start; the ramp winds as far as the rise needs) or **Angle swept** (the angle between your second and third clicks, landings included; the slope follows).
3. Click the centre of the curve, then the foot of the ramp: its distance from the centre is the radius of the centre line, and the line from the centre through the foot is where the ramp starts. Then click the way round. By slope, that click only picks clockwise or counter-clockwise; by angle it also sets how far the ramp winds.

The slope is measured on the centre line. The inner edge is steeper (the centre slope times the inner radius over the radius) and the outer edge flatter: the preview, the plan and {{ui:Properties}} show the slope at the inner edge, and a note appears when it is steeper than 1:12, a common planning value, not your code. A radius so small that the inner edge would be steeper than 1:4, or the inner radius zero or less, is refused with a message. A rise of more than 30 inches (760 mm) is split into flights, with a landing 5 feet (1525 mm) long, measured along the centre line, between them. A curved ramp may wind up to four times round.

In {{ui:Properties}} a curved ramp has **Radius**, **Way round**, **Slope** or **Angle swept**, and shows the slope at its inner edge; changing any of them draws it again. In the IFC file it is an IfcRamp (spiral ramp) of IfcRampFlight (spiral) solids and landing slabs.

## The cut in the floor above

You draw the ramp; the opening above it is worked out for you. With **Cut the floor above** ticked (it is, for a ramp you draw), every floor on a higher level is cut over the part of the ramp where the space between the ramp and the underside of that floor is less than the **Headroom** you type. It works on floors made with {{ui:Floor}} and floors drawn by their outline, drawn before or after the ramp. Change the ramp, its headroom or the floors and the cut follows; untick the box or delete the ramp and the floors are whole again. The plan of the level above shows the cut dashed. The starting headroom of 7 feet is a figure of ours, not from a standard.

What it does not do: floors on the ramp's own level (a platform the ramp climbs to) and flat roofs are never cut; the cut is the ramp's width, with no extra margin; walls, ceilings and beams in the way are not cut or reported; and the floor's net area in schedules is not reduced by a stair or ramp opening. A ramp made before this version, or made by an add-on, cuts nothing until you tick the box.

## What you should see

- Each floor, opening and ramp is one step: {{key:Mod+Z}} takes it back.
- On the plan, a drawn floor's outline (an opening is drawn crossed), and a ramp's outline, flights, landings and an arrow up with its slope.
- Properties for a drawn floor (kind, use, thickness, top, area, corners, simplify, openings); grips on a picked floor and for a ramp (width, top, rise, slope or length; a curved ramp adds radius, way round and the slope at the inner edge); {{key:Delete}} removes either.
- A ramp to the level above, straight or curved, follows that level when its height changes.
- In the IFC file: a drawn floor is a slab (IfcSlab, a floor, a landing or, with the use **Flat roof**, a roof: PredefinedType ROOF, named "Flat roof", marked as outside) with its openings cut out (IfcOpeningElement); a ramp is IfcRamp made of sloped flights (IfcRampFlight) and landing slabs, with its slope and width.

:::note
Floors drawn this way stay where you drew them. Floors made with {{ui:Floor}} follow the rooms when the walls move: see [Rooms, floors, ceilings and roofs](topic:floors-and-roofs).
:::
