---
title: Profiles and sweeps: skirting, cornices, copings and gutters
summary: Draw the shape of a trim once, then sweep it along a room, picked walls, a roof's eaves, a floor edge or a path. The trim follows the building, stops at doors and is counted by length.
section: tasks
order: 23
keywords: profile, profiles, sweep, swept, skirting, skirting board, baseboard, cornice, coving, coping, gutter, trim, moulding, molding, architrave, miter, mitre, door gap, stop at doors, roof edge, eaves, verge, floor edge, path, profile view, insertion point
---

## What you'll do

Draw the outline of a trim, for example a skirting board 15 by 100, once. Then run it along the building: round a room, along the foot or top of walls, along the eaves of a roof, along a floor edge or along a path of your own. Each run is ONE element. It follows its walls when you move them, make them higher or add a door, it takes a material, it is counted by length in a schedule and it is written to IFC.

## Steps

1. Open {{ui:Draw}} › {{ui:Walls}} › {{ui:Profiles and sweeps…}}. A panel opens over the drawing.
2. **Draw a profile.** Click **New**, then use the Profile view:
   - **Line**: click points; the outline closes by itself.
   - **Rectangle**: click two corners, or type a width and a height and click **Make rectangle**.
   - **Arc**: click a side, then type its angle in degrees (positive bends it outwards to the left of the way the outline runs; 0 makes it straight).
   - **Move point**: drag a point. Type exact X and Y for a chosen point.
   - **Insertion point**: click where the profile sits on the host. The pink cross is that point: it lands on the wall face, at the foot or the top of the wall. Out from the wall is to the right, up is up.
   - **New hole** starts an inner loop for a hollow section.
   - **Snap** rounds clicks to a step you choose.
3. Type a **Name** and click **Save profile**. A profile that crosses itself, or has an inner loop outside the outline, is refused with a sentence and nothing changes.
4. **Or start from a line.** Draw a closed model line on a work plane, choose it in the list and click **From a model line**.
5. **Sweep.** On the right, choose the profile and what to run along:
   - **Round a room**: every wall face of the chosen room, mitred at inside and outside corners, at the **Wall foot** or the **Wall top**.
   - **Picked walls**: pick walls on the plan first, then choose the face (outside, inside, left or right of each wall).
   - **Roof edge**: the **Eaves** (for a gutter) or the **Verge** of a roof.
   - **Floor edge**: round the outline of a floor, at its top or bottom.
   - **Path**: type points, one per line as x, y, z, or choose a model line.
6. Tick **Stop at doors** to leave a gap where a door or window opening reaches the trim. It is ticked for the wall foot, off at the wall top. Set **Offset up** and **Offset out**, **Flip** to put the profile on the other side of the face, and a **Material**. Click **Sweep**. It is one step in Undo.

The starting profiles (plain skirting, rounded skirting, cove cornice, flat coping, half-round gutter) are our own drawings. Change a copy of one; a starter itself stays.

## Precast shapes

Next to **From a model line**, **Precast shape…** opens a small form in place. Pick the kind: **Double tee**, **Single tee**, **Hollow-core plank**, **Inverted tee beam**, **Ledger beam** or **I girder**. Type each size (the form follows your units), watch the picture and the section area under it, and change the name if you like (it starts as, for example, "Double tee 2400 x 600"). **Add** puts the profile in the project as one step in Undo and selects it; **Cancel** closes the form. A shape that cannot be made shows the reason in words and keeps **Add** off, for example stems wider than their spacing, cores closer than 25 mm to each other or to a face, a ledge as deep as the beam, or a unit wider than 4 m.

The shape hangs from its top (the top face is at y = 0) and is centered on the middle line. The hollow-core cores are real holes in the profile, so a section line through such a beam shows them open, and the area and the volume are those of the concrete only. The side key of a plank is a small groove along each side edge; type 0 for none.

The made profile is an ordinary profile: edit it in the Profile view, use it as a **Drawn profile** in the Beam and Column tools, and its section area and volume come out in the beam and column schedules.

The sizes you see when the form opens are starting values to type over, not a maker's or a standard's table, and there is no list of named sizes. There are no strands or reinforcement in these shapes.

