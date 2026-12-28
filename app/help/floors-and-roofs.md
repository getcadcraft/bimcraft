---
title: Rooms, floors, ceilings and roofs
summary: Rooms appear as walls close them; give a room or the whole building a floor and a ceiling, and put a hip or gable roof on the walls. They all follow when the walls move.
section: tasks
order: 19
keywords: room, rooms, space, area, perimeter, floor, slab, subfloor, ceiling, roof, hip roof, gable roof, pitch, overhang, eave, ridge, valley, 6/12, beam and block, beam-and-block, block and beam, infill block, precast beam, topping, keep linked, linked floor, linked ceiling, make floor and ceiling, floor follows the walls
---

## What you'll do

Finish the shell of the building. Rooms come by themselves from the walls; floors, ceilings and the roof take one click each. Because they are found from the walls, they follow when the walls move.

## Rooms

Every space closed in by drawn walls is a room. It appears as soon as the last wall closes it, with a number (101, 102 … on the first level, 201 … on the next) and a name (**Room 1**, **Room 2** …), and its area shows in the middle of it on the plan.

- With {{ui:Select}} on, click inside a room to pick it. In **Properties** change its **Name** (for example `Kitchen`) and **Number**; its area and perimeter are shown.
- Delete a wall between two rooms and they become one; draw a wall across a room and it becomes two. A room keeps its name and number while the walls round it move.
- A room can't be deleted on its own: it is the space the walls make.

Areas are measured inside the wall faces. Rooms are saved as IFC spaces with their floor area, perimeter, height and volume, so the schedules read them (see [Add up quantities, list elements and schedule spaces](topic:quantity-totals)).

## Floors

1. Click {{ui:Floor}}. (Its first box also has **Raised or sunk area**, for a platform or a sunk part of a floor you have: see [Floors of any shape, raised and sunk areas, openings and ramps](topic:floors-by-outline-and-ramps).)
2. Choose **This room** or **The whole building**, the **Kind** (wood floor or concrete slab) and its thickness.
3. Point inside a room (or anywhere inside the building). What the floor would cover is highlighted with its area.
4. Click. The floor's top is the level's floor; it goes down by its thickness. A whole-building floor reaches the outside faces of the walls.

## Ceilings

1. Click {{ui:Ceiling}}.
2. Choose **This room** or **The whole building**, and its **Height** above the floor.
3. Point inside and click.
4. To see it from below, with its grid and the lights on it, switch the plan to its ceiling plan: see [Views, view ranges and your own sheets](topic:views-and-sheets).

### A ceiling by outline, and a ceiling in every room

- **By outline.** In the Ceiling tool's first box choose **By outline** (or open the more-tools menu and choose **Ceiling by outline**). Click the corners of the ceiling in the plan, anywhere you like (a part of a room, a loft, a plant room over a hallway); click the first corner again, double-click or press {{key:Enter}} to finish, Backspace takes the last corner back and {{key:Esc}} starts over. The height is the **Height** box: how far the ceiling's underside is above the level's floor. A ceiling by outline is an IfcCovering CEILING like any other: pick it and change its height, thickness or grid in **Properties**, or choose **Draw the outline again**. A room under it is as tall as the ceiling. The row of this tool also has **Rectangle**, **Pick walls** and **Arc**, as for [a floor by outline](topic:floors-by-outline-and-ramps).
- **Reshape the outline.** With {{ui:Select}}, pick a ceiling by outline (on the floor plan or the ceiling plan): drag its square corner grips or round edge grips; {{key:Ctrl}} on an edge grip adds a corner, and a clicked corner with {{key:Delete}} removes it. One {{ui:Undo}} takes a drag back. A ceiling made by room or by building follows its walls and has no grips.
- **Fill the rooms.** The Ceiling tool's **Fill the rooms** button puts a ceiling at the **Height** in every room of the level that has none yet, in one step (one Undo takes them all away). A room that already has a ceiling keeps it, and it says so when every room already has one.
- A ceiling by outline stays where you drew it when the walls move; a ceiling by room or by building follows the walls.

