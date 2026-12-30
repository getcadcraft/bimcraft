---
title: Check pipes and ducts against the structure
summary: Run the ready-made clash sets of pipes and ducts against walls, slabs, beams and columns, find runs closer to the structure than their insulation and a gap, and list the openings runs need through walls and slabs as CSV and BCF.
section: tasks
order: 39
keywords: mep, sleeve rules, make sleeves, round opening, clearance, clash, clash check, coordination, structure, walls, slabs, beams, columns, clearance, soft clash, insulation, gap, opening, openings, penetration, sleeve, core, builder's work, bcf, csv
---

## What you'll do

Make sure the services fit the building: what runs into the structure, what passes too close to it, and where the walls and slabs need holes. Open {{ui:Clash check}} in the left panel; the section **Pipes and ducts against the structure** is under the usual check.

## Hard clashes

The two set lists now also offer **Pipes and ducts**, **Walls**, **Slabs and roofs**, **Beams**, **Columns** and **Structure** (all four), with how many elements each holds. Click {{ui:Pipes and ducts × structure}} to pick the first and the last and run the check; or pick any pair yourself and click {{ui:Run}}. See [Check for clashes](topic:clash-check).

## Clearances

Some services need room round them: their insulation, and space to work or for a sleeve.

1. Give a pipe or duct run its **Insulation** thickness in Properties (nothing is drawn for it).
2. Type the **Gap round pipes and ducts** (mm) in the Clash check.
3. Click {{ui:Check clearances}}: each part closer to a wall, slab, beam or column than its insulation plus the gap is listed with the distance it has and the distance it wants. Click a line to see the two.

A part that passes through a wall or slab is an opening, not a clearance, and is listed there instead.

## Openings needed

Click {{ui:Openings needed}}. Where a run's center line passes through a wall or a slab, BimCraft lists the opening it needs: round for a round pipe or duct, otherwise rectangular, as big as the run's outside size plus twice its insulation plus twice the gap, centered where the run crosses. Click a line to see the run and the wall or slab.

- {{ui:Openings as CSV}}: one line per opening with the run, its size and insulation, the opening's size, the element it passes through and its GlobalId, the level, the center's X, Y and Z, and how far the run goes through.
- {{ui:Openings as BCF issues}}: one issue per opening, with a camera looking at it and the run and the element picked, for the structural engineer's program.

:::note
Listing cuts nothing. The gap is yours to type; no code says how big an opening must be. Beams and columns are listed and never cut: whether a pipe may pass through one is the structural engineer's call.
:::

## Make sleeves

Each row of {{ui:Openings needed}} can cut its own hole, sized by a rule.

1. Open {{ui:Sleeve rules}}. A row says for which system and run size it applies, the {{ui:Clearance (mm)}} on each side and what to {{ui:Round up to (mm)}}. A new project has one row: any system, 25 mm, 10 mm. The first matching row wins. The size is a pipe's outside diameter, or a duct's larger side. Choose {{ui:Save rules}} to keep your table in the project.
2. Tick the rows you want and choose {{ui:Make sleeves}}, or choose {{ui:Make all like this}} on a row to do every crossing of the same system and size.

A sleeve is a cutting solid that cuts only its wall, floor or roof: a round hole for a round run (outside diameter plus twice the insulation plus twice the clearance, rounded up), a rectangle for a rectangular or oval duct. Plans, sections and the 3D view show the hole, and the saved IFC holds it as an opening. The row then reads {{ui:Sleeve made}}. One {{ui:Undo}} takes the sleeves back. Making again changes the same sleeve; it never adds a second one.

In the PRO-cad1 Ribbon layout, {{ui:Analyze}} › {{ui:Interference Check}} opens the Clash check in the {{ui:Model}} tab.

### A worked example

1. Start a new building with millimeter units. On Level 1 draw a room about 8 m by 5 m, with one inside wall dividing it. Draw a 2 in (DN50) cold water pipe at 1200 mm high through the outside wall and the inside wall, and a 400 × 250 duct at 2400 mm through the inside wall and the other outside wall.
2. Open the Clash check and choose {{ui:Openings needed}}. Four crossings are listed. Open {{ui:Sleeve rules}}: with the one starting row (25 mm, rounded up to 10) the pipe rows offer {{ui:Sleeve}} Ø120 and the duct rows 450 × 300.
3. Tick the four rows and choose {{ui:Make sleeves}}. The rows read {{ui:Sleeve made}}. The pipe is at the height of the plan's cut, so zoom in on a wall to see its hole in the plan.

### When the run changes

A sleeve stays with its run. Move the run along the wall or change its size and the hole moves and resizes with it. If the run no longer passes there, the row reads {{ui:Run moved: make again}}. If the run is deleted, the row offers {{ui:Remove sleeve}}. Rows for beams and columns read {{ui:Not cut: structural member}}.

:::note
A sleeve is a hole in the model. It is not a fire-rated product, and the size rule is the designer's: BimCraft follows no code here. Curved walls and linked models are not cut. Making sleeves moves no run; to jog runs round each other, use {{ui:Propose fixes}} (see [Settle clashes](topic:clash-fixes#which-run-gives-way-in-the-lab-build)).
:::
