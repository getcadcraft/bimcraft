---
title: Rooms and room separators
summary: Pick a room to name and number it and read its area, perimeter and volume. Draw a room separator where two rooms meet with no wall between them.
section: tasks
order: 34
keywords: draw a room, room in one step, drag a room, join rooms, merge rooms, combine rooms, inside faces, wall centers, space boundary, IfcRelSpaceBoundary, room height, ceiling height, room volume, room, rooms, room separator, separation line, space, IfcSpace, name, number, area, perimeter, volume, open plan, divide a room, kitchen and living, not enclosed
---

## What you'll do

Name the rooms the walls make, and divide an open room into two without a wall.

## Draw a room in one step

This is in the lab build (0.14). A worked example with pictures: [Draw a small flat, room by room](topic:draw-rooms-in-one-step).

1. Classic layout: choose {{ui:Rooms}} › {{ui:Draw a room}} in the Draw bar. PRO-cad1 Ribbon: type DRAWAROOM in the command line and press {{key:Enter}}. Drafting classic menu style: DRAWROOM.
2. In the row, pick {{ui:Rectangle}} or {{ui:Polygon}}, the wall type, and what the outline measures: {{ui:Inside faces}} (a 4 by 3 m drag gives 12 m² clear) or {{ui:Wall centers}}. {{ui:Floor}} makes a floor too, of the kind the Floor tool is set to, and {{ui:Ceiling}} (lab build 0.15, off to start) a ceiling. The room keeps both: they follow its walls, and its Properties list them (see [A room keeps its floor and ceiling](topic:floors-and-roofs#a-room-keeps-its-floor-and-ceiling)).
3. Rectangle: drag from corner to corner, or click both corners. The label by the pointer gives the size and area. In the classic layout you can also click one corner and type the other (@4000,3000). Polygon: click the corners, then press Enter or click the first corner.

You get the walls, the floor, the ceiling if ticked, and the room with the next number and name, all in one step: one {{ui:Undo}} removes them. The walls go up as the Wall tool is set (to the level above, or a fixed height). If the level already has room tags, the new room is tagged.

**Against a wall that is there.** A side drawn along a straight wall, or close enough that the two walls would overlap, moves onto that wall and uses it. Only the stretches no wall covers are drawn, so two rooms share one wall. A side that goes on from a wall end to end lines up with it.

**Across a room.** The new walls split it and the rooms are found again. The part holding the old room's middle keeps its name.

## Join rooms

Choose {{ui:Rooms}} › {{ui:Join rooms}} (or type JOINROOMS in the command line), click the room that stays, then the room to join to it. The stretch of wall they share is removed. If doors, windows or openings stand in it, they are listed first and are deleted only if you agree. The first room keeps its name, number and floor.

## Where the tools are

- Ribbon layouts: {{ui:Architecture}} › **Room & Area** › {{ui:Room}} and {{ui:Room Separator}}.
- Classic layout: the Draw bar › {{ui:Rooms}} menu.
- Any menu style: the commands are named Room and Room Separator; the command palette finds them.
- {{ui:Draw a room}}, {{ui:Join rooms}} and {{ui:Finish walls}}: the Draw bar's {{ui:Rooms}} menu, or the command line. They have no ribbon button.

## Steps

1. Draw the walls. Every closed loop of walls is a room already: BimCraft makes it, numbers it and gives it its area as you draw.
2. Choose {{ui:Room}}. Move over the plan: the room under the pointer lights up with its area, perimeter and volume.
3. To name rooms quickly, type a {{ui:Name}} and a {{ui:Number}} in the row first, then click in the room. The number goes on by one for the next room (101, 102; A-09, A-10).
4. Or just click a room: it is picked, and Properties has its name, number, area, perimeter, volume and its tag.
5. To split an open room, choose {{ui:Room Separator}} and click two points: wall to wall, or wall to another separator. Carry on clicking for a chain; Enter, Esc or a double-click ends it.

## What a separator does

- It bounds rooms like a wall with no thickness. The two rooms' areas add up exactly to the room they were.
- The room that holds the old room's middle keeps its name and number. The other is new.
- A separator that stops in the open, touching nothing at one end, divides nothing. Extend it and it will.
- The part of a separator that lies inside a wall is ignored, so you can snap to wall center lines.
- Pick a separator and press Delete to remove it: the two rooms become one again. Undo puts it back.

## If there is no room where you click

The status line says so: the walls do not close there. Close the gap, or draw a separator across it. Nothing is refused; there is simply no closed room yet.

## In the IFC

A room is an IfcSpace with its number (Name), name (LongName) and Qto_SpaceBaseQuantities: NetFloorArea, NetPerimeter, Height, FinishCeilingHeight, NetVolume. Its height is the height of the ceiling drawn in it ({{ui:Build}} › {{ui:Ceiling}}) when that is lower than the level, else the height to the level above; the volume is the area times that height. Change or delete the ceiling and the room follows.

Each room is tied to what bounds it with space boundaries (IfcRelSpaceBoundary, named 1stLevel): one for each wall it runs along (marked EXTERNAL for a wall on the building's outside, INTERNAL for one inside), and one each for its floor and its ceiling when they are drawn. Each carries the face as geometry: the wall face up to the room's height, the floor and ceiling as the room's outline. Area and energy tools read these. A model saved with an older BimCraft gets them the next time anything on that level changes.

A room separator is an IfcVirtualElement, the entity IFC has for a boundary that is not built. It has a line and no body, so another program reads no wall and counts nothing for it.

## Not built yet

- Curved separators.
- Draw a room does not reuse curved walls, and rooms bounded by curved walls have not been tried.
- Join rooms works across straight walls, not across a room separator: delete the separator instead.
- A room that follows a sloped ceiling: the volume is area times one height.
- Space boundaries for room separators (VIRTUAL), and second-level boundaries (wall faces with the doors and windows cut out, split where the other side changes).

See also [Room and area tags](topic:room-and-area-tags), [Areas and area boundaries](topic:areas-and-area-boundaries).

## Use of a room

Type or choose a {{ui:Use}} (office, kitchen, storage…) in the Room tool's row before you click a room, or in a room's Properties. The list offers the uses already in the project, those the load takedown lists too, and you can type another. The use is written in one undo step to the room's standard occupancy property, the same one the load takedown reads and writes: change it in either place and the other shows it. The ventilation need table also takes its row from a room's use when it has one.

The Rooms schedule gets a {{ui:Use}} column and, after the rooms, a sum of area per use; rooms with no use are listed under "No use set". With no use set on any room the schedule is as before. {{ui:Color fill}} by room use paints rooms alike by their use: see [Areas and area boundaries](topic:areas-and-area-boundaries#color-fill-on-the-plan).
