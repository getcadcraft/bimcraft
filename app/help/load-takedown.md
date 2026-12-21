---
title: Take down the gravity loads
summary: Which floor area each column, beam and bearing wall carries, live loads by room use, and the load and pressure at each footing. An aid, not a design check.
section: tasks
order: 60
keywords: load takedown, gravity load, tributary area, tributary width, load path, footing load, footing pressure, bearing pressure, column load, live load, dead load, room use, occupancy, load-bearing wall, psf, kip, kN, structural
---

The takedown answers two questions about a model with floors and supports: which support carries which part of each floor, and what load arrives at each footing. You do not type any loads on a frame.

:::warning
It is **an aid until an engineer has reviewed it**. It shares loads by plan geometry. It does not check any member, floor or footing, and it applies no design code, load factor or reduction.
:::

## Run it

1. Draw the floors, and under them columns, beams or bearing walls. Pad footings go under the lowest columns. A column that stands from Level 1 to Level 2 carries the floor drawn on Level 2.
2. For a wall to carry anything, tick **Load-bearing** in its Properties. A wall that is not ticked is not counted, and the takedown says how many there are.
3. Open the {{ui:Analysis}} tab, go to {{ui:Gravity load takedown}} at the bottom and press {{ui:Take down the loads}}.

The first table lists every support, level by level: the floor area it carries, the dead and live load of its own level, and the totals including everything that stands on it. The second lists the footings with their total and pressure. The numbers follow each change and each undo.

{{ui:Color the shared areas on the plan}} paints each support's area on the plan of the level the support stands on, with the support's mark. A support with its own Mark shows it; the others are numbered in the order they were made (C columns, B beams, W walls, F footings).

{{ui:Export CSV}} saves both tables.

## A worked example: nine columns

This is in the lab build. It takes a few minutes and gives round areas you can check by hand.

1. Start a new building with 2 levels, 3000 mm high, in millimeters. Stay on the Level 1 plan.
2. Choose {{ui:Build}} › {{ui:Grid}} and {{ui:Place a grid…}}: 3 numbered lines 6000 apart and 3 lettered lines 4000 apart. Press {{ui:Place it}} and click where the first crossing goes.
3. Choose {{ui:Build}} › {{ui:Column}} and press {{ui:At every grid crossing}}. Then choose {{ui:Build}} › {{ui:Footing}}, keep **Pad footing** and press {{ui:Under every column}}.

### Draw the floor

4. Open the Level 2 plan. Choose {{ui:Build}} › {{ui:Floor by outline}}, a concrete slab 200 mm thick, click the four outer grid crossings and press {{key:Enter}}.

### Read the result

5. Go back to the Level 1 plan, where the columns stand. Open the {{ui:Analysis}} tab, press {{ui:Take down the loads}} and tick {{ui:Color the shared areas on the plan}}.

The column in the middle carries 24 m², each column in the middle of an edge 12 m² and each corner 6 m², 96 m² together. With the column size BimCraft offers in a new building and no live load, the totals are about 120 kN in the middle, 64 kN at the edges and 35 kN at the corners: the floor's own weight and the column's. Each footing gets its column's total, and its pressure is that total divided by the pad's area.

Now move the middle column: its area and its neighbours' areas follow, and the sum stays 96 m². Undo puts it back.

## The sharing rule

- Each floor is cut into small squares, about 100 mm (larger on a very big floor). Each square goes to the **nearest support under that floor**. A square equally near two or more supports is split equally between them. Openings carry nothing.
- A **beam** passes what it gets to what holds it by the lever rule: a load near one end sends more to that end. A column or wall under the beam between its ends holds it there too, span by span. A beam can rest on another beam, and a column can stand on a beam.
- A **column or wall** passes its total to the column, wall or beam right under it, else to the footing under it.
- Anything that cannot be passed on is listed above the tables: a column with nothing below, a beam end with no support, a floor with nothing under it.
- A support counts under a floor when it stands inside the outline or close to its edge, and its top reaches the floor (it may stop up to 800 mm below the underside). A footing counts when the column or wall stands over it and the footing's top is no more than about 1 m below its foot.

Example: a 12 by 8 m floor on four corner columns and one in the middle gives the middle column 48 m² and each corner 12 m².

## Loads

- **Dead**: each floor's own weight from how it is built (solid concrete, or sheathing and joists), plus the frame analysis's dead floor load if you set one, plus the own weight of columns, beams and bearing walls. Under {{ui:Weights used}} you can type your own value for any floor or wall.
- **Live**: type a use on a room under {{ui:Live loads by room use}}, then the load for that use. BimCraft has no built-in load values: take them from your engineer. A room with no use, a use with no load, and floor outside every room take the frame analysis's live floor load (none, until you type one).

Uses, loads and weights are kept in the model, one undo step each. The room's use is written to the room's standard occupancy property. It is the room's {{ui:Use}}: the Room tool and a room's Properties show and change the same one, and the Rooms schedule lists it.

Opening the takedown, coloring the plan and exporting change nothing in the file. Only a room use, a live load, a weight and {{ui:Put on the frame analysis}} do.

## Put it on the frame analysis

{{ui:Put on the frame analysis}} writes each beam's and column's **own floor share** into the Dead and Live cases. What stands on a member arrives through the frame, and the frame counts self weight itself. Pressing again replaces what was put before. It is one undo step.

If the frame analysis is using the analytical records in an imported file, the loads cannot be put on it until you choose the beams and columns there. Walls are not frame members, so their share is not written. Concrete floors are also in the frame analysis as plates with their own weight: with these loads added that weight counts twice. Check the loads before you run it.

## Not built yet

Wind, snow and earthquake loads; load factors and live load reduction; pitched roofs; continuity of floors over supports (the share is by distance only, not by stiffness or the floor's span direction); the footing's own weight; strip footings in the footing table; a pressure for pile caps (their row shows the total and a dash); floors from other programs that are not concrete slabs. A curved beam is taken along the straight line between its ends.

See [Analyze the structural frame](topic:frame-analysis).
