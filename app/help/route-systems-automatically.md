---
title: Route ducts, drains, water and refrigerant pipes automatically
summary: In the clash check, BimCraft finds a way round the open model for ducts, drainage by gravity, cold and hot water, and split or multi-split refrigerant pipes, and draws the runs with their fittings in one undo step. A drafting aid: sizes, slopes and checks come from the tables in the program and the numbers you type; nothing here says a design meets a code.
section: tasks
order: 32
keywords: auto route, autoroute, route ducts, route pipes, drainage, sanitary, gravity, stack, vent, trap, water, hot water, return loop, recirculation, refrigerant, split, multi-split, VRF, equivalent length, branch kit, wye, 45 degrees, diagonal, two 45 elbows
---

## What you'll do

Let BimCraft lay out a network of runs between connectors that already sit in the model, round walls and beams, then check it against numbers you can see.

## Before you route

Both route panels start with a check, run when the panel is shown and again when you choose another system.

- **Ready to route** means no count differs from what you expect and every part has a connector for the system.
- The table counts, level by level and for all levels, what the route feeds: air terminals (supply, return, exhaust) and units for ducts; plumbing fixtures by type for drainage and water; indoor and outdoor units and branch boxes for refrigerant pipes.
- Type how many you expect in the **Expected** column, or press **Take the numbers from the model now** to fill every row with what is there, so that a part deleted later shows as a difference. It writes over the numbers typed for the system shown (a row with nothing found is emptied) and leaves those of other systems. A row with nothing typed is counted and never reported. The numbers are saved in the model file, and each change to them is one undo step.
- A part with no connector for the system is named, with its level: a basin with no drain connector, a terminal with no duct connector. A toilet with no hot water connector is not a finding. A port written by another program counts when its service or its flow direction matches.
- Click a finding to select the part and show it. Press **Check again** after a change.
- With findings, **Route** asks once: **Route anyway** or **Cancel**. When the assistant routes ducts it does not ask; its answer lists what the check found.
- The table is in the panel. If the **Expected** column is cut off, scroll the table sideways or widen the panel.

The check counts parts and looks for connectors. It does not check sizes, flows or a code.

## Steps

