---
title: WaterWorks in BimCraft, CadCraft and SuperCad Studio
summary: Read a water network from drawn pipe runs (BimCraft) or lines and blocks (CadCraft), or import an EPANET file, solve it, and draw pressure, velocity or head loss back in the drawing or model.
section: tasks
order: 102
keywords: waterworks, water network, epanet, inp, pipe runs, hydrant, reservoir, tank, valve, layers, blocks, attributes, pressure, velocity, head loss, colour, results, color
---

Add the add-on first (Settings, Add-ons, WaterWorks). It is off until you switch it on, and it works the same way in every app: the same solver, the same studies (fire flow, which main matters most, water age, scenarios, calibration, pipe sizes) and the same EPANET file in and out.

:::warning
A calculation aid only. A water engineer checks every result. Valve losses are generic starting figures, not a maker's.
:::

## Steps

1. Open the WaterWorks tab and the Network fold.
2. Pick the units (US: feet, inches, gpm, psi; SI: meters, millimeters, L/s, kPa).
3. Press Read the network from here, or Import .inp to take an EPANET file. The line under the buttons says how many nodes and pipes were found and what is missing (no reservoir, no demand, a point that touches no main).
4. Press Solve. The line shows the lowest and highest pressure and the fastest pipe.
5. Choose Color by, then Draw the results here. One Undo in the app takes them all away; Remove the drawn results takes only them away.
6. Export .inp writes the network back out for any other program that reads EPANET files.

## BimCraft

The mains are the pipe runs of the systems named on the `system` line (cold water, hot water, hot water return and fire by default). The inside diameter comes from the pipe table, the height from the run plus its level, and a run end that meets another run, or lies on its line, is one node. A valve on a run becomes a short link, open or closed. Reservoirs, tanks, hydrants and demands are `mark` lines: `mark reservoir 0 0 name=Source head=60` (x and y in meters, head in meters). Results are written as thin colored elements with the result in the name and the property set `CadCraft_WaterWorks`.

## CadCraft

The mains are lines and polylines on the layers named on the `layer` lines (`layer WATER* d=12 c=130`: the diameter in inches for US, millimeters for SI, and the Hazen-Williams C). Block references are the points: a block name pattern says what it is (`block HYD* hydrant demand=DEMAND elev=ELEV`) and its attributes carry the numbers. A line carries no height, so a node with no height takes the one of the nearest block that has one. Results are drawn on the layers WW-PIPES, WW-NODES and WW-TEXT.

## SuperCad Studio

With BimCraft or CadCraft open beside it, the add-on list carries WaterWorks through that app. With no app open, Studio's own loader runs it with an EPANET file: import, solve, study, export, and the results in the panel.
