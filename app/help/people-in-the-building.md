---
title: Walk people through the building
summary: An evacuation or a normal day's arrivals through your rooms, doors and stairs, with queues where the building narrows, the longest walk to an exit from each room, and the findings as Problems. A coarse crowd model for design decisions, not a fire-safety certificate.
section: tasks
order: 60
keywords: occupancy, area per person, people per room, exit width, occupant scenario, door capacity, people, evacuation, egress, escape, exit, travel distance, queue, crowd, flow, door width, stairs, arrivals, bottleneck, simulation, occupants, pedestrian, what if, blocked door
---

The {{ui:People in the building}} section of the left panel walks people through the rooms, doors and stairs of the open IFC model. Nothing in the model is changed and nothing is uploaded.

:::warning
This is **a design aid, not a fire-safety certificate**. It does not know fire, smoke, panic, mobility differences or what a code asks of you. The limits are yours: the longest walk to an exit and the time available are numbers you type, and none is assumed.
:::

## Run it

1. Open a model with closed rooms and doors. A door with a room on one side only is an exit; a door between two rooms joins them; a stair joins the rooms at its ends.
2. Choose **Evacuation** (everyone walks to an exit), **Arrivals** (everyone comes in and walks to a room) or **Exchange** (the people in the rooms leave while as many come in), and the floor area per person. Rooms named like a corridor, stair, lobby or toilet hold nobody.
3. Click {{ui:Run}}. You get the time the last person is out (and when half and nine in ten are), the queue at each door and stair, the room with the longest walk, and a plan that plays the run.

## What-ifs

Tick {{ui:Shut}} on a door in the table and run again: people find another way, or the rooms with no way out are listed as errors. A door twice as wide empties a room much sooner; the table shows where the queues are.

## How it works

Each room is a grid, so people walk round corners, not through walls. Speed falls as a room fills (S = 1.4 (1 − 0.266 D) m/s, D in people per m²). A door lets 1.3 people per second through each meter of its width, less 150 mm each side; a stair 1.0 and slower walking. People wait in a first-come queue. A run number repeats the same run exactly.

The assistant can run the same thing: ask for an evacuation, or the longest walk to an exit from each room.

## People in each room

Open {{ui:People in each room}} to type a number for any room. A blank box uses the floor-area figure (shown in gray); 0 empties a room. Your numbers are used for the run and are kept in this browser.

## Counter-flow at doors

In **Exchange**, people going out and people coming in meet at the same doors. When a door passes someone the other way close behind the last person, it keeps part of its rate (0.8 here; an assumption, since published values vary), and the table counts the direction changes. A door that changes direction often is listed in Problems as a note.

## Stairs and landings

Each landing of a stair costs a walker one second to turn (an assumption). A straight stair has none; an L or U stair has one. The stair's rate still comes from the width of its flight.

## In the 3D view

Tick {{ui:Show the people in the 3D view}} and the walkers appear as figures in the model, colored by what they are doing, and move as you play the run. Nothing is added to the model.

## Exit widths by scenario

Open {{ui:Exit widths}} at the end of the section to ask whether each door is wide enough for the people who leave by it, for a named situation such as a working day or an event. The warning above covers this check too: it is a design aid, not a fire-safety certificate.

1. {{ui:Working day}} is there, made from the floor area per person and the room counts you already typed. To add another, type a {{ui:New scenario name}} and click {{ui:Add scenario}}, set its {{ui:Area per person (m²)}} and, under {{ui:People in each room}}, any count of your own. Scenarios are kept in the project file (up to 12), so they are there when you open it again. Each change is one {{ui:Undo}}.
2. Type the {{ui:Width per person (mm)}}. No figure is filled in and none is built in: it is your own rule. With the box empty there is no verdict.
3. Click {{ui:Check}}. Each scenario gets a table of the people per room, then each exit, and each door on the way to it, with the people who pass, the width needed (people × width per person), the clear width, and **OK** or **Short by** so many millimeters. {{ui:Save results (CSV)}} writes the tables to a file.

Each shortfall, and each room with people and no way out, is listed in Problems with the door or room, the level and a plan point; click it to select the door and zoom to it. A check changes nothing in the model.

What is counted: everyone in a room takes the nearest exit, walked from the middle of the room along the same routes the run uses; two ways equally long go to one of the two, always the same. Rooms named like a corridor, stair or toilet hold nobody unless you type a count.

What is not done: the clear width is taken as the door's width in the model, so the frame and leaf are not taken off; the 150 mm each side that the run takes off a door is not used here; a stair's own width is not checked (people from upper floors are counted at the doors they pass); and people are not split between exits. A count for a room that no longer exists is left out, and the panel says which.

### Occupancy

The same {{ui:Check}} shows a second table, {{ui:Occupancy}}: for each room its level, floor area, people in the scenario, floor area per person, the limit, how many its doors let out at your width per person (the widths of its doors added together, divided by that figure) and the result. Click a row to see the room in the plan. {{ui:Save results (CSV)}} includes the table.

The limit is the figure you type in {{ui:Smallest area per person (m²), empty = no limit}} for the scenario, or the figure of a ticked regulation pack that has one (rule `room.occupant.area.min`), whichever is stricter; the table names which. No figure is built in and none is filled in. A room is flagged when it holds more people than the limit allows, more than its doors let out, or has people and no door. These room findings are listed in the panel, not in Problems.

From an assistant: `cc.occupancy_check(scenario="Event", width_per_person_mm=5)` gives the same rooms, with a point inside each room for every finding. `scenario` defaults to the first saved one, `storey` narrows it to one level. It reads only scenarios saved in the file: if the panel still shows just the untouched {{ui:Working day}}, set something on it or add a scenario first.

From a script or an assistant: `cc.exit_width_check(width_per_person_mm=5)` gives the same numbers, using the saved scenarios or ones you pass as `scenarios`.

For the way on foot from one place to another past the furniture in a room, with its length and its narrowest place, see [the Fit check's walking route](topic:furniture-fit-check).
