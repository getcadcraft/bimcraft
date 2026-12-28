---
title: The site, the building on it, and its levels
summary: Draw the site's outline, place and turn the building on the site, add levels at given heights or split the building's height, and draw on the level you choose.
section: tasks
order: 21
keywords: site, site plan, building line, setback, servitude, easement, right of way, property line, lot, plot, boundary, flood level, flood line, freeboard, utility connection, building placement, rotate building, place building, levels, storeys, stories, floors, add levels, split height, floor to floor, IfcSite, IfcBuilding, IfcBuildingStorey, spatial structure
---

## What you'll do

Set up the parts of an IFC model that hold everything else: the site, the building on it and the building's levels.

A model is organized as a **site** that holds a **building**, which holds its **levels** (storeys); walls, floors and everything else belong to a level. {{ui:File}} › {{ui:New building}} sets up all three. A model from another program that has a building but no site gets a site the first time you draw one: the building is placed on it where it already was.

## Draw the site

1. Turn on {{ui:Draw}}, then choose {{ui:Build}} › {{ui:Site}}.
2. Click the corners of the site (the tool snaps like the Wall tool). Click the first corner again, double-click or press {{key:Enter}} to finish. {{key:Backspace}} takes back a corner.
3. The row shows the site's area. Draw it again to change it.

Every level's plan shows the site outline as a property line.

## Place the building on the site

With {{ui:Site}} on, type the building's **X** and **Y** on the site and its **Turn** in degrees, or click {{ui:Place the building by a click}} and click where the building's origin goes. Everything in the building (levels, walls, grids, all you drew) moves with it; the site and its outline stay. The plans keep showing each level square to the building.

A connected assistant can read the site, its building line and servitudes, and place the building on it for you; see [Use with AI assistants](topic:assistants).

## Building lines and servitudes

Building lines and servitudes (easements, rights of way) are drawn on the site as constraints. They **warn, they never block**: a wall over one is drawn as you asked, and a warning naming the wall and the line or servitude appears in Problems. Move the wall back and the warning clears. A warning can be accepted with a reason (a relaxation the authority granted, for example).

- **Building line from setbacks.** {{ui:Build}} › {{ui:Building line}}, then {{ui:Setbacks}}: type how far the line stands in from each boundary of the site. The boundaries are numbered on the plan while the tool is on. The line is worked out from those distances and follows the site outline if you draw it again with as many boundaries. The distances are yours, read from your title deed or zoning scheme; BimCraft fills in none.
- **A drawn building line.** With {{ui:Building line}} on, click its points and finish by double-click or {{key:Enter}}. Finish on the first point for a closed line: the area inside is where one may build, and a wall with any part outside it is warned about. An open line warns only about a wall that crosses it.
- **A servitude.** {{ui:Build}} › {{ui:Servitude}}: choose its kind, type its name, its registered reference and its width, then click its center line and finish (a strip), or close it on its first point (an area). A wall with any part on it is warned about, on every level.
- A face exactly on a line is touching, not crossing (the tolerance is 1 mm).
- The current massing option of each option set is checked the same way as the walls: a mass outside the boundary, over a building line or on a servitude gets a warning. See [Massing options kept side by side](topic:massing-options).
- Pick one with {{ui:Select}} to change its name, reference, kind or width, move it, or delete it.

They are drawn on every level's plan, on sheets and in the plan PDF: building lines dashed, servitudes dotted, each with its label. In the IFC file each is an annotation (IfcAnnotation, type BuildingLine or Servitude) on the site, with its line as a plain curve other programs can read. The check uses each wall's real outline on the plan, with its joins as drawn; a curved wall is checked by its own thickness about its center line.

## Flood level and utility connections

In the lab build (0.15). What the lot imposes can be held on the lot. With {{ui:Build}} › {{ui:Building line}} on, press {{ui:Flood and utilities…}}. Nothing comes from the net and no capacity is built in: every figure is the one you type.

- **A flood level.** Give a name, the flood level (a height in the same datum as the Levels list) and a freeboard. Leave the area empty for the whole site, or give the lower left and upper right corners of a rectangle in site millimetres. A level whose floor is below the flood level plus the freeboard, and which has walls inside the area, gets a warning in Problems; so does each door and window on such a level with its sill below that height.
- **A utility connection.** Choose water, sewer, storm water, power, gas or data, type its capacity in the unit shown (L/s or m3/h; kW, kVA or A; kW or m3/h), and an optional point on or near the boundary, which is drawn on the site plan. Several connections of one kind add up.
- **The capacity check.** For water the model's figure is the peak flow of the cold water system, for power the connected load of the electrical devices (kW), for gas the sum of the appliances' typed gas input (kW). The warning names the figure used. Nothing is converted from one figure to another: a capacity in another unit, a kind without a calculation (sewer, storm) or a model that has no figure shows "no total in the model" in the list and no warning.
- Add, Edit and Delete are each one undo step. Both kinds are kept in the IFC file as annotations on the site and come back when it is opened again.

