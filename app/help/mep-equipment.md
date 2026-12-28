---
title: MEP equipment with ports
summary: Place generic air handlers, fans, pumps, boilers, water heaters, terminal units, diffusers, grilles and tanks sized by the values you type, each with the pipe and duct connections other runs join.
section: tasks
order: 37
keywords: fill a room, grid of diffusers, grid of lights, ceiling grid layout, even spacing, connect radiators, heating zone, radiator valve, trv, lockshield, wall-hung boiler, wall boiler, combi boiler, manifold, distributor, underfloor heating manifold, underfloor heating, ufh, floor heating, radiant floor, heating loops, pipe loops, build 3d from drawing, cadcraft drawing, mep, equipment, air handler, ahu, fan, inline fan, pump, boiler, water heater, terminal unit, vav, diffuser, grille, register, tank, port, ports, connection, nozzle, neck size, hvac, plumbing, mechanical, ifc, ifcpump, ifcairterminal, ifcunitaryequipment, air handling unit, sections, free cooling, heat recovery
---

## What you'll do

Put the equipment at the ends of your pipes and ducts. Each piece is a generic shape sized by the values you type, with its connections as **ports**: where a pipe or duct joins it, which system, which way the flow goes, and what size. Pipes and ducts drawn from a port take its size and system and stay fixed to it: see [Connect pipes and ducts to equipment](topic:mep-connections).

:::note
This is a drafting and coordination aid, sized by an engineer. The equipment is not a maker's product: no capacities, weights or makers' connection sizes. Bring a maker's model from your MEP program as IFC when you need it.
:::

## Place a piece

1. Turn on {{ui:Draw}}, open {{ui:Build}} and choose {{ui:Equipment}}.
2. In the bar, pick the kind and type its sizes. Each kind asks for its own:

| Kind | You type | Its ports |
|---|---|---|
| Air handler | length, width, height; supply and return openings; coil pipe size and system; condensate size | supply duct out, return duct in, coil in and out, condensate drain |
| Inline fan | diameter, length, system | duct in and out |
| Pump | pipe size, system | inlet and outlet |
| Boiler | length, width, height, pipe size, gas size, flue diameter | heating supply out and return in, gas in, flue out |
| Water heater | diameter, height, pipe size, gas or electric | cold water in, hot water out (and gas in and a flue when it burns gas) |
| Terminal unit | length, width, height, round inlet, outlet width and height | supply air in and out |
| Diffuser | face, neck, system | its neck (air in) |
| Grille | face width and height, neck width and height, system | its neck (air out to the return or exhaust duct) |
| Tank | diameter, height, pipe size, system | inlet on top, outlet near the bottom |
| Radiator | length, height, depth, pipe size, system | flow in at the top of one end, return out at the bottom of the other |
| Convector / panel heater | length, height, depth, pipe size, system | flow in at one end, return out at the other |
| Manufacturer's family | the family (see [Pipe specs, valves, dampers and manufacturers' families](topic:pipe-specs)) | the ports its family was given |

3. Set **At**, the height of its base above the level. A diffuser's or grille's height is its face: type the ceiling height.
4. Type a **Tag** if you want one (`AHU-1`); the next piece of the same kind gets the next number.
5. Move the pointer over the plan: the footprint and its ports follow it. Press {{key:R}} to turn it 90°. Click where it goes.

Pipe sizes are steel pipe sizes (ASME B36.10M). A pipe drawn from a pump in another material takes the same nominal size in its own material.

## On a pipe or duct

A unit with two connections facing each other in line cuts a run and is connected on both sides: a pump, an inline fan, a condensate pump or trap, a convector, and a family of your own with two opposed connectors.

1. In the bar of {{ui:Equipment}} pick the unit, or drag it from the parts catalog.
2. Hold it over a pipe or duct. It turns along the run, takes the run's height and marks the two cuts.
3. Click. The run becomes two runs, each fixed to a port of the unit, in one step of Undo.

The unit takes the run's size and service where its kind comes in them. Its inlet goes upstream: the way the run was drawn, unless a port that one end of the run is fixed to says the flow runs the other way. Properties of the unit has {{ui:Turn round}}, which swaps its two ends and leaves the runs where they are.

Valves, welds and instruments beyond the cut stay where they are on the second run, and both runs keep the size, service, insulation, spec and slope of the first. The first run keeps its identity; the second is a new run.

Hold {{ui:Alt}} to place the unit freely, without cutting. A radiator, an air handling unit and a fan coil are not in line (their connections are at different heights, on the same side or more than two), so they are placed as they always were. Units are not cut into cable trays or conduits.

It is not placed, and a message says why, when:

