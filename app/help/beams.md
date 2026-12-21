---
title: Beams
summary: Draw concrete, steel and timber beams between two points or along an arc, pick steel sizes from the section catalog, set the top of the beam, and get typed beams in the IFC file.
section: tasks
order: 32
keywords: cut back at columns, beam at column, column face, gap, cut length, beam, beams, girder, joist, lintel, steel beam, concrete beam, timber beam, glulam, steel section, I beam, W shape, IPE, HEA, HEB, UB, UC, channel, angle, hollow section, HSS, structural frame, framing, IfcBeam, IfcBeamType, profile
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

### A curved beam

Next to the kind, choose {{ui:Arc}} instead of {{ui:Straight}} for a bay front, a curved balcony edge or a ring beam. Click the start, click the end, then click a point the beam passes through: the preview follows the pointer and shows the length along the arc and the radius. A point on the line between the ends makes no beam, and an arc that turns more than three quarters of a circle is refused. {{key:Esc}} goes back to the start.

A curved beam has the same type, section, level and offset as a straight one and keeps its section upright along the arc. Click it, then type a new {{ui:Radius}} in **Properties**. {{ui:Move}}, {{ui:Copy}}, {{ui:Rotate}} and {{ui:Mirror}} take it as they take a straight beam (a mirror runs the arc the other way round). The {{ui:Beams}} schedule counts its length along the arc and its volume from that length. In the saved IFC the body is swept along the arc in short straight pieces, so the chord error stays under half a millimeter.

## Change a beam

Click a beam on the plan with {{ui:Beam}} on, or in the 3D view or the model tree with any tool. **Properties** shows its kind, its section or its width and depth, where its top is, its length and its type. Change any of them; pick several beams to change them together. {{key:Delete}} removes it.

A beam whose top is at the level above follows that level when its height changes.

## A sloped beam

For a ramp, a sloped roof frame or a sloped parking deck, make one end of a beam higher than the other.

1. Select the beam and type a length in {{ui:Far end higher by}} in **Properties**: `400` puts the far end 400 above the start; a negative number puts it lower; `0` makes it level again. To draw several sloped beams, type the number in the same field of the {{ui:Beam}} tool options before you draw them.
2. **Properties** then shows the true length along the slope, the slope as an angle and as a ratio, such as `3.8° (1 : 15)`. The length, volume and weight use the true length. The span stays the length on the plan.

The start of the beam stays at the top you set (the level above, or a height); the far end is the rise higher. The ends are square to the beam, not plumb, and a section along the beam shows it sloped. On the plan a small arrow at the middle points to the higher end.

What does not go with a slope:

- A sloped beam can rise at most 45°; more is refused.
- A curved beam cannot be sloped, and the field is not offered for it.
- A sloped beam is not cut back at columns, whatever the cut-back switch says: it keeps its full length. The end grips on the plan move the ends along the plan and keep the rise.

In the file, the rise is kept in the beam's own property set and the slope angle is written in `Pset_BeamCommon`. An older BimCraft opens the beam level and remakes it level if you edit it. Programs that read the beam's shape see it sloped.

## Beams at columns

In the lab build (0.14) a beam stops at the face of a column. Draw it from column center to column center as usual: a beam 6000 long between two columns 400 square is drawn, listed and exported 5600 long. Where a beam runs on through a column, it is left open for the column's width.

- **Cut beams back at columns** (in a beam's Properties) is a setting of the whole building. It is on in a new building and off in a building made before this setting; switch it on there if you want it. Changing it changes every beam in the building, in one step.
- **Gap at column** leaves that much more space at each column face. It starts at 0 and also applies to every beam.
- **Column at start** and **Column at end** are one beam's own answer: as the building, cut back, or do not cut. The start is the end you clicked first.
- The plan, the 3D view, sections, the {{ui:Beams}} schedule and the saved IFC use the cut length. The beam's two end points do not move, and frame analysis keeps the line from end to end.
- A column counts when the beam's center line enters it and their heights overlap. Beams are cut square: they are not coped to the shape of a steel column, which is measured by the box around its section.
- {{ui:Audit}} lists a beam end that stops within 300 mm of a column face without touching it.

A curved beam is not cut back at columns, and cannot be split yet.

To see how far each end sits on its wall, column or girder, and which ends sit too little, see [Beam bearing](topic:design-checks#beam-bearing).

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

The section can also be a profile you drew: pick {{ui:Drawn profile}} in the kind list. A section line through such a beam cuts it to the profile's true shape, hatched by its material. See [Profiles and sweeps](topic:profiles-and-sweeps). Ready precast shapes (tees, hollow-core plank, ledger beam, I girder) are made from typed sizes under [Precast shapes](topic:profiles-and-sweeps#precast-shapes).

:::note
Beams along splines, a sloped curved beam, and cuts or copes where one beam meets another are not drawn here yet. Steel connections are detailed in DetailCraft.
:::
