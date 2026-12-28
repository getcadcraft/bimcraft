---
title: Save the building as gbXML
summary: Write the building as a gbXML file for energy programs, with its rooms, their surfaces, windows, doors and constructions.
section: tasks
order: 142
keywords: gbxml, green building xml, energy, energy model, export, spaces, rooms, surfaces, openings, constructions, u-value, thermal
---

{{ui:gbXML}} on the toolbar (or the command GBXMLOUT) writes the open model as a gbXML 6.01 file (`.xml`), in meters and square meters, with +y pointing to true north. This is in the lab build of BimCraft. The same command is in the File menu.

## Before you start

The file is built from the rooms, the same way the heating and cooling loads are. Put a closed room in every space you want in it.

## Save

1. Choose {{ui:gbXML}}.
2. If review before download is on, look over the file and download it.
3. Read the list that follows: what went in and what was left out.

## What the file holds

- The place (latitude, longitude, elevation) if the model has one, the building type if the model names one the format knows, and every level.
- A space for each closed room, with its name, floor area, volume and shape.
- A surface for each face of a room: outside wall, inside wall, roof, ceiling, inside floor, slab on ground, underground wall or raised floor. A face that two rooms share is one surface. Where two rooms meet with no wall or slab between them, the surface is written as air.
- Windows and doors on their surfaces, at their own width and height.
- Constructions, layers, materials and window types, where the model holds a U-value or material layers. A conductivity you typed for a material on the loads tab is used.
- Shading devices, as shading surfaces.

## What is left out

- Rooms that are not closed, and windows or doors with no surface to sit on. The list names them.
- Walls, slabs and roofs that bound no room.
- Thermal values the model does not hold. The list counts those constructions; set them in your energy program. Where a material has no conductivity of its own, a typical one for its name is written, and the list counts those materials.
- Density and specific heat are written only if the material in the model holds them.
- Schedules of use, loads, zones and air systems.

Curved walls are written as flat facets. Two saves of an unchanged model give the same ids.
