---
title: Move elements to another level and set their material
summary: Move picked walls, columns, beams, floors, placed items, stairs, ramps, railings and roof planes to another level, keeping their height in the building or their offset from the level, give them a project material, and change sizes of many at once from an assistant. In the lab build.
section: tasks
order: 158
keywords: with its branch, move fixture, basin, drain branch, level, move to level, change level, storey, floor, height in the building, offset, material, set material, project materials, properties, assistant, bulk, many elements, pinned, undo
---

## What you'll do

Elements you drew on the wrong level, or that must go up a floor, can change level without being redrawn. The same block sets the material of what you picked.

## Move to another level

1. Pick the elements on the plan or in the 3D view: walls, columns, beams, drawn floors, placed library items and families, railings and roof planes can be in one pick, and so can stairs and ramps (see the note below).
2. In {{ui:Properties}}, find {{ui:Level and material}}. Choose the level in the {{ui:Level}} list.
3. Choose what stays the same:
   - {{ui:Keep the height in the building}}: each element stays where it is in space. Its offset from the new level changes, so a wall moved up a floor has a base offset of minus one floor height.
   - {{ui:Keep the offset from the level}}: each element keeps its offset from its level and goes up or down with the level. A wall or column whose top follows the level above now follows the level the same number up from the new one; if there is no level that far up, it keeps its height as a fixed height.
   Stairs and ramps stand on their level's floor, so they take {{ui:Keep the offset from the level}} only.
4. Choose {{ui:Move}}.

It is one undo step. A wall takes its doors and windows with it, and the rooms, floors and ceilings that follow the walls are brought up to date.

When something cannot be moved, the message after the count says why: already on that level, pinned, not found, or not an element this can move. The others are still moved.

## With its branch

A basin or another fixture that has a pipe or duct connected to it can take that branch along.

1. Pick it. {{ui:Level and material}} then shows {{ui:With its branch}}.
2. Choose the level, tick {{ui:With its branch}} and choose {{ui:Move}}.

The fixture, the pipes or ducts from its connectors up to the first tee or piece of equipment, and their elbows go to the new level, at the same heights above its floor. A fixture that stands against a wall is seated on the wall at the same place on the new level. The tee stays where it was: a short stub is left in it, and its open end is listed by {{ui:Check connections}} and named in the message. The moved branch also ends open on the new level until you connect it. One {{ui:Undo}} brings everything back.

The move is refused, with the reason, and nothing changes when there is no wall at that place on the new level, the branch ends with nothing connected, another run joins it on the way, it already leaves its level, or it has more than 200 parts.

Sockets, switches and lights are not moved by this: they are not connected to conduit runs, so there is no branch to follow.

## Set the material

Choose a material from the project's materials in the {{ui:Material}} list and choose {{ui:Set}}. The elements get that material, and its color shows on their shape. It is one undo step.

A wall or a floor of a type has its material made of layers by the type, so it is skipped with that reason: change its type (Wall type, Swap type) instead. Pinned elements are skipped too.

## From an assistant

The assistant tool that changes names, properties and types on many elements (`elements_set`) also takes a `level` (with `keep` set to `height` or `offset`), a `material` and a `size`. Give it a list of elements or a filter such as "doors on level 1". A dry run changes nothing and lists the first 50 elements with the value before and after; the real call is one step in {{ui:Changes}} that one {{ui:Undo}} takes back, and GlobalIds stay.

`size` is in millimetres and takes `width`, `height`, `depth`, `thickness`, `sill` or `diameter`, as each kind has them in Properties: a wall's height, a door's or window's width and height (and a window's sill), a niche's width and height, a column's or beam's width and depth (a round column's diameter), a drawn floor's thickness. Elements that cannot take the change come back with a reason: not a size this kind has, a size that comes from its type (a typed wall's or floor's thickness: change the type), a steel section, or a size below the least Properties takes. See [Assistants](topic:assistants).

## What is not here yet

Placed devices, the elements of a linked model and material on walls and floors made of layers are not changed by this block; they are named in the message with the reason. Saving as IFC and reopening to check that the new level and material are kept has not been tested in the lab.