- **The flood line in sections and elevations.** Every elevation and section draws each flood level as a dashed blue line with its name and height, and a second line at the flood level plus the freeboard when the freeboard is above zero. The lines go onto sheets and into their PDF. Each view has its own {{ui:Flood level lines}} box, on at first and shown once the site has a flood level. To leave the lines out of one view, click {{ui:Section / elevation graphics}} beside that view in the project browser, clear the box and save (an unrolled elevation has the same box in its own settings). A cropped view cuts the lines off like the rest of the drawing, and a line more than 100 m above or below what an uncropped view shows is left out. The lines are drawn whatever area the flood level covers. Interior elevations of a room do not show them.

## Plot limits

In the lab build (0.16). A plan often limits the height of the building, how much of the plot it may cover and how much floor it may have. With {{ui:Build}} › {{ui:Building line}} on, press {{ui:Plot limits…}}, beside Setbacks and Flood and utilities. Every figure is typed by you: nothing is looked up and no limit is built in. A box left empty is not checked.

- **The three limits.** The greatest height, in the units shown, and the level it is measured from (the lowest level, or one you choose); the greatest coverage in percent; the greatest floor area ratio. Add a reference, such as the plan's name, and it is named in each warning.
- **What the model has.** The table under the boxes updates as you type, before you save: for each limit what the model has, the limit, and what is left or over ("0.6 m left", "3 percent over").
- **Height.** The highest top of any wall, less the elevation of the level it is measured from. The top of a roof is not read: when the model has a roof the dialog says so, and the height is that of the walls.
- **Coverage.** The area inside the outer walls on the largest level, over the area of the site outline. Every building on the plot counts, a garage too, and parts outside the outline still count. When an upper floor juts out past the largest level, the dialog says it is not counted.
- **Floor area ratio.** The area inside the outer walls on every level, added up, over the area of the site outline. Levels lower than the level the height is measured from (a basement) are left out; the dialog lists the levels counted.
- **Without a site outline** the dialog asks you to draw it first and shows the height only.
- **It warns and never refuses.** A limit that is passed gives a warning in Problems with the figure, the limit and the reference. Coverage and the ratio are compared as they are shown (0.1 percent, 0.01), so the dialog and Problems agree. Save is one undo step; clearing all four boxes removes the warnings and the limits from the file. The limits are kept on the site in the IFC file as the set CadCraft_SitePlot and come back when it is opened again.

## Add levels

In the {{ui:Levels}} panel, {{ui:Add a level on top}} adds one, {{ui:Add a level below}} adds one under the lowest (a basement, at a negative elevation). {{ui:Add levels…}} adds several at once:

- **At these heights**: type heights above the lowest level, separated by commas (for example `12', 24', 36'`). Heights that already have a level are skipped.
- **Split the building's height**: type the building's height and the number of levels. The levels you have move to their new heights from the lowest up, missing ones are added, and any above them stay where they are.

Walls that run to the level above follow it, as do columns and ramps.

{{ui:Copy this level…}} (same panel) copies what is drawn on the level you are looking at to another level or to a new level on top, so a floor plan can go up the building in one step. See [Draw walls](topic:draw-walls). To copy only what you pick, to several levels at once (in the lab build, 0.14), see [Copy to levels](topic:copy-paste#copy-to-levels).

From a scan (in the lab build, 0.16): the Scan to BIM add-on's {{ui:Make levels}} adds a level for every floor height it found in a point cloud (or that you typed in its table), skipping any within 150 mm of a level you have. It can also make levels at scanned ceilings (tick {{ui:Level at the ceiling}}), or one level from a click on a flat floor or ceiling of the scan ({{ui:Pick a level in 3D}}). See [Levels from a scan](topic:scan-to-walls#levels-from-a-scan-three-ways).

## Draw on a level

Every {{ui:Draw}} tool works on the level chosen in the plan's level list (or picked in the {{ui:Levels}} panel): what you draw belongs to that level.

## What you should see

- Each of these changes is one step: {{key:Mod+Z}} takes it back.
- In the IFC file: the site (IfcSite) with its outline and area, the building (IfcBuilding) placed on it, and the levels (IfcBuildingStorey) in the building.

See also [Coordinates in BimCraft](topic:coordinates) for the project origin and the survey point.

The place set for the site also drives [sun shadows and the sun path](topic:sun-shadows).