- its connections are for pipes and the run is a duct, or the other way round;
- it cannot take the run's size or shape: add a reducer or a transition each side yourself (a terminal box has a round inlet and a rectangular outlet, so it never fits one run);
- the leg is too short, or you point too near a corner or an end of the run;
- the run is a riser or falls more than the joint tolerance over the unit's length: units go on level or gently sloped runs for now;
- a valve, a weld, an instrument or a branch is where the unit would go.

## Fill a room

{{ui:Fill a room}} puts an even grid of one ceiling item in a room: a diffuser, grille or other ceiling piece from the equipment bar (the button shows for kinds that mount at ceiling height), or any family from the {{ui:Family}} tool's bar, such as a light fitting of your own.

1. Choose {{ui:Equipment}} and the kind (for example {{ui:Supply diffuser}}), or choose {{ui:Family}} and the family.
2. Press {{ui:Fill a room}} in the bar, then click in the room.
3. In the box, choose {{ui:Spacing}} or {{ui:Count}}, and set {{ui:From walls at least}}, {{ui:From other ceiling items at least}} and {{ui:At most}}. {{ui:Line up with}} puts the rows along the room's {{ui:Longest wall}}, or the items in the middle of {{ui:Ceiling tiles}} when the ceiling has a tile grid.
4. Crosses on the plan show where the items will go. Press {{ui:OK}}. It is one undo step.

The items go at the height of the room's ceiling. A room with no ceiling gets them at the height in the equipment bar, or at the height the family's category mounts at. A spot nearer than you set to a wall, a shaft, a light, a diffuser or a sprinkler head is left out, and the line says how many were placed, how many were left out and why. Distances to other ceiling items are measured middle to middle. A grid larger than {{ui:At most}} (50 to start, 500 at the most) is cut to it, and the line says so.

Columns standing inside a room, and items placed from the Library without a family, are not seen, so check the plan around them.

The spacing is yours: no standard and no coverage rule is applied. The sprinkler and lighting add-ons keep their own layouts.

## Small air terminals

Four more kinds in {{ui:Kind}} are made like the diffuser and grille. All are saved as an IfcAirTerminal and each has one duct port.

- **Air valve, round**: a small disc valve with a round neck, at ceiling height (2700 mm) with the neck up. Fields: diameter, neck, system (exhaust by default; a supply valve takes air in, the others give it out). The neck must be at least 20 mm smaller than the diameter.
- **Filter grille**: a grille with a filter box of the chosen depth (25, 50 or 100 mm) behind its face, then the neck; at ceiling height, neck up, a return grille by default.
- **Register, sidewall**: stands upright on a wall at 2100 mm, face on the wall, the body going back and the duct port at the back, pointing along the wall's normal. Supply by default.
- **Wall cap, outside**: an upright plate on the wall with a hood sloping out on the outside and a round sleeve going back through the wall, with the port at the end of the sleeve. Exhaust by default; choose the **outside** system for fresh-air intakes.

The two upright kinds are turned to face the room with the rotation box; set their height in {{ui:At}}. A duct started on their port joins it. They appear in the equipment schedule with their sizes, and {{ui:Tag all untagged}} marks them as air terminals (with the airflow once one is set).

## Wall-hung boiler and manifold

**Wall-hung boiler:** a boiler that hangs on a wall. Its back is the wall face (turn it so the back is against the wall); it starts 1200 mm above the level (change Height) and has flow, return, gas, hot water cold in, hot water hot out, and a flue on top, all connected like any port. It is an IfcBoiler of type WATER with the object type "Wall-hung boiler". **Manifold:** a distributor with a flow bar and a return bar, 2 to 12 outlet pairs, and a main flow and return at one end; outlets are named flow-1, return-1 and so on. It is an IfcPipeFitting of type JUNCTION with the object type "Manifold", the class the refnet joint uses. Both are generic, sized by typed values; the engineer decides the real unit. Every piece of equipment, these two included, is listed in Schedules, MEP equipment.

## Connect radiators to a manifold

One manifold serves a zone: the generator feeds its inlet, and each radiator gets its own flow and return from it. Place the boiler, the manifold and the radiators (or convectors) on one level, then pick the manifold. In Properties, under {{ui:Connect radiators}}, choose the {{ui:Generator}}, tick the {{ui:Radiators}} of this zone and press {{ui:Connect}}. In one {{ui:Undo}} step the manifold takes one outlet pair per radiator (at least 2, at most 12; a manifold that already has pipes keeps its count and uses the free pairs), its inlet takes the generator's connection size, and the pipes are drawn and fixed to the ports. They run just above the level ({{ui:Flow pipe height above the level}}; returns a little higher) in right-angle legs. It is a first route: walls and other services are not avoided, and nothing is sized or balanced. Move or redraw what needs it, then use {{ui:Check connections}}.

## Underfloor heating from a manifold

Hang the manifold on a wall (its back on the wall face, facing into the room), pick it, and use {{ui:Underfloor heating}} in Properties.

