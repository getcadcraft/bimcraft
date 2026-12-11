---
title: Room and area tags
summary: Put a tag with the number, name and area on a room or an area. The tag follows it and is sized by its height on paper.
section: tasks
order: 36
keywords: tag, room tag, area tag, tag room, tag area, tag all, tag all untagged, label, text height, paper height, annotation
---

## What you'll do

Tag rooms and areas one by one or all at once, and move a tag where it reads well.

## Where the tools are

- Ribbon layouts: {{ui:Architecture}} › **Room & Area** › {{ui:Tag Room}} and {{ui:Tag Area}}.
- Classic layout: the Draw bar › {{ui:Rooms}} menu.
- A picked room or area: Properties › {{ui:Add a tag}}.

## Steps

1. Choose {{ui:Tag Room}} and click in a room, where the tag should sit.
2. Or press {{ui:Tag all untagged}} in the row: every room on this level that has no tag gets one, in its middle. It is one undo step.
3. To move a tag, pick it with Select and drag it. Properties has {{ui:Put it back in the middle}}.
4. {{ui:Tag Area}} works the same way for areas.

## What a tag does

- It says the number, the name and, by default, the area, in your display units. {{ui:Second line}} changes the last part: {{ui:Area}}, {{ui:Size}}, {{ui:Area and size}} or {{ui:None}} (see below).
- It follows its room: rename the room, move a wall, and the tag's words and place change in the same step.
- It is sized on paper: {{ui:Text height on paper}} is in millimeters (2.5 to start). At a view scale of 1:50 a 2.5 mm tag is 125 mm tall in the model; at 1:100 it is 250 mm.
- A room with a tag shows the tag instead of its plain label.
- When its room or area is gone, the tag goes with it. Undo brings both back.

## Second line: the room's size

A room tag can say the room's size under its name, for example "Bed Room" over "9 m × 7 m". Choose {{ui:Second line}} in the {{ui:Tag Room}} bar before you tag (it is used for the tags you place and for {{ui:Tag all untagged}}), or pick a tag and change {{ui:Second line}} in Properties: {{ui:Area}} (as before), {{ui:Size}}, {{ui:Area and size}} (area first, then size) or {{ui:None}} (number and name only). It is one undo step, saved in the file with the tag, and the tag keeps the choice when its room changes.

The size is the box round the room, width by depth, along the room's main axes: the width runs along the axis closest to the plan's X and the depth across it. For a rectangle on the axes that is the room's own width and depth; for a room that is not a rectangle (an L, a room with a cut corner) it is the box round it, not a measure of any one wall. Lengths are in the project's display unit and format, measured between the room's faces. Area tags have no size line. On a model from another program the plan shows the size but the text kept in the file may not.

## On a model from another program

When you open an IFC file rather than draw the model, its rooms are the file's own spaces. {{ui:Tag Room}} and {{ui:Tag all untagged}} tag them too: click inside a space on the plan. The space's outline is taken from its shape, the tag sits at its middle, and the area is the file's own net floor area when it states one, else the area of that outline. {{ui:Room}} picks such a space and shows its area and perimeter; its name and number stay as the file has them.

## In the IFC

A tag is an IfcAnnotation (ObjectType ROOMTAG or AREATAG) with its text as a text literal, and the GlobalId of what it names. The text in the file gives the area in square meters. A tag whose second line is not the area carries the optional property `Lines` (size, both or none); older builds ignore it and a file with none reads as the area.

## Not built yet

- Tag shapes drawn by you, and a leader line. Door and window tag shapes are built: box, circle, hexagon or pill, with a second line (see [Doors and windows](topic:doors-and-windows)). Room and area tag shapes stay as they are.
- Tags on walls are a separate tool (see the tag styles of the sheets).

See also [Rooms and room separators](topic:rooms-and-separators).

## Tag like this one

Set one room tag where it should sit and at the text height you want, then give the other rooms the same. Open Tag Like This in the Rooms menu (or type TAGLIKE), then click the tag you set. The row shows what will happen: how many rooms get a new tag, how many tags would be replaced, and how many may overlap another tag or a wall.

- **Place** copies where the tag sits, measured from the room's own center, so it lands at the same spot in every room. **Text size** copies the text height on paper. Untick one to leave it at the tool's usual value.
- **Where**: all rooms on this level, or only the rooms you had selected.
- A room that already has a tag is left alone unless **Replace tags already there** is ticked.
- The preview draws a dashed box where each tag would go. A box with a cross would land on another tag or on a wall. **Nudge clear** moves such tags to the nearest free place, trying the opposite sides first.
- **Tag** makes all of them in one step; Undo takes them all back.

The same works for area tags. Door, window and wall marks have their own Tag like this one: see [Marks on the plan, and Tag like this one](topic:tags-and-schedules).

