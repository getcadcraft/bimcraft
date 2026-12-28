---
title: Lay out rooms from a list
summary: Turn the rooms of a brief, with their sizes, into walls, doors and named rooms in one step, with a preview first.
section: tasks
order: 36
keywords: floor plan from a list, room list, rooms with sizes, area, width and depth, brief, layout, generate floor plan, doors, entrance, hall, outline, rooms_layout, lay out these rooms
---

## What you'll do

Give a list of rooms with their sizes and get one floor inside a rectangle: outer walls, inner walls, a door into every room, a front door and the room names. One {{ui:Undo}} takes all of it out again.

This is in the lab build.

## Steps

1. Open **Project stages**, then **Brief**, and add the rooms, one a line: `Living; 28`, `Bedroom; 2; 12` (two rooms of 12 m²).
2. Under the rooms table choose **Lay out these rooms**. The window opens with the rooms of the brief and a preview that follows what you type.
3. For each room keep the area, or type a **Width** and a **Depth** (inside the walls). A typed width and depth replace the area. You can add and remove rows, or open **Paste a list** and paste lines such as `name; area`, `name; count; area` or `name; 2.0 x 2.5`. Areas are in m² and lengths in meters; in a feet-and-inches project they are in ft² and feet.
4. Leave **Outline** on **Sized from the list** (about 3 to 2), or type the width and depth of the rectangle, outside of the walls.
5. Check the wall types, the door type and the **Entrance room**. Left to itself, the entrance is the first room named hall, entry, lobby or corridor, else the largest.
6. Set the lower left corner (type it, or **Pick the corner on the plan**) and choose **Place**. The walls go on the level you are looking at.

The rooms then show as met or short in the brief's table, because they carry the names of the list.

## How the sizes come out

- A room given by area keeps its area within 5 %, and its longer side is at most 2.5 times its shorter one.
- A room given by width and depth keeps its area within 5 % and its proportion within 10 %. It may be turned a quarter turn.
- A room that misses is marked in the preview and named under it.
- A typed outline that is too small for the list, or more than 15 % too big, is refused with the areas. Inside those limits the extra or missing space goes to the rooms given by area, so they can be marked.
- Every room but the entrance has one door, in a wall it shares with a room already reached, 10 cm from a corner. A room with no shared wall long enough is named.
- The same list and settings always give the same plan.

## Walls already there

If walls of the level stand inside the outline, the window says how many and waits for **Place anyway**. The assistant tool refuses unless it is told `overlap: true`.

## What it does not do

Rooms that must touch named rooms, corridors made on purpose, outlines that are not rectangles, several floors at once, stairs and windows. Add windows with the Window tool afterwards. The layout is a starting point for you to check, not a finished design.

## With an assistant

The tool `rooms_layout` takes the same list and settings, in millimeters and square meters. With `preview: true` it returns the plan and places nothing. It works without a window too: see [Assistants](topic:assistants).