1. Open the model and the clash check. Under **Route ducts automatically** pick an air handler and its terminals, and type each terminal's airflow, or under **Route other systems automatically** pick a system. The airflow you type is kept on each terminal (in the model, and in the saved IFC file), so {{ui:Calculations}} > **Ducts** sizes from it without typing it again.
2. **Sanitary drainage by gravity.** Type the outlet position and, if you have them, the stack positions. Tick **Route every storey in one go** to take every storey that has fixtures: each storey's drains meet the stack at their own level, and the stack runs from above the highest tap to its foot. Press {{ui:Route}}.
3. **Trap to vent.** The panel lists the distance from each trap to its vent. Type the most your code allows in **Most from a trap to its vent**; any fixture over it is listed as not done, with the millimeters over. Tick **Vent through the stack** when the fixtures have no vent stub of their own: the distance is then measured to the stack. BimCraft does not ship a code table for this: you type the number.
4. **Cold and hot water.** Pick the source, type the pressure at the source and the pressure you need at a fixture. Tick **Also route hot water** and pick the heater's hot connection; every fixture but the toilet gets hot water. Tick **Add a return loop** and pick the heater's **hot-return** connection: the return line tees off the hot pipe near the farthest fixture and runs back to it. At any other connection it ends 150 mm short, open, for you to join.
5. **Split, multi-split and VRF.** Pick the outdoor unit, tick the indoor units and type each one's capacity. Type the limits from your maker's data. Type the **equivalent length** of a bend and of a branch kit (the maker's values) and the longest and total lengths are checked on equivalent lengths.
   **Ducts above the ceiling and inside the building.** Two boxes sit under the duct fields, both ticked: **Keep level runs above the ceiling** and **Stay inside the building**. BimCraft reads each room's box. A room with a ceiling (an IfcCovering of type CEILING) has its void between the top of the ceiling and the underside of the slab or roof above; the main runs there by choice, and the room below the ceiling costs more. A room without a ceiling is costed from the floor up to the **Head height** you type (empty: 2100 mm) and is free above it. The outside is everything beyond the box of the outer walls, roofs and slabs of the model. Only level runs count; a drop to a terminal is not measured. The preference is a cost, never a ban: when the only way is below the ceiling or outside, the route is still drawn, the result says how many meters (for example "3.4 m below the ceiling, 0 m outside") and those pieces are drawn in the warning color until you press **Close result**. With both boxes off the routes are the same as without this.
6. Press {{ui:Route}}. The panel says how many runs it drew, and anything it could not do and why. {{ui:Undo}} takes everything back in one step.

## What you should see

Pipes with elbows, tees and reducers (a duct main steps down to each diffuser's own size through a transition, so Check connections finds no mismatched sizes); drains that fall at least the smallest slope for their size; vent stubs at the fixtures; refrigerant lines as a liquid and gas pair that turns the same way round every corner, each fixed to its own port of the units, with a branch kit where each branch leaves the trunk.

## Good to know

- Where a drain meets another drain, the branch leans into it at 45 degrees along the flow, and the model draws a **wye** there (an IFC pipe fitting of the junction kind, named Wye). Where the drain has no straight room for it (a bend, a change of size or another branch close by) or the leaning arm would meet something in the model, the branch comes in square and the model draws a tee. Whether the trap-to-vent distance is allowed is yours to check.
- Rooms are taken as boxes and the building as one box per model, so an L-shaped room or a building with a courtyard is only approximated; a sloped ceiling uses its lowest height; a room with ceilings of several heights is not told apart; joist spaces are not modelled. **Route other systems automatically** has both boxes and the **Head height** field too. **Stay inside the building** is ticked: drains, water and refrigerant lines then leave the box of the outer walls only when there is no other way. **Keep level runs above the ceiling** is not ticked, because pipes often belong in floors and walls: tick it to prefer the ceiling space. The result then gives the meters below the ceiling (or below head height) and outside, counted pipe by pipe (two pipes side by side count twice; the 150 mm straight out of a connection is not counted), and draws those pieces in the warning color until you press **Close result**. A drain below the lowest floor counts as outside. A pipe run under a room's floor is not below head height: where the model has no floor slab the space under the room is free, so model the floor slab first if pipes must not go there. The assistant can do the same: ask it to route the ducts from an outlet to named terminals with their airflows, and it answers with the same meters below the ceiling, below head height and outside, in one undo step.
- If a route cannot be drawn, nothing is left behind in the model.
- Hot water uses the fixture's own hot connection when its family has one, and a connection 100 mm beside the cold one when it does not.

## Runs at 45 degrees and how turns are made

In the lab build, 0.16. Each **pipe system** has two choices in the [Systems browser](topic:pipes-and-ducts#straight-runs-and-turns-of-a-pipe-system): **Straight runs** (Along the grid only, or Also at 45 degrees) and **Turns** (One 90 degree elbow, or Two 45 degree elbows). Water, drains, condensate and refrigerant pipes routed after you set them follow them. Ducts have no such choice.

The route is found along the grid as before, and its level corners are then cut where there is room.

- **Also at 45 degrees:** each corner between two level legs becomes a diagonal, as long as both legs allow after the room their fittings need. Where the diagonal would touch something in the model, cross another pipe of the network or run into a more costly room, it is made shorter or not at all. A tee stays where it was, and a corner next to it keeps the room the tee (and a drain's wye, or a branch kit) needs. A short leg between two corners can disappear into one diagonal. The straight piece out of a connection stays.
- **Two 45 degree elbows:** each 90 degree turn that is left becomes two 45 degree elbows with a short piece between them. Where it does not fit, the single 90 stays.
- With **Also at 45 degrees** and **One 90 degree elbow**, the diagonals meet the grid legs with 45 degree elbows, and a turn that stays at 90 degrees keeps one elbow.
- Lengths, the drain's fall and the pressure check use the real length of every leg. A 45 degree elbow counts 0.8 of a 90 in the pressure check of water.
- A refrigerant liquid and gas line are one path: set **both** refrigerant systems to get diagonals or two elbows. Branch kits stay on a straight leg along the grid.
- The hot water return line has its own system (hot water return) and its own choices.
- Moving a piece of equipment stretches the legs as before. It does not route again with these choices.

## Branch kits

A branch kit is two [refnet joints](topic:split-vrf-fan-coils), one on the liquid line and one on the gas line, placed as equipment (an IfcPipeFitting "Refnet joint" each, tagged BK1-L, BK1-G and so on). The trunk is cut there: it ends on the joint's inlet and starts again on its straight outlet, at the size for what it still carries, and the branch starts on the side outlet. Move a joint or a unit and the pipes fixed to it follow. One {{ui:Undo}} takes the pipes and the joints back together.

- The trunk is sized from your line-set table by the capacity each piece carries. A unit's own branch takes the unit's connection sizes. If the outdoor unit's connections are another size than the trunk, the panel says so and {{ui:Check connections}} lists it.
- Where the two lines must change places to reach a unit's ports, one steps over the other near the unit.
- A joint needs a straight length of trunk. Where there is none, that unit is listed as not done and the others are drawn.
- The equivalent length of a branch kit is the number you type from your maker's data. BimCraft ships none.
- Three-pipe heat recovery is not routed: draw the high-pressure gas line with {{ui:Pipe}}.

## Water and other limits

- The water network uses the demand curve and friction numbers shown in the calculations; replace them with your code's before relying on the pressures.
- Large houses can take half a minute or more, mostly the hot network.
- This is a drafting aid. A qualified person checks sizes, slopes, vents and pressures against the code that applies.

## Next

[Check for clashes](topic:clash-check) · [Check pipes and ducts against the structure](topic:mep-against-structure) · [Connections between pipes and equipment](topic:mep-connections)