1. Tick the {{ui:Rooms to heat}}: the rooms of the manifold's level, named or not. Where there is no room, press {{ui:Draw outline}}, click the corners of the area on the plan and press {{key:Enter}}.
2. Check the settings. They are starting values, not a design: use your own pipe maker's and engineer's figures.

| Setting | Starts at (metric; inch models) | What it is |
|---|---|---|
| {{ui:Pipe}} | 16 × 2 mm; PEX 1/2" | outside diameter × wall, or PEX in copper tube sizes |
| {{ui:Pipe spacing}} | 200 mm; 8" | the spacing the coil aims for; it is adjusted a little to fit each room |
| {{ui:Wall clearance}} | 100 mm; 4" | from the wall face to the center of the nearest pipe |
| {{ui:Smallest bend radius}} | 5 × the outside diameter | no bend is drawn tighter; changing the pipe sets it again |
| {{ui:Longest loop}} | 100 m; 300 ft | from the outlet and back; a bigger room is split into several loops |
| {{ui:Pipe height above the level}} | 40 mm; 1 1/2" | height of the pipe's center |
| {{ui:Pattern}} | Meander | or Spiral; in both, flow and return lie side by side |

3. Press {{ui:Generate loops}}. In one {{ui:Undo}} step each loop gets its own outlet pair: from the flow outlet down to the floor, through the doorways, round the room and back to the return outlet. A manifold with nothing on its outlets yet takes as many pairs as the loops need (12 at most); one that is already piped uses its free pairs. If it cannot be done without a crossing, a tighter bend, a longer loop or more pairs, nothing is drawn and the message says why.

