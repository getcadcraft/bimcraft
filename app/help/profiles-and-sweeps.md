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

## What you should see

The trim stands in the 3D model with mitred corners. On the plan its outline is drawn thin, below the cut plane for a skirting and as something above the cut for a cornice. The panel lists each sweep with its length and the total per profile and material. The schedule list also has **Trim sweeps**: count and length per profile and material.

## Good to know

- **A sweep is not the finish of a room.** The skirting in [Room finishes](topic:room-finishes) is a name and a height used for quantities; it has no shape and stays as it is. A sweep has the shape you drew, and it is a separate element. If you use both for the same wall, the skirting is counted twice in your schedules.
- A sweep keeps the room, walls, floor or roof it was made on. When one moves, changes height or gains a door, the sweep is built again in the same Undo step. If the host is deleted the sweep stays where it was and the panel says **host lost**.
- Changing and saving a profile also rebuilds every sweep that uses it. A profile that sweeps still use cannot be deleted.
- Profiles are kept in the project file. **Save to file** and **Load from file** exchange them in our own small file.
- In IFC a sweep is a covering (a skirting board at a wall foot, else a molding) with its closed mesh as its shape, so other programs show it. Opened again here it stays a sweep.
- Not worked out: the cut shape of a profile in drawn section views (the 3D section clips the mesh), using a profile as the section of a beam, column or rail, sweeps along curved walls checked on the plan, very long runs. A verge follows the roof slope with the profile kept upright.
- Wall finishes drawn with the **Wall finishes** tool are another thing: see [Wall finishes](topic:wall-finishes).
