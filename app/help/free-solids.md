---
title: Solids drawn in the model
summary: Draw an outline on a plan, work plane, section or elevation, then push it out or turn it about a line. A solid can also cut.
section: tasks
order: 38
keywords: solid, SOLID, extrude, extrusion, revolve, turn about an axis, lathe, taper, draft angle, up to a face, cut, void, in-place solid, free form, plinth, coping, round hole in a wall, IfcRevolvedAreaSolid
---

## What you'll do

This is in the lab. Model a one-off shape straight in the building: a plinth, a coping, a turned post, a round hole through a wall. You draw its outline where it belongs and give it a depth or turn it about an axis. It stays editable.

For a shape you want to place many times, make a family instead: see [Make a family](topic:family-editor).

## Draw a solid

1. To draw on a plan or a work plane, use the Classic layout ({{ui:Settings}} › {{ui:Global}} › {{ui:Layout}} › {{ui:Classic}}). Choose {{ui:Solid}} in the Draw bar (beside {{ui:Cutting solid}}); its options row holds the choices below. A section or elevation has its own {{ui:Solid}} button (step 3).
2. Choose where to draw: {{ui:This plan}} (the level's plane, raised by {{ui:Height above level}}) or {{ui:Work plane}} (the square-on view of the work plane).
3. In a section or an elevation, open the view and choose {{ui:Solid}} in its toolbar. {{ui:Distance behind the view plane}} says where the outline is drawn: at a section it starts on the section line, at an elevation on the front of the building. A negative distance is in front.
4. Choose the {{ui:Shape}}: {{ui:Line}}, {{ui:Polyline}}, {{ui:Rectangle}}, {{ui:Circle}} or {{ui:Arc}}. The outline is one closed loop. Close it with a click on the first point or {{key:Enter}}; {{key:Backspace}} takes a point back.
5. Choose {{ui:Extrude}}, or {{ui:Turn}} and click two points for the axis. The whole outline must be on one side of the axis.

## Depths, taper and turn angle

- {{ui:Depth up or towards you}} and {{ui:Depth down or away}} push the outline both ways from its plane. One of them may be zero.
- {{ui:Taper °}} leans the sides in as they rise from the plane. If the outline would cross itself, the taper is refused and you are told the largest angle that works.
- {{ui:Turn angle °}} from just over 0 to 360.

## Up to a face

Choose {{ui:Up to a face}} with a closed outline, or {{ui:Pick a face}} in Properties. Then click a flat face in the 3D view, or an element in the plan; a click on the solid itself in the plan takes the first face met along its depth. The depth follows that face when the element moves. If the face goes or is no longer flat, the last depth is kept and Properties says so. The distance is measured from the middle of the outline, and the end of the solid stays square to its sides.

## Cut

Tick {{ui:Cut}}. The solid is shown see-through and takes its volume out of walls, floors, roofs, ceilings, masses, beams, columns and other solids it meets. Curved walls cannot be cut. Move the solid and the cut moves with it; untick {{ui:Cut}} or delete it and the elements are whole again.

## Change it

Pick the solid. Properties has its depths, taper, angle, category, material, cut, volume and {{ui:Edit the outline}}. Drag the grips to move it; where a plan, section or elevation sees the depth from the side, and in 3D, drag the end grips to change the depth.

{{ui:Edit the outline}} opens the plane the outline was drawn on. Click a corner to pick it up, then click where it goes. Drawing a new closed outline replaces the old one. Choose {{ui:Done editing}} when finished.

## Schedule and IFC

The {{ui:Solids}} schedule lists name, category, material, volume and level. In IFC a solid is a building element proxy, or the class of its category: an extruded area solid, a revolved area solid, or a face set when tapered. Saved and opened again here it is still editable.

## Limits

One closed loop, without holes: cut a hole with a second solid. A solid marked as a cut does not cut another cut solid. Each change with many cut solids in the model takes longer.

A solid with a material is hatched by that material where a floor plan or a section cuts it.
