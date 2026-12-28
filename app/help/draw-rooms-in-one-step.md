---
title: Draw a small flat, room by room
summary: A worked example. Drag out two rooms that share a wall, line one of them with finish walls, then draw a third room and join it to the first.
section: tasks
order: 35
keywords: tutorial, draw a room, room in one step, drag a room, small flat, floor plan, shared wall, finish walls, lining, tiled bathroom, flip finish wall, join rooms, merge rooms, DRAWAROOM, DRAWROOM, JOINROOMS, FINISHWALLS
---

## What you'll do

Block out a small flat. Each drag gives you walls, a floor and a numbered room at once. You then line the small room with a thin finish wall, and finish by making two rooms into one.

These tools are in the lab build (0.14).

The steps use the PRO-cad1 Ribbon layout, where you start the tools from the command line at the bottom of the window. In the classic layout the same three tools are in the Draw bar's {{ui:Rooms}} menu.

## Drag the first room

1. Start a new building ([Start a new building](topic:start-a-new-building)). Set **Units** to **Millimeters**, one level, 3000 mm high.
2. With the plan of Level 1 showing, scroll to zoom in around the project origin until you have room for about 9 m across.
3. Click the command line, type DRAWAROOM and press {{key:Enter}}.
4. In the tool options pick **Shape** Rectangle, **Sizes to** Inside faces, the wall type **Generic wall 100 mm (interior)** and tick **Floor**. Tick **Ceiling** too if you want a ceiling made with it; the room then keeps both (see [Rooms, floors, ceilings and roofs](topic:floors-and-roofs)).
5. Drag from the project origin up and to the right until the label by the pointer reads **4000 x 3000**, then let go.

You now have four walls, a floor and **Room 1** of **12.00 m²**. One {{ui:Undo}} would remove all of it.

## Add a room against it

Start the tool again (DRAWAROOM). Drag a rectangle 2000 wide and 3000 deep to the right of Room 1, starting on the outer side of Room 1's right wall, at the height of the origin. The side you draw along that wall moves onto it, so only three new walls are made and the two rooms share one. The new room is **Room 2**, **6.00 m²**.

## Line the small room

1. Press {{key:Esc}}, choose {{ui:Door}} and click Room 2's lower wall.
2. Type FINISHWALLS in the command line. The tool options offer a **Thin lining** of 25 mm first, and **All sides**.
3. Click in Room 2.

A lining now stands inside all four walls, with an opening where the door is. Room 2 is measured to the lining and reads **5.75 m²**.

To move one side of the lining to the other face of its wall, press {{key:Esc}}, pick that lining and press **Flip to the other face** in {{ui:Properties}}. Zoom in first: it is only 25 mm thick. {{ui:Undo}} puts it back.

## Join two rooms

1. Draw a third room, 1800 wide and 3000 deep, against the left of Room 1.
2. Type JOINROOMS, click in Room 1 (the room that stays), then in the new room.

The wall they shared is gone and Room 1 reads **17.70 m²**: 12 m² and 5.4 m², plus the strip where the wall stood. If a door or window had been in that wall, BimCraft would have listed it and asked first.

## More

- A whole floor from a list of rooms with sizes: [Lay out rooms from a list](topic:lay-out-rooms-from-a-list).
- Rooms drawn as polygons, sizes to wall centers and what happens when you draw across a room: [Rooms and room separators](topic:rooms-and-separators).
- Picked sides, finish wall height and selecting all of a room's linings: [Finish walls](topic:wall-tools).
- Finishes that are only named and counted: [Room finishes](topic:room-finishes).