A beam with a precast section can carry box openings for columns and pipes: see [Blockouts](topic:beams#blockouts-openings-through-a-beam).

## A ceiling cove with a light strip

At the top of the panel, **Ceiling cove with a light strip** makes a lit cove in one step. It is our own profile, a trough with a lip, swept round a room or along the walls you picked, a **Drop below the ceiling** under the top of the wall (at least 170 mm, so the lip stays below the ceiling), with mitred corners.

1. Choose **Round the room** and the room, or **Along the picked walls** after picking walls in the plan.
2. Type the **Drop below the ceiling**. Tick **Light strip in the cove** and set **Light on**, the **Colour temperature (K)**, 2200 to 6500, and the **Brightness (%)**.
3. Click **Make the cove**. The cove and its strip are made together as one step in Undo.

The cove is one covering element and the strip is a second, thin one laid in the trough, so each has its own length in the Trim sweeps schedule. **Apply** in the list of coves changes the drop (both parts follow) and the light, and **Remove** takes the cove and its strip away together. A cove follows its room like any sweep.

You can see it in the ceiling plan (the outlines of the cove and the strip), in a section line across the room (the true cut shape of the trough and the strip) and in 3D. A strip that is on shows in its colour temperature in the 3D view as a glowing colour (the 3D view does not cast light from it). In a rendered picture the strip lights the room through a few small lights placed along it, pointing up at the ceiling, with the strip's colour and brightness; the picture's renderer does not treat the strip's own surface as a light, so a strip that is off adds no light and the surface itself does not glow in the render. They show as lights named Light strip in the render dialog.

## What you should see

The trim stands in the 3D model with mitred corners. On the plan its outline is drawn thin, below the cut plane for a skirting and as something above the cut for a cornice. The panel lists each sweep with its length and the total per profile and material. The schedule list also has **Trim sweeps**: count and length per profile and material.

## Good to know

- **A sweep is not the finish of a room.** The skirting in [Room finishes](topic:room-finishes) is a name and a height used for quantities; it has no shape and stays as it is. A sweep has the shape you drew, and it is a separate element. If you use both for the same wall, the skirting is counted twice in your schedules.
- A sweep keeps the room, walls, floor or roof it was made on. When one moves, changes height or gains a door, the sweep is built again in the same Undo step. If the host is deleted the sweep stays where it was and the panel says **host lost**.
- Changing and saving a profile also rebuilds every sweep, beam and column that uses it. A profile that sweeps, beams or columns still use cannot be deleted.
- **A drawn profile as the section of a beam or column.** In the {{ui:Beam}} tool pick {{ui:Drawn profile}} in the kind list, then the profile; in the {{ui:Column}} tool pick {{ui:Drawn profile}} in the shape list. The outline is extruded along the beam or up the column, centered on its box (the insertion point of the profile is not used for these). A hole in the profile stays a hole. The schedules keep the length, section area and volume; in IFC the section is an arbitrary closed profile (with voids when it has holes) and the type carries the profile's name; opened again here the member keeps its profile.
- **A drawn profile as the rail of a railing.** Select the railing; in Properties pick the profile in {{ui:Rail section}} ({{ui:Square (plain)}} is the usual rail). The profile is centered on the rail line and runs along each rail, up and down with a sloped rail; the posts and balusters stop at the underside of the rail. When you save the profile with changes, the rail is built again from it. The rail's length, section area and volume are in the railing's quantities. Taking the profile away brings back the square rail only if you choose it; a profile still in use cannot be deleted.
- **Which elements use a profile.** If you try to delete a profile that trims, beams, columns or railings still use, the refusal lists them by name, so you know what to change first.
- **Trims in section views.** Where a section line crosses a swept trim (skirting, cornice, coping, gutter) the section draws the profile's true cut shape, hatched by the trim's material (wood: diagonal lines, plaster, stone and tile: crossed lines, concrete: dots), on screen, on a sheet and in the PDF. Beams and columns that use a drawn profile are cut and hatched the same way. Beyond the cut the trim stays as projected lines.
- **Show trims on a plan.** The plan's view bar has a **Show trims** tick (on by default). Turn it off to hide the trim outlines in that plan view only; the choice is kept with the view in the file, is one undo step, and trims stay in 3D, schedules and sections.
- **Units of its own.** Click a sweep in the 3D view and choose from the {{ui:Units}} list in {{ui:Properties}}, as for [any other element](topic:plan-dimensions#units-of-one-object). Its length here and in its {{ui:Properties}} is then in those units, and in **Trim sweeps** sweeps in other units get a line of their own. A ceiling cove and its light strip take the same units, whichever you click, and the drop in the list of coves is typed in them. Profiles are always in the drawing's units.
- Profiles are kept in the project file. **Save to file** and **Load from file** exchange them in our own small file.
- In IFC a sweep is a covering (a skirting board at a wall foot, else a molding) with its closed mesh as its shape, so other programs show it. Opened again here it stays a sweep.
- Not worked out: sweeps along curved walls checked on the plan, very long runs, a drawn profile with a hole used as a column (built, not yet checked on a real project). A verge follows the roof slope with the profile kept upright.
- Wall finishes drawn with the **Wall finishes** tool are another thing: see [Wall finishes](topic:wall-finishes).