### The ceiling plan, and a suspended ceiling grid

Ceiling work has its own view. In the View group choose **Ceiling plan** in the second list: the plan pane shows the level from below, and a **Ceiling** group of tools appears in the toolbar: **Ceiling**, **Ceiling by outline**, **Fill the rooms** and **Ceiling grid**. Switch back to **Floor plan** and the group goes away; the floor plan's tools are as before.

To lay a suspended ceiling (false ceiling) with panels:

1. Put a ceiling in the room: **Fill the rooms**, or **Ceiling by outline**.
2. Choose **Ceiling grid**. In its row choose the panel size: 600 × 600, 600 × 1200, 2' × 2', 2' × 4', or **Custom size** and type the **Panel width** and **Panel length**. Type a **Grid angle** in degrees if the grid is to run at an angle.
3. Click the ceiling on the ceiling plan, at the point where a panel corner should be. The grid starts there and the panels show at once. Panels that the edge of the ceiling cuts are marked with a thin diagonal line, so you can see which ones are cut. Each click is one undo step; click again to move the grid's start.

The same panels are drawn on the ceiling plan sheets. A ceiling keeps its grid in the file (as plain properties of the ceiling), so it is still there when you reopen the project. Pick the ceiling to see, change or clear it in **Properties**: **Pattern**, the custom size, **Grid angle**, **Grid origin** (with **Center the grid** to clear a picked start) and **Panels**, the count of whole panels and cut panels. Light fittings are placed from the Library with **Mount: ceiling**, and show on the ceiling plan.

