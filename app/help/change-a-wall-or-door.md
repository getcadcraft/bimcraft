---
title: Change a wall, door or window
summary: Click a drawn wall, door or window and change its type, size, height or place in Properties, or drag it in the plan; each change is one undo step.
section: tasks
order: 18
keywords: taper, tapered wall, wall thicker at one end, two thicknesses, thickness at start, thickness at end, survey, existing building, leaning wall, stepped wall, split wall, dimensions in elevation, dimensions in 3D, click a figure, type a dimension, temporary dimension, exact distance, square up, square, 90, right angle, skew, angle, ortho, room size, inside face, outside face, measure from, move distance, typed distance, curved, arc, arc height, radius, location line, justification, change, edit, properties, wall type, thickness, length, height, base offset, top, level, flip, outside, door size, window size, sill, distance, move, grip, drag, change type, several
---

## What you'll do

Change what you drew: pick a wall, door or window, then type a new number in **Properties** or drag it in the plan. The plan and the 3D view follow, the corners join again, and doors and windows stay in their walls.

## Change a wall

1. With {{ui:Draw}} on and {{ui:Select}} on, click the wall in the plan (or in the 3D view).
2. **Properties** shows a box with the wall's numbers. Change one and press {{key:Enter}}:
   - **Wall type**: another of the starter types. The thickness and the layers change with it.
   - **Thickness**: any thickness. The type keeps its other layers and its main layer (the studs or the block) takes the difference, for example "Exterior 2×6, 200 mm".
   - **Measure from**: **Center line**, **Inside face** or **Outside face**. **Length** and **Room size** read and set from it. Outside face is what the plan's dimensions show.
   - **Length**: the wall's end moves along its line. The wall joined at that end moves square to itself and keeps its angle.
   - **Room size** (when there is a parallel wall across the room): type the size you want. This wall moves square and the joined walls stretch to follow.
   - **Move square**: type how far to move the wall square to itself: a plain number moves it out, a minus number moves it in.
   - **Angle to joined wall**: the angle to the wall joined at its start. Type 90 to set it square. A wall joined to nothing shows **Direction**, in degrees from east.
   - {{ui:Square up}}: turns the walls connected to this one back to right angles, along the direction most of their length runs in. It works on the whole connected room or layout, whichever of its walls you pick. A wall more than 10 degrees off a right angle stays as it is, so one set at 45 degrees is safe. One {{ui:Undo}} takes it all back.
   - **Wall height**: **Up to the level above** follows that level, **Up to Level 3** (and any level further up) makes a wall that runs through the levels between; typing a height then sets how far below or above that level the top is. **Fixed height** keeps the number you type. **Runs through** lists the levels such a wall passes: it is drawn lighter in their plans, rooms there close against it, and doors and windows can be placed in it from those plans. It is moved and reshaped on the level it starts on.
   - **Base offset**: how far above the level the wall starts. Its top stays where it was.
   - **Outside**: {{ui:Flip}} puts the outside layers on the other face.
   - **Location line**: **Center line**, **Outside face**, **Inside face**, **Left face** or **Right face**. Changing it moves nothing. Later, when the wall gets thicker (by type or **Thickness**) or its outside is flipped, the location line stays put and the wall grows or flips around it. A straight wall meeting it at a corner follows, so the corner still closes. The picked wall's location line is drawn dashed in the plan. Pick several walls to set it for all of them.
   - **Arc height** (curved walls): how far the middle bows off a straight line. 0 makes it straight; a negative value bows it to the other side. The radius shows beside it.
3. Each change is one step in **Changes**; {{ui:Undo}} takes it back.

## A wall thicker at one end (modeling an existing building from a survey)

An old wall is seldom the same thickness all along: its outside face runs straight while its inside face leans or steps. A wall here can have **two thicknesses**, one at its start and one at its end. One face stays straight and in place (the face of its location line, or the outside for a center-line wall); the other face runs straight from the one thickness to the other.

**Taper by typing.** Pick the wall. In **Properties** type **Thickness at start** and **Thickness at end**, for example 300 and 450. **Thickness** then reads "300 to 450". The wall moves over so the straight face stays where it was, and the walls joined to it follow. **Back to one thickness** returns it to its type's thickness, again with the straight face in place.

