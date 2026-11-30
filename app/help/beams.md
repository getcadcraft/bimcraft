---
title: Beams
summary: Draw concrete, steel and timber beams between two points, pick steel sizes from the section catalogue, set the top of the beam, and get typed beams in the IFC file.
section: tasks
order: 32
keywords: beam, beams, girder, joist, lintel, steel beam, concrete beam, timber beam, glulam, steel section, I beam, W shape, IPE, HEA, HEB, UB, UC, channel, angle, hollow section, HSS, structural frame, framing, IfcBeam, IfcBeamType, profile
---

## What you'll do

Draw the beams of a frame on the plan: between columns, along grid lines or over walls.

## Draw a beam

1. Turn on {{ui:Draw}}, go to the level whose columns and walls carry the beam, then choose {{ui:Build}} › {{ui:Beam}}.
2. Choose the kind:
   - **Concrete**: a rectangle. Type its width ({{ui:W}}) and depth ({{ui:D}}).
   - **Steel section**: pick the family (W, S, C, L, HSS and Pipe from the AISC tables; IPE, HEA, HEB and UPN from EN 10365; UB, UC, PFC, angles and hollow sections from the UK tables), then the size.
   - **Timber**: a rectangle, as concrete.
3. Choose where the top of the beam is: {{ui:Top at the level above}}, with an {{ui:Offset}} from it (type `-150` to put the top 150 below that level), or {{ui:Top at a height}} above this level.
4. Click where the beam starts, then where it ends. The tool snaps to grid crossings, to the centers of this level's columns and to walls. Hold {{key:Shift}} to keep it square. {{key:Esc}} cancels a beam you have started.

Each beam is one step: {{key:Mod+Z}} takes it back.

## Change a beam

Click a beam on the plan with {{ui:Beam}} on, or in the 3D view or the model tree with any tool. **Properties** shows its kind, its section or its width and depth, where its top is, its length and its type. Change any of them; pick several beams to change them together. {{key:Delete}} removes it.

A beam whose top is at the level above follows that level when its height changes.

## What you should see

- On the plan of its level: the beam dashed, because it is overhead, with its center line.
- In the 3D view: the beam with its real section; an I-beam shows its flanges and web.
- In {{ui:Schedules}} › {{ui:Beams}}: one row per type with the count, total length, volume and, for steel, weight.

## What's saved

Each beam is an IfcBeam with:

- a **type** (IfcBeamType) named after its size, such as `IPE300`, `W12x26` or `Concrete 300 x 500`, shared by every beam of that size;
- a **profile and material** on the type (an IfcMaterialProfileSet: for a steel section the parametric profile with its flange and web sizes; for concrete and timber a rectangle);
- Pset_BeamCommon (Reference, Span, LoadBearing) and base quantities (length, cross-section area, volume, and weight for steel).

Other BIM and analysis programs read the type, the profile and the material from these.

:::note
Beams are level: sloped beams, curved beams, and cuts or copes where beams meet are not drawn here yet. Steel connections are detailed in DetailCraft.
:::