[Design checks](topic:design-checks#ceiling-air-terminals) tells you which air terminals do not sit inside a panel of the grid.

### Stretch ceilings

A stretch ceiling is a film welded from strips, stretched on a profile round the walls. Pick a ceiling and set **Ceiling type** to **Stretch ceiling** in **Properties**. A stretch ceiling has no panel grid; its settings are **Film width** (3.20 m to begin with), **Shrink allowance** (7 %), **Profile bar length** (2.50 m), **Drop below the structure** (50 mm) and **Strips run**. Choosing **Plain or panel grid** turns it back into an ordinary ceiling.

What Properties and the **Stretch ceilings** schedule show:

- **Film strips and seams.** Strips are laid in bands of the film width along the ceiling's own axes (the **Grid angle** turns them). **Strips run: Fewest strips** takes the direction that needs fewer strips; when both need the same number, the one with the shorter welded seams. Or choose **Along x** or **Along y** yourself. A room narrower than the film has one strip and no seam. Example: 5.00 × 4.00 m with 3.20 m film is 2 strips either way; running along y the seam is 4.00 m, along x it is 5.00 m, so Fewest strips runs along y with a 4.00 m seam.
- **Film to order.** The strips' bounding rectangles (width × length) added up, **less** the shrink percent: the film is cut smaller than the ceiling and stretched to fit. The 5.00 × 4.00 m room: 20.00 m² of strips × (1 − 7 %) = 18.60 m².
- **Wall profile.** The length round the outline and round every column or other hole, and the bars: that length divided by the bar length, rounded up (18.00 m with 2.50 m bars is 8 bars).
- **Corners.** Inside corners are corners where the room turns inward, like each corner of a rectangle (4); outside corners turn the other way, like the inner corner of an L-shaped room (a rectangle: 4 and 0; an L: 5 and 1). A column in the room adds 4 outside corners. Points in a straight wall add none.
- **Platforms.** One for each ceiling-hosted fitting inside the ceiling and outside any column: every light made with the Electrical tool (luminaires, downlights, linear, emergency and exit lights) and the other devices it puts on a ceiling (movement sensors, smoke and heat detectors, junction boxes). Move one out of the room and the count drops. Air terminals and fittings imported from other programs are not counted.
- **Finished height.** The ceiling's **Height** above the floor.

On the ceiling plan the welded seams are drawn as dashed lines where the panel grid would be; change **Strips run** and they turn. The settings are kept in the file as plain properties of the ceiling. Not covered: ceilings on two levels, curved profiles and printed film; rooms with curved walls are not checked.

## A room keeps its floor and ceiling

This is in the lab build (0.15).

A floor or ceiling made for **This room** is linked to that room: it takes the room's outline. Move a wall, or draw a wall across the room, and the outline follows, with the room's area, perimeter and volume, all in the same step as the wall change (one {{ui:Undo}} puts everything back).

Pick the room to see them in **Properties**:

- **Floor** and **Ceiling** name what the room has. **Make floor and ceiling** makes the ones it lacks (or **Make floor**, **Make ceiling**) in one step, with the thickness, height and type set for the Floor and Ceiling tools.
- **Keep linked**, ticked to start with, is one for the floor and one for the ceiling. Untick it and that floor or ceiling keeps the outline it has now, wherever the walls go; its thickness and height can still be changed. A ceiling let go this way is a ceiling by outline. Tick it again and it takes the room's outline.
- A floor or ceiling that covers the whole building, more than one room, or was drawn by hand is named there and left as it is.
- **Draw a room** makes a ceiling too when you tick **Ceiling** in its tool options.

**Try it.** Draw a room 4 by 3 m with **Floor** and **Ceiling** ticked, then drag one of its long walls out by 1 m: the floor and ceiling grow with the room, whose area goes from 12.00 m² to 16.00 m². One {{ui:Undo}} puts all of it back. Now untick the ceiling's **Keep linked** and move a wall: the floor follows and the ceiling stays.

Good to know about the link:

- A wall drawn across the room leaves the floor and ceiling with one of the two parts only. Pick the other part and choose **Make floor and ceiling**.
- The **Volume** line in the room's Properties is the area times the level's height, not the height up to the ceiling. The volume saved with the room in the file does use the ceiling.
- Copying a level takes a ceiling drawn by outline with it.
- Rooms with curved walls, and rooms closed only by room separators, have not been tried.

The link is kept in the file. A room keeps it while the room itself stays: if all its walls are deleted, the room goes, and the floor and ceiling stay where they were.

## A roof

1. On the level whose walls carry the roof, click {{ui:Roof}}.
2. Type the **Pitch** as a rise over 12 (`6/12`) or in degrees (`30`), and the **Overhang**.
3. Choose the **Ends**: **Hip roof** (every side slopes), **Gables on the short sides** or **Gables on the long sides** (a building with four sides), or **Shed**.
4. Point inside the building: the eave and the ridge show on the plan. Click.

Set **Shape** to **Barrel** for an arched roof over a rectangle of walls, or **Mansard** for two slopes a side (see [Roofs](topic:roofs)); a roof plane or a barrel can also be glazed, panes between bars.

The roof sits on top of the walls, on the level above them, and its underside meets the outside face of the walls. Gable ends are filled with a gable wall as thick as the wall below. An L-, T- or U-shaped building gets a hip roof whose wings meet in valleys.

## A floor built of joists

A floor does not have to be a solid slab. In **Properties** (or in the Floor tool's row) set **Construction** to **Framed: joists**: the floor is then sheathing on joists. Its thickness is the sheathing and the joists together, so every section, schedule and room height that reads the floor's thickness stays right.

- **Joist depth**, **Joist spacing** (center to center), **Joists run at** (the direction, in degrees from the x axis; the starting direction runs across the shorter way), **Sheathing** and **Joist width**.
- The starting figures (spacing 16 in or 400 mm, joist width 1.5 in or 38 mm, 3/4 in sheathing, a depth that makes the floor 10 in thick) are ours, **not from a standard**: type your own in every box. Nothing here checks a span or a strength.
- **Joists in 3D** draws every joist as its own solid; without it the joist zone is one block under the sheathing, so a section still shows two layers.
- Properties counts the joists and their total length, and the file carries them in the floor's quantities (`CadCraft_FloorFrameQuantities`: joist count, joist length, sheathing area, joist volume). A hole cut in the floor cuts the joists across it. The Dome generator's floors use the same construction.
- **Concrete slab** puts the floor back to one solid.

An access hatch can be cut in a ceiling or a floor: see [Access hatches in ceilings and floors](topic:access-hatches).

## Beam-and-block floors

A ground floor can be built of precast beams with infill blocks between them and a topping poured over. In **Properties** (or in the Floor tool's row, before you place the floor) set **Construction** to **Beam and block**. In the Floor tool's row the thickness box then shows what the starting figures make and is not typed in. The floor stays one slab: its thickness is the topping plus the deeper of the beam and the block, so every section, schedule and room height that reads it stays right. A floor you drew by outline takes its construction in **Properties**.

**This counts and draws. It does not check span, load or deflection: the beam maker's tables do that.** Every starting figure is ours, **not from a maker or a standard**: beam 125 wide and 150 deep, 100 bearing at each end, block 440 across the gap, 215 along the beam and 100 deep, topping 50, smallest strip for cut blocks 50, order lengths in steps of 50 (all in mm; round inch figures in feet and inches). Type your own over each one.

- **What is laid.** Beams run the way **Beams run at** says (degrees from the x axis; the starting direction is across the shorter side, so the beams span the short way). They lie at centers of a beam width plus a block length. **First beam's center from the edge** (the starting figure is half a beam width) is measured from the low edge of the outline's box, across the beams; at 90 degrees that edge is the one with the larger x. Each beam is cut at the outline and where its center line meets an opening, so a stair hole across three beams cuts them in two.
- **What is counted.** Beams by the length to order: the clipped length plus the bearing at both ends, rounded up to the step. Blocks in each bay between two neighboring beams: the bay's length divided by the block width; the whole ones, and one cut block for what is left. The strip between the last beam and the edge: a clear width of the smallest strip or more (and less than a block) is cut blocks, all counted as cut; a narrower one is filled with topping to the full depth. A strip as wide as a block or wider (still too narrow for another beam) is counted as one row of blocks along it; the width left over is neither counted nor drawn, so move the first beam or change the sizes if that matters. **Topping** is the floor area times the topping thickness plus those filled strips. The **weight** per square meter is an upper figure: a beam is taken as its full width times its depth, a cut block as a whole one.
- **5.00 by 4.00 m, starting figures.** The beams run the 4.00 m way: 9 beams, each ordered at 4.20 m (4000 + 2 x 100); 8 bays of 18 whole blocks and 1 cut, and the 355 mm strip at the edge as 19 cut: 144 whole, 27 cut; topping 1.000 m3. Turn the direction to 0 and the beams run the 5.00 m way: 7 beams ordered at 5.20 m.
- **Beams in 3D** draws every beam as its own solid; without it the beam-and-block zone is one block under the topping.
- **In section.** Draw a section line through the floor and open **Sheets** (see [Sheets](topic:sheets)). In that section a floor cut across its beams shows the topping, each beam (concrete hatch) and the blocks between them (cross hatch), at the same positions the plan lines and the counts use. Cut along the beams it shows one band: concrete where the section line runs inside a beam, block where it runs between two. A beam is drawn as a rectangle of its width and depth, not a maker's profile, with the tops of beams and blocks level under the topping. The hatching is on the sheets; a section opened in the drawing area to edit shows the floor in plain shading.
- **Catalog.** **Load a catalog...** reads a CSV file: a first line with the column names `name`, `beamWidth`, `beamDepth`, `blockLength`, `blockWidth`, `blockDepth` and, if you like, `maxSpan` (any order, any capital letters, `,` or `;` between, sizes in mm, at most 500 rows). For example:

```
name,beamWidth,beamDepth,blockLength,blockWidth,blockDepth,maxSpan
A,100,150,440,215,100,4500
B,125,175,440,215,140,3500
C,150,200,500,215,140,6000
```

  A row that cannot be read is left out and its line number is shown; the good rows load. Pick a row and the settings change and the counts follow. If a row has a `maxSpan`, Properties says how many beams are longer than it; nothing else is checked. The rows are kept in this browser only, not in the project: the floor keeps the settings you picked, not the list.
- Properties shows the beams by length to order, the blocks whole and cut, the topping in m3, and the weight. The file carries them in the floor's property set and quantities (`CadCraft_FloorFrame`, `CadCraft_FloorFrameQuantities`). With **Draw** on, **Schedules** in the left panel has **Beam-and-block floors**, one row for each floor with totals, and **Beams by length to order** over the whole project.
- An older version of the program opens such a file and shows the floor as a plain slab.
- Not done: doubled beams under walls, trimming beams round large openings, insulated blocks as a layer of their own.

## Change them

Pick a floor, ceiling or roof (in the 3D view, the model tree, or a roof by clicking inside its outline on the level above) and change it in **Properties**: a floor's kind, thickness and how far its top is above the level; a ceiling's height, thickness and **Pattern** (the grid a ceiling plan draws on it: none, 600 × 600, 600 × 1200, 2' × 2', 2' × 4' or a custom size, with its angle, its start point and a panel count); a roof's pitch, overhang, ends and thickness. Each change is one undo step.

## Give a floor, ceiling or roof a type with layers

A floor, a ceiling and a roof can take a **type**, as a wall does: a named build-up of layers, each with its material and its real thickness.

- **When you place it.** The Floor, Ceiling, Roof and Draw floor tools have a **Type** list on their row. **No type** places it as before, with its own thickness. A type places it as thick as the type's layers together.
- **Later.** Pick the floor, ceiling or roof and choose **Type** in Properties. The element stays the same element: its place, its room and its data are kept and nothing is drawn again. Only its type, its thickness and its material change. This is how a sketch-stage element becomes a developed one: swap its generic type for a real one.
- **Edit the type…** opens the type editor on that type: layers from the **top** down, the core, each layer's function, and the type's LOD tag. Saving changes every element of the type in one step, and one Undo takes it back. Changing a starter type saves a copy as your own type.
- While an element has a type, its **Thickness** is the type's and cannot be typed. Choose another type, or **No type**, to change it.

The starter types are one **generic** type for each (one layer of the generic material, tagged LOD 200) and two layered ones (tagged LOD 300): a timber joist floor and a concrete floor with screed; a timber roof and a concrete flat roof; a gypsum board ceiling and a suspended tile ceiling. They are starting values, not tested constructions: check the layers before you rely on them.

The **Layers: area and volume** schedule lists every layer of every type in use; see [Schedules, dimensions and PDF](topic:plan-schedules-and-pdf). Floor, roof and ceiling types travel between projects in a type pack or as a Library item; see [Type packs](topic:type-packs).

## Good to know

- Moving, adding or deleting walls makes the rooms, floors, ceilings and the roof over them again.
- A roof fits any outline. To give each wall its own pitch, gable or shed end, a raised plate, fascia and soffit, or to draw a single roof plane, see [Roofs: a pitch for each wall, gables, sheds and roof planes](topic:roofs).
- {{key:Delete}} deletes a picked floor, ceiling or roof.

To cut a column, floor or beam out of a wall, or a wall out of them, see [Join walls, floors, columns and beams](topic:join-elements).

## A slab with its own shape
A floor or flat roof drawn by outline can be warped by points and lines, up or down, with the same thickness everywhere or a flat underside: see [Shape the slab](topic:floors-by-outline-and-ramps#shape-the-slab).
