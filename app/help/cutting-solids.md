---
title: Cutting solids
summary: A box, cylinder or outline that carves recesses, notches, sleeves and tilted cuts out of walls, floors, roofs and masses, and stays as a ghost you can move.
section: tasks
order: 38
keywords: cutting solid, CUTTER, recess, notch, sleeve, pipe sleeve, duct sleeve, penetration, hole for a pipe, tilted cut, void, subtract, box cut, cylinder cut, mass cut, keep inside, add to mass, IfcOpeningElement
---

## What you'll do

Carve a recess, a notch, a sleeve or a tilted cut with a simple solid that stays editable. Move the solid and the cut follows; delete it and the element is whole again.

For a plain shaft through several levels, or a hole straight through one floor, use a shaft or a vertical opening instead: see [Shafts and openings through floors](topic:shafts-and-vertical-openings).

## Place a cutting solid

1. Choose {{ui:Cutting solid}} in the Draw bar (beside the niche tool), or type `CUTTER` in a layout with a command line.
2. In the options bar choose the {{ui:Shape}}: {{ui:Box}}, {{ui:Cylinder}} or {{ui:Outline}}, and type its sizes and {{ui:Base height}}.
3. Click a wall, a floor or open ground in the plan, or click a face in the 3D view.

- On a wall the solid takes the wall's direction. Without {{ui:Through}} its middle sits on the face you clicked, so half of it is inside the wall: a box cuts a recess. A cylinder lies across the wall.
- {{ui:Through}} takes it right through the wall or floor you click.
- For an {{ui:Outline}}, click the corners in the plan, then press {{key:Enter}}, double-click or click the first corner. {{key:Backspace}} takes a corner back.

## Sleeves for pipes and ducts

Set {{ui:Preset}} to {{ui:Sleeve, round}} or {{ui:Sleeve, rectangular}}: the solid goes right through, and you type the size of the hole. Pick a pipe or duct first and then choose the tool: the size comes from that run plus the {{ui:Clearance}} all round (25 mm unless you change it).

## The ghost

The solid is drawn see-through in 3D and as a dashed outline on plans and in the on-screen elevations and sections. It is never printed.

- Click it to pick it. In the plan, drag its middle grip to move it, the outer grip to turn it, and the others to change its sizes.
- Press {{key:Delete}} to remove it. Every change is one undo step.
- {{ui:Show cutting solids}} (the button in the model bar) shows or hides the ghosts on this computer. The cuts stay.

## Properties

- Sizes, {{ui:Position X}}, {{ui:Position Y}}, {{ui:Base height}} (a lying cylinder shows {{ui:Axis height}}).
- {{ui:Turn (°)}}, {{ui:Tilt about X (°)}} and {{ui:Tilt about Y (°)}} give a tilted cut.
- {{ui:Cuts}}: {{ui:Everything it touches}}, or {{ui:Only the ticked elements}}.
- The list of elements, with the volume the solid takes out of each.

## On a mass

When the solid touches a mass, {{ui:On a mass}} offers {{ui:Cut}} (the default), {{ui:Keep inside}} (the mass becomes what lies inside the solid) and {{ui:Add}} (the solid is joined to the mass). In {{ui:Keep inside}} and {{ui:Add}} the solid cuts no wall, floor or roof.

## Quantities and IFC

- The volume taken out comes off each element's net volume. The walls and floors schedules show it as {{ui:Cut by cutting solids}}.
- A cut that goes right through also comes off the net area (volume divided by thickness). A recess or notch leaves the area as it is.
- A saved IFC file holds each cut as an opening element that voids its wall, floor, ceiling or roof. A mass is written as a solid with the cut, intersection or union applied. BimCraft keeps the solid itself in its own property set, so your own file opens with the ghosts.

## Limits

- Curved walls are not cut. Properties say which element was left whole.
- Stairs, ramps, doors and windows are not cut.
- A layered wall has every layer cut; the layers do not wrap round the cut.
- There are no free-form solids.