**Taper by grip, onto a survey line.** With the wall picked, a grip stands on the free face at each end. Drag it square to the wall: the thickness shows while you drag, and the face catches the lines you drew, the faces of other walls and the lines of the drawing under the plan (put your survey under the plan first). Or hold the grip and type the thickness. Each change is one undo step.

**A stepped face: split the wall.** A face that steps cannot be one straight line, so use **Split wall** at each step: each piece gets its own two thicknesses (the wall's thickness at the cut), the straight face stays in one line, and the corners where the pieces meet close. Give each piece the thicknesses of your survey. Two pieces of a tapered wall cannot be joined back into one wall.

**Corners.** A tapered wall meets its neighbors at L and T corners and in line like any wall; the joint follows the slanted face. A tapered wall always takes the plain mitre (the butt and square-off join styles need parallel faces).

**Doors and windows.** A door or window in a tapered wall takes the wall's thickness where it stands (at the middle of the opening): its frame, the cut through the wall and the symbol in the plan all use that depth, and it sits on the middle between the two faces there. Schedules and the 3D view show the same.

**What the numbers say.** Areas and volumes come from the true shape (the average thickness times the length). The walls schedule lists a tapered wall on its own line as "300 to 450". In a wall with layers the finishes keep their thickness and the core takes the variation; if the finishes alone are thicker than the thin end you typed, the change is refused and says so. A thickness must be between 20 and 2000 mm.

**Limits.** A curved wall has one thickness (split it into straight walls to taper them). In the wall type, **Walls of this type may vary in thickness** is on for every type; turn it off to lock the two fields and the grips for walls of that type. The saved file holds the true shape, so other programs read the taper; an older build of this app opens the file and shows one thickness (the average).

## Click a figure and type it

Pick one wall and its figures turn into fields. The plan shows the distance from the wall to the nearest parallel wall on each side (and the wall's length, when the plan's own lengths are switched off); the length figures the plan already draws beside each wall work the same way.

1. Click the figure. A white field opens on it.
2. Type the length you want, in the units chosen on the toolbar (`3000`, or `10'-0"` in a feet-and-inches drawing), and press {{key:Enter}}. {{key:Esc}}, or a click elsewhere, leaves it as it was. A [second unit](topic:plan-dimensions#a-second-unit-in-brackets) the drawing shows in brackets is not part of what you type.
3. A **distance** moves the wall square to itself and the walls joined to it follow, so the corners stay closed; the other wall stays where it is. A **length** moves the wall's end, as the **Length** box does.

The figures read and set what **Measure from** says (center line by default; see above). One undo step. A pinned wall, or one a lock holds, refuses with the message that says why.

In the lab, a picked door or window shows its distances along the wall on the plan too, to the wall's ends, the next openings and a wall that butts in; click one and type to move it: see [The figures on the walls of the plan](topic:plan-dimensions#the-figures-on-the-walls-of-the-plan).

In the lab, elevations, sections and the 3D view have figures too: see [Click a figure and type](topic:edit-in-elevations#click-a-figure-and-type).

## Drag a wall in the plan

When one wall is picked, it shows three grips: a square at each end and a circle in the middle.

- Drag an end to make the wall longer, shorter or turn it. It snaps like the Wall tool, and catches square to the wall joined at its other end when you are within 3 degrees; {{key:Shift}} keeps it on the plan's axes.
- The walls joined at the end you drag keep their angle: their ends slide along their own lines to meet the wall's new line, so nothing goes sloped. Hold {{key:Mod}} for a free drag (the joined wall's end comes with yours and that wall turns), or {{key:Alt}} to break the joins at this wall.
- Drag the middle to move the whole wall square to itself, whichever way you drag. Its corners slide along the joined walls, so those walls keep their angle.
- Hold {{key:Mod}} while dragging the middle for a free move, when you do want to break the angle. {{ui:Square up}} brings it back.
- While a grip is held, type a distance and press {{key:Enter}} (or let go): the wall goes exactly that far, the way you were dragging, and the number shows beside the wall as you type. This works in the ribbon layout too. {{key:Esc}} drops the move.
- A picked curved wall shows grips at its ends and a round grip at the middle of its arc. Drag the round grip to bend it.
- Doors and windows stay in the wall. A wall too short for what it holds is refused with "It doesn't fit in that wall."

## Change a door or window

1. Click the door or window in the plan.
2. In **Properties**: **Type** (another door or window of the same kind), **Width**, **Height**, **Sill** (windows), **From the start** and **From the end** (the distance from each end of the wall face to its edge), **Hinges** {{ui:Flip}} (doors with one leaf and casement windows; sliding, pocket, barn and bifold doors say **Opens to** instead; fixed, hung and picture windows and double doors have none), and **Swings to** (doors) or **Frame side** (windows) {{ui:Flip}}.
3. Or click the place in the **Picture** in Properties where the hinges and the swing should be: see [Doors and windows](topic:doors-and-windows).
4. Or drag it along its wall, or onto another wall: see [Doors and windows](topic:doors-and-windows).
5. Or give it a **Style**, a named set of settings used on many doors or windows and changed in one place: see [Styles](topic:doors-and-windows).

## Replace a door, a window, a wall or a piece of furniture

In the lab. To turn a door you placed into a window (or into another kind of door), pick it and choose {{ui:Replace…}}: in the right-click menu, in the {{ui:Modify}} menu, or in the command list. One list opens for what you picked, grouped by kind, and each choice shows the size it would give:

- **Doors**: any door type, any window type, or a plain wall opening.
- **Windows**: any window type, any door type, or a plain wall opening.
- **Walls**: {{ui:Replace…}} opens {{ui:Swap type}}, the same list as before.
- **Furniture**: another piece of the starter furniture, in the same place, turned the same way, on the same level.

The new one stays in the same wall, on the same center. It keeps its width and height when the new type allows them (a type allows from 40 % to 250 % of its own size); otherwise it takes the type's own size, and the list shows that size before you choose. A door that becomes a window gets the window's usual sill, and the window is never taller than the door was; a window that becomes a door stands on the floor. The hinge side is kept between doors. Pick many and they all change in one step: {{ui:Undo}} takes them all back. If the new one would not fit in the wall or would reach another opening, nothing changes and the status line says why.

After a replace the new elements are picked and **Properties** shows them. {{ui:Change to window}}, {{ui:Change to door}} and {{ui:Change to opening}} in the right-click menu do the quick versions without the list (the first window or door type); they work in the plan and in the 3D view.

## Change an opening to a door or window, and back

In the lab. A wall can have an opening with no door or window in it: see [Shape a wall](topic:wall-shape). It changes in one step:

- **Opening to door or window**: right-click the opening's gap in the plan and pick {{ui:Change to door}} or {{ui:Change to window}}, or use the same buttons under the opening in the wall's **Properties**. The default door or window type is placed at the opening's width and height. A door stands on the floor.
- **Door or window to opening**: right-click it and pick {{ui:Change to opening}}. The door or window is removed and the hole stays.

A door or window has a flat head: a shaped head becomes flat, and the opening's reveal finish and lintel are removed. The status line says so, and {{ui:Undo}} brings the opening back as it was. The three commands are also in the **Modify** menu and the command line.

## Draw another one like it

Drew a block wall, 2.7 m high, on its inside face, and want three more? Pick it and press {{ui:Create similar}} (in **Properties**, on the model bar, or {{key:Shift}}+{{key:C}}). The tool that draws that kind of element starts with the settings of the one you picked, and the status line says what was taken over:

- **Wall**: type, height (or "up to the next level"), location line (center, inside face, outside face), outer side and straight or curved.
- **Door** and **Window**: type, width, height, the sill of a window, the hinge side and the swing side.
- **Floor**: type, thickness, whether it covers one room or the whole building, slab or framed.
- **Column**: shape, size or steel section, material, base offset, and its height or "up to the next level".
- **Beam**: concrete, timber or steel section, size, and its top.

Then draw as usual. The settings stay as they were taken over until you change them, as if you had set them by hand. {{key:Esc}} leaves the tool, and {{ui:Undo}} takes back only what you drew.

Nothing is started when nothing is picked, when a wall and a door (or any two kinds) are picked together, or when the element comes from a file made in another program. A room, ceiling or roof has no settings to copy yet, and a door or window placed from the Library is put down from the Library.

To change elements already drawn so they match one, use [Match properties](topic:edit-elements#match-properties).

## Change several at once

Pick several walls (or several doors, or several windows) with {{key:Shift}}+click or {{key:Mod}}+click. **Properties** offers what they share: **Change type…**, the height, the size. One change sets all of them, and one {{ui:Undo}} takes all of it back.

## Good to know

- The numbers show in the {{ui:Units}} chosen on the toolbar.
- Walls, doors and windows from other programs show their IFC data in **Properties** as before, without this box.
