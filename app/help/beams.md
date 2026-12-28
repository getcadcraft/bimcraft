---
title: Beams
summary: Draw concrete, steel and timber beams between two points or along an arc, pick steel sizes from the section catalog, set the top of the beam, and get typed beams in the IFC file.
section: tasks
order: 32
keywords: beam system, parallel beams, beams at spacing, purlins, secondary beams, fill with beams, blockout, blockouts, opening through a beam, hole in a beam, column through a beam, pipe through a beam, cut back at columns, beam at column, column face, gap, cut length, beam, beams, girder, joist, lintel, steel beam, concrete beam, timber beam, glulam, steel section, I beam, W shape, IPE, HEA, HEB, UB, UC, channel, angle, hollow section, HSS, structural frame, framing, IfcBeam, IfcBeamType, profile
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

## Blockouts: openings through a beam

A {{ui:Blockout}} is a box opening cut through a beam at a place you type, so that a column or a pipe passing through it is not a clash.

1. Select one straight, level beam. In {{ui:Properties}}, press {{ui:Add}} under {{ui:Blockouts}}. A box 400 by 400, through the whole beam, is placed at the middle.
2. Type {{ui:From the start}} (the distance to the middle of the box), {{ui:Length along}}, {{ui:Width across}} and {{ui:Offset across}} (positive is to the left, going from the start to the end). On a double tee, the offset puts the box on a stem.
3. {{ui:Depth}}: {{ui:Through}} goes through the whole height. {{ui:To a depth}} takes {{ui:Deep}} and {{ui:Below the top}}.
4. {{ui:Remove}} takes one blockout away. Every step is one step in Undo.

The hole shows in 3D, and as a dashed rectangle on the plan. The beam's {{ui:Volume}}, the {{ui:Beams}} schedule, the quantities and the weight leave out only the material that is really cut away: a box larger than the section takes only the section, and two boxes that overlap count once. A change of size makes the hole again.

A copy, a mirrored copy (the offset flips) and a copy to another level keep the blockouts. Splitting a beam gives each blockout to the part that holds its middle. The distance is measured from the start, so moving the start of the beam moves the blockouts with it. A beam is not cut back at a column that stands wholly inside a blockout going through its whole height.

A curved or a sloped beam takes no blockout, and {{ui:Add}} is off with the reason. A blockout that lies beyond the ends of the beam, or outside its cross-section, is refused. A beam can have 24. In the IFC file each blockout is an opening element that voids the beam.

:::note
On a section with cores, such as a hollow-core plank, the hole is cut and the volume is right, but the picture does not close every face inside the hole.
:::

## A beam system

A {{ui:Beam system}} fills a floor or an outline with parallel beams and keeps them as one element that lays itself out again. Use it for a row of secondary beams or purlins that you would otherwise draw one by one.

1. Choose {{ui:Build}} › {{ui:Beam system}}, or type `Beam system` in the Command box at the bottom and press {{key:Enter}} (use the Command box in the ribbon layout). The options hold the layout and the same beam type as the {{ui:Beam}} tool.
2. Click a floor. The beams are shown dashed before you click. They stop at the floor's openings, their tops are under the floor, and they follow the floor when it changes.
3. Or click anywhere that is not a floor (or tick {{ui:Draw an outline}}) and draw a polygon. Click the first corner, double-click or press {{key:Enter}} to close it; {{key:Backspace}} takes a corner back and {{key:Esc}} cancels.

The layout:

- {{ui:At a spacing}}: the first beam is {{ui:Start offset}} from one edge, then one every {{ui:Spacing}}. No extra beam is added at the far edge.
- {{ui:By count}}: that many lines of beams, evenly between the edges.
- {{ui:Direction}}: along the longest edge, or at an angle you type.
- {{ui:End offset}}: each beam stops that far short of the outline and of openings, at both ends.
- {{ui:Shortest beam}}: shorter pieces are left out; **Properties** says how many.

Click any of its beams to pick the system. **Properties** changes the layout, the beam type and where the tops are; each change lays the beams again and is one step in Undo. {{key:Delete}} asks, then removes the whole system. One beam of a system cannot be changed or deleted by itself. If the floor is deleted, the beams stay on the outline it last had. The {{ui:Beams}} schedule counts each beam once.

In the IFC file the system is one element assembly made of ordinary beams.

### Worked example: beams under an L-shaped floor

In the lab build. You draw a floor, fill it with beams, then change the layout.

1. Make a new building with two levels, 3000 apart, and set {{ui:Entry units}} to millimeters. On the plan of Level 1, draw a floor with {{ui:Floor by outline}}: an L about 8000 wide and 8000 high, with a 4000 by 4000 corner left out. Click the first corner again to close it.
2. Type `Beam system` in the Command box and press {{key:Enter}}. Move the pointer over the floor: the beams show dashed, with their number beside the pointer (13 on a floor of this size, at a spacing of 600).
3. Click the floor. Choose {{ui:Modify}}, then click one of the beams: {{ui:Properties}} shows the system, with {{ui:Outline}} set to follow the floor and the number of {{ui:Beams}}.
4. Set {{ui:Layout}} to {{ui:By count}} and type `7` in {{ui:Count}}. Seven beams are spread evenly between the edges.
5. Set {{ui:Direction}} to {{ui:At an angle}} and type `45` in {{ui:Angle (°)}}. The beams turn and are cut to the L again. {{key:Mod+Z}} takes each change back, one at a time.

Now change the floor's outline: the system is laid out again to fit it.

:::note
An older BimCraft shows these as ordinary beams that do not lay out again. Moving, turning or copying a whole system, and copying it to other levels, are not built yet. Nothing is designed or checked.
:::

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
Beams along splines, a sloped curved beam, blockouts in a curved or sloped beam, and cuts or copes where one beam meets another are not drawn here yet. Steel connections are detailed in DetailCraft.
:::
