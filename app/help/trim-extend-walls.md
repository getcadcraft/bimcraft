---
title: Trim, extend and join walls, beams, pipes and other lines
summary: Trim or extend walls, beams, pipes, ducts, railings and grid lines to another line, and join two of them at the point where they meet, each as one step you can undo.
section: tasks
order: 33
keywords: trim ramp, extend ramp, split ramp, trim footing, strip footing, trim beam, extend pipe, extend duct, trim railing, grid line, reference plane, curtain wall, room separator, trim, extend, corner, join, meet, clean up, wall end, wall corner, cut back, lengthen, shorten, modify, TR
---

## What you'll do

Tidy what you drew: cut back a wall or beam that runs past another line, lengthen a pipe that stops short, or close an open corner.

:::note
Trim, extend and corner for beams, pipes, ducts, railings, curtain walls, room separators, reference planes and grid lines are in the lab build (0.14). Straight ramps and strip footings drawn along a line, with Split, Offset and Align for both, are in the lab build (0.17).
:::

## Steps

1. Turn on {{ui:Draw}} and choose the level in the plan's level list.
2. **Trim or extend:** choose {{ui:Modify}} › {{ui:Trim / extend}}. Click the line to trim or extend to (the edge), then click each element you want to change. One that runs past the edge is cut back to it, and the part you click is the part that stays; one that stops short is lengthened until it meets the edge. The edge stays chosen, so you can click several one after the other. Press {{key:Esc}} to choose another edge.
3. **Join two at a corner:** choose {{ui:Modify}} › {{ui:Corner}}, click the first, then the second. Both run to the point where they meet; two walls get a cleaned corner. When one crosses the other, the part you clicked stays.
4. Press {{key:Esc}} to start again, or {{key:V}} to go back to {{ui:Select}}.

## What can be trimmed

- Walls, beams, pipes, ducts, railings, curtain walls drawn along a line, room separators, area boundaries, upright reference planes, grid lines, straight ramps and strip footings you drew along a line. The edge and the element may be any two of these. A drafting line or a model line can be the edge. {{ui:Trim / extend}} (not {{ui:Corner}}) also cuts or lengthens an open drafting polyline along its own path, and cuts a drafting spline (there the part you click is the one removed: see [Splines](topic:drafting-views#trim-and-split-a-spline)).
- A pipe, duct or railing with corners is cut or lengthened along its own path. Pipes and ducts keep their height along the run, so a drain keeps its fall.
- A pipe or duct end that is fixed to a piece of equipment cannot be moved this way, and a pinned element is left alone.
- The strip footing of a foundation made from the walls, curved ramps, floors, roofs and glazing laid on a face are not trimmed. A curved wall is not trimmed. A curved ramp can be the edge.
- **Ramps.** Trim / extend takes a ramp to the near face of a wall, beam, footing or curtain wall, and to the line of anything else. When the edge lies beyond an end, that end moves. When the edge crosses the ramp, the end nearer your click moves and the other stays. The rise stays: the ramp is now set by its length, the status line says so, and {{ui:Properties}} shows the new slope and flags it when it is too steep. A run too short for its landings is refused. Split makes two ramps, the second starting at the height the first ends at; a split inside a landing or within 300 mm of an end is refused. See [Draw a ramp](topic:floors-by-outline-and-ramps#draw-a-ramp).
- **Strip footings** meet as walls do: a mitered corner where two end on a point, and a stop at the face where one ends on another. See [Strip footings](topic:footings-and-piles#strip-footings).

## What you should see

- While you point at an element, the plan shows where it would go (a wall already joined to the walls it meets), with its new length.
- Each change is one step: {{key:Mod+Z}} takes it back.
- Rooms, floors, ceilings, roofs and what follows the walls are made again, as after any change to the walls. A room closed by a corner appears with its number and area.
- A door or window on a part that is cut off is deleted with it.

## Good to know

- Elements are trimmed and extended along their center line, to the center line of the edge. Walls are cleaned into a T or an L. Beams stop at column faces by themselves: see [Beams](topic:beams).
- BimCraft says why when it cannot do it: the two are parallel, the line passes beside the edge, a door or window is in the way (move or delete it first), or nothing would be left (under 1 mm). A wall left shorter than 50 mm is made, with a warning in Problems: see [Drawing advice](topic:drawing-advice).
- Only elements drawn in BimCraft can be trimmed or extended.

See also [Draw walls](topic:draw-walls) and [Change a wall, door or window](topic:change-a-wall-or-door).
