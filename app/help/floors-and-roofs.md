---
title: Rooms, floors, ceilings and roofs
summary: Rooms appear as walls close them; give a room or the whole building a floor and a ceiling, and put a hip or gable roof on the walls. They all follow when the walls move.
section: tasks
order: 19
keywords: room, rooms, space, area, perimeter, floor, slab, subfloor, ceiling, roof, hip roof, gable roof, pitch, overhang, eave, ridge, valley, 6/12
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

- **By outline.** In the Ceiling tool's first box choose **By outline** (or open the more-tools menu and choose **Ceiling by outline**). Click the corners of the ceiling in the plan, anywhere you like (a part of a room, a loft, a plant room over a hallway); click the first corner again, double-click or press {{key:Enter}} to finish, Backspace takes the last corner back and {{key:Esc}} starts over. The height is the **Height** box: how far the ceiling's underside is above the level's floor. A ceiling by outline is an IfcCovering CEILING like any other: pick it and change its height, thickness or grid in **Properties**, or choose **Draw the outline again**. A room under it is as tall as the ceiling.
- **Fill the rooms.** The Ceiling tool's **Fill the rooms** button puts a ceiling at the **Height** in every room of the level that has none yet, in one step (one Undo takes them all away). A room that already has a ceiling keeps it, and it says so when every room already has one.
- A ceiling by outline stays where you drew it when the walls move; a ceiling by room or by building follows the walls.

### The ceiling plan, and a suspended ceiling grid

Ceiling work has its own view. In the View group choose **Ceiling plan** in the second list: the plan pane shows the level from below, and a **Ceiling** group of tools appears in the toolbar: **Ceiling**, **Ceiling by outline**, **Fill the rooms** and **Ceiling grid**. Switch back to **Floor plan** and the group goes away; the floor plan's tools are as before.

To lay a suspended ceiling (false ceiling) with panels:

1. Put a ceiling in the room: **Fill the rooms**, or **Ceiling by outline**.
2. Choose **Ceiling grid**. In its row choose the panel size: 600 × 600, 600 × 1200, 2' × 2', 2' × 4', or **Custom size** and type the **Panel width** and **Panel length**. Type a **Grid angle** in degrees if the grid is to run at an angle.
3. Click the ceiling on the ceiling plan, at the point where a panel corner should be. The grid starts there and the panels show at once. Panels that the edge of the ceiling cuts are marked with a thin diagonal line, so you can see which ones are cut. Each click is one undo step; click again to move the grid's start.

The same panels are drawn on the ceiling plan sheets. A ceiling keeps its grid in the file (as plain properties of the ceiling), so it is still there when you reopen the project. Pick the ceiling to see, change or clear it in **Properties**: **Pattern**, the custom size, **Grid angle**, **Grid origin** (with **Centre the grid** to clear a picked start) and **Panels**, the count of whole panels and cut panels. Light fittings are placed from the Library with **Mount: ceiling**, and show on the ceiling plan.

## A roof

1. On the level whose walls carry the roof, click {{ui:Roof}}.
2. Type the **Pitch** as a rise over 12 (`6/12`) or in degrees (`30`), and the **Overhang**.
3. Choose the **Ends**: **Hip roof** (every side slopes), **Gables on the short sides** or **Gables on the long sides** (a building with four sides), or **Shed**.
4. Point inside the building: the eave and the ridge show on the plan. Click.

The roof sits on top of the walls, on the level above them, and its underside meets the outside face of the walls. Gable ends are filled with a gable wall as thick as the wall below. An L-, T- or U-shaped building gets a hip roof whose wings meet in valleys.

## A floor built of joists

A floor does not have to be a solid slab. In **Properties** (or in the Floor tool's row) set **Construction** to **Framed: joists**: the floor is then sheathing on joists. Its thickness is the sheathing and the joists together, so every section, schedule and room height that reads the floor's thickness stays right.

- **Joist depth**, **Joist spacing** (centre to centre), **Joists run at** (the direction, in degrees from the x axis; the starting direction runs across the shorter way), **Sheathing** and **Joist width**.
- The starting figures (spacing 16 in or 400 mm, joist width 1.5 in or 38 mm, 3/4 in sheathing, a depth that makes the floor 10 in thick) are ours, **not from a standard**: type your own in every box. Nothing here checks a span or a strength.
- **Joists in 3D** draws every joist as its own solid; without it the joist zone is one block under the sheathing, so a section still shows two layers.
- Properties counts the joists and their total length, and the file carries them in the floor's quantities (`CadCraft_FloorFrameQuantities`: joist count, joist length, sheathing area, joist volume). A hole cut in the floor cuts the joists across it. The Dome generator's floors use the same construction.
- **Concrete slab** puts the floor back to one solid.

An access hatch can be cut in a ceiling or a floor: see [Access hatches in ceilings and floors](topic:access-hatches).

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