Each loop is **one pipe** with curved bends: pick it to see its outlet, room, area, spacing, length and about how much of its floor it covers, and press {{key:Delete}} to remove it. {{ui:Remove this manifold's loops}} takes them all. Schedules, {{ui:Underfloor heating loops}}, lists every loop. In the IFC file a loop is an IfcPipeSegment (flexible segment; IfcFlowSegment in IFC2X3, with the bends as short straight pieces) connected to the manifold's ports.

What to look at before you use it:

- **No heat output, flow, pressure drop or balancing is worked out**, and nothing is checked against a standard.
- The spacing in the schedule is the one you set. In the coil the real distance is adjusted to the room: never under twice the bend radius, never more than a tenth over. Lead pipes run side by side 50 mm apart, with no sleeves or insulation drawn, and pass door jambs 75 mm or more from them.
- A room that the lead pipes only pass through, such as a hall by the manifold, may be only part covered; the message says so.
- Pipes keep off walls, columns, shafts, floor openings and other loops. Doors on curved walls are not used as a way through. Furniture, baths, kitchen units, stairs and ducts are not avoided: draw an outline of the free floor instead.
- Pipes run square to the manifold's wall, so a slanted or curved wall leaves a stepped edge.
- There are no edge zones with closer spacing, expansion joints or screed layers.
- Loops do not follow a manifold that is moved or changed: {{ui:Check connections}} lists them; delete them and generate again. Heat all the rooms of a manifold in one go where you can; loops added later must go round the ones already there.

## Build 3D from a CadCraft drawing

In the MEP ribbon, **Build 3D from drawing** reads a drawing made with CadCraft's MEP drafting add-on (a DXF, or a JSON list of its records) and places its equipment (radiator, boiler, wall-hung boiler, manifold, fan coil, air handler, chiller, tank, diffusers, grilles, registers) and its pipe and duct runs on the current level, in one {{ui:Undo}} step. Runs take the height the drawing stored, else the heights typed in the dialog (ducts 2700 mm, pipes 300 mm); run ends that were on an equipment port are joined to that port. The dialog lists what was left out and why: heat exchangers (no equivalent here), refrigerant and your own services (no system), and in-line symbols with no part here (unions, pumps, gauges and the like). Valve and damper symbols are placed on their runs where they were drawn: radiator valves (TRV and lockshield), gate, ball, globe, butterfly, check, balancing and control valves, strainers, volume and fire dampers. One with no room there is moved along its pipe to the nearest place it fits, or listed as left out. Check the result: it is a drafting aid.

## Weights

In the lab. A piece's {{ui:Properties}} also take its dry, fill and curb or base weight and show the operating weight; the list of all pieces is {{ui:Calculations}} › {{ui:Equipment weights}}. See [Equipment weights](topic:mep-calculations#equipment-weights).

## Outdoor air of a unit

An air handler, fan or terminal box can state the outside air it brings in: {{ui:Outdoor air (L/s)}} in {{ui:Properties}} (cfm in an inch project). {{ui:Outdoor air for heating}} is for a unit that takes less, or more, when heating; leave it empty when it is the same. Both are kept in the file, in CadCraft_MepEquipment, and are copied with the unit.

- **On the unit** {{ui:Properties}} shows {{ui:Heat for outdoor air}} in kW: 1.2 kg/m³ × 1006 J/(kg·K) × the flow × (inside − outside design temperature). The temperatures are those of [Heating and cooling loads](topic:heating-and-cooling-loads): the outside one of the project, and inside the mean of the rooms on the unit's level (the project's heating temperature when the level has no room).
- **In the equipment schedule** and its CSV, three columns appear once a unit states outdoor air: the two flows of each unit, and the heat for outdoor air of all the units in the row, with a total.
- **More outdoor air than the scheduled airflow**, in either value, is said on the unit and listed with the units in the duct calculation. Nothing is blocked.

Designer is responsible for confirming values.

## Outputs on a water system

A radiator, convector, fan coil or air handler on a heating or chilled water system has {{ui:Heat output (W)}} and, where it cools, {{ui:Cooling output (W)}} in {{ui:Properties}}. Leave a box empty to take the room's design load. A boiler has its heat output. Each piece also has a pressure drop, and a radiator one for its valve. They are kept in the file and used by [Size heating and chilled water pipes](topic:mep-calculations#size-heating-and-chilled-water-pipes).

Designer is responsible for confirming values.

## Change or remove it

Pick it in the plan or the 3D view. Properties shows every size you typed, its tag, X, Y, height and turn, and each port: its size, system, which way the flow goes, and whether something is connected. Each change is one step of {{ui:Undo}}; runs fixed to its ports move with it. {{key:Delete}} removes it; runs that were fixed to it stay and the Connections check lists them.

## Room sensor

A **Room sensor** is in the equipment list: a small box for a wall, 1500 mm above the level unless you type another height. Place it like any other piece and turn it with {{key:R}}. The dot in front of it on the plan shows the side it faces.

Its room is the room it is in. On a wall between two rooms it is the room it faces.

- **Controls.** Pick the sensor and choose an air handling unit under {{ui:Controls}} in {{ui:Properties}}. The unit's Properties then show the sensor's name and room.
- **What it does.** In the energy simulation file the unit is run from the sensor's room: see [Air handling units](topic:check-with-energyplus#air-handling-units).
- **What is checked.** The problems panel lists a sensor linked to a unit that does not serve the sensor's room, a second sensor on one unit, and, as a note, a unit that serves more than one room and has no sensor.

It is saved as an IfcSensor of type TEMPERATURESENSOR, joined to its unit by the standard IFC control relation.

## In the IFC file

In the lab. An air handler, fan or terminal box takes a {{ui:Scheduled airflow (L/s)}} and a diffuser or grille a {{ui:Pressure at the terminal (Pa)}} in {{ui:Properties}}; leave them empty when you do not know them. See [Size pipes and ducts](topic:mep-calculations).

Each kind is saved as its IFC class: IfcUnitaryEquipment (air handler), IfcFan, IfcPump, IfcBoiler (boiler; a water heater is an IfcBoiler of type water with the object type "Water heater"), IfcAirTerminalBox (terminal unit), IfcAirTerminal (diffuser, grille, air valve, filter grille, sidewall register, wall cap) and IfcTank, with a type shared by every piece of the same kind and sizes. IFC2X3 files get IfcEnergyConversionDevice, IfcFlowMovingDevice, IfcFlowController, IfcFlowTerminal and IfcFlowStorageDevice with the matching types. Each port is an IfcDistributionPort placed where the connection is, facing out, with its flow direction and system; other programs read which run connects to which port. The piece joins the system of each of its ports, and carries the library item sets every placed library item has.

## Sections of an air handler

An air handler has a heading **Sections** in {{ui:Properties}}. It says what the unit is made of, for the energy simulation file ([Check with EnergyPlus](topic:check-with-energyplus#air-handling-units)). The values are saved with the model and in the IFC file.

- **Supply fan**: pressure rise (500 Pa) and total efficiency (0.6).
- **Return fan**: none, or its pressure rise (250 Pa) and efficiency (0.6).
- **Heating coil**: none, hot water, electric or gas. **Cooling coil**: none, chilled water or direct expansion.
- **Outdoor air**: none (all recirculated), fixed minimum, or free cooling by outdoor temperature or heat content, with a high limit temperature (24 °C). The minimum is the unit's outdoor air value above.
- **Heat recovery**: none, plate or wheel, with its effectiveness (0.7).

**Return** is Ducted unless you choose **Through the ceiling space**: see [Return through the ceiling space](topic:check-with-energyplus#return-through-the-ceiling-space).

An empty number takes the value in brackets. A unit with nothing typed is taken to have a supply fan, water coils and fixed minimum outdoor air. Changing a section changes only the energy simulation file, not the duct calculation.
