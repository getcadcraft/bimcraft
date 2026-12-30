---
title: Cutting solids
summary: A box, cylinder, outline or another solid that cuts walls, floors, roofs and masses, adds to them or trims them to its form, and stays as a ghost you can move.
section: tasks
order: 38
keywords: cutting solid, CUTTER, recess, notch, sleeve, pipe sleeve, duct sleeve, penetration, hole for a pipe, tilted cut, void, subtract, box cut, cylinder cut, mass cut, from a solid, keep inside, add to mass, add to wall, pier, plinth, trim wall, IfcOpeningElement, IfcProjectionElement
---

## What you'll do

Carve a recess, a notch, a sleeve or a tilted cut with a simple solid that stays editable. Move the solid and the cut follows; delete it and the element is whole again.

For a plain shaft through several levels, or a hole straight through one floor, use a shaft or a vertical opening instead: see [Shafts and openings through floors](topic:shafts-and-vertical-openings).

## Place a cutting solid

1. Choose {{ui:Cutting solid}} in the Draw bar (beside the niche tool), or type `CUTTER` in a layout with a command line.
2. In the options bar choose the {{ui:Shape}}: {{ui:Box}}, {{ui:Cylinder}} or {{ui:Outline}}, and type its sizes and {{ui:Base height}}.
3. Click a wall, a floor or open ground in the plan, or click a face in the 3D view.

The shape list also has {{ui:From a solid}}: see [From a solid](topic:cutting-solids#from-a-solid).

- On a wall the solid takes the wall's direction. Without {{ui:Through}} its middle sits on the face you clicked, so half of it is inside the wall: a box cuts a recess. A cylinder lies across the wall.
- {{ui:Through}} takes it right through the wall or floor you click.
- For an {{ui:Outline}}, click the corners in the plan, then press {{key:Enter}}, double-click or click the first corner. {{key:Backspace}} takes a corner back.

## From a solid

In the lab build (0.16). A closed solid already in the model can be the cutter: a mass, or a solid that came in from an OBJ or STEP file or from the library.

1. Choose {{ui:Cutting solid}}, then set {{ui:Shape}} to {{ui:From a solid}}.
2. Click the solid in the plan or in the 3D view.

Every wall, floor, roof and mass it crosses is cut to its form. The plan shows the cut where the solid crosses the plan's cut height, and a section shows the cut where it passes through.

- The solid stays an ordinary element. Hide it and the cut stays. It never cuts itself.
- Pick the cutting solid and drag its middle grip to move it, or the outer grip to turn it; {{ui:Position X}}, {{ui:Position Y}}, {{ui:Base height}} and {{ui:Turn by (°)}} in Properties do the same. These move the solid itself. When the solid is reshaped, the cut follows.
- A solid with a gap in its surface is refused.
- Delete the solid and the cut goes; the cutting solid says its source is missing. {{key:Ctrl}}+{{key:Z}} brings both back.

## Draw the cut yourself

For a cut of any outline drawn on a plan, section, elevation or work plane, use {{ui:Solid}} with {{ui:Cut}} ticked: see [Solids drawn in the model](topic:free-solids). It also cuts beams, columns and other solids, and so does a cutting solid.

## Sleeves for pipes and ducts

Set {{ui:Preset}} to {{ui:Sleeve, round}} or {{ui:Sleeve, rectangular}}: the solid goes right through, and you type the size of the hole. Pick a pipe or duct first and then choose the tool: the size comes from that run plus the {{ui:Clearance}} all round (25 mm unless you change it).

## The ghost

The solid is drawn see-through in 3D and as a dashed outline on plans and in the on-screen elevations and sections. It is never printed.

- Click it to pick it. In the plan, drag its middle grip to move it, the outer grip to turn it, and the others to change its sizes.
- Press {{key:Delete}} to remove it. Every change is one undo step.
- {{ui:Show cutting solids}} (the button in the model bar) shows or hides the ghosts on this computer. The cuts stay.

## Properties

- Sizes, {{ui:Position X}}, {{ui:Position Y}}, {{ui:Base height}} (a lying cylinder shows {{ui:Axis height}}).
- For a cutting solid made {{ui:From a solid}} there are no sizes or tilts: you see the {{ui:Solid}} it is made from, its position and {{ui:Turn by (°)}}.
- {{ui:Turn (°)}}, {{ui:Tilt about X (°)}} and {{ui:Tilt about Y (°)}} give a tilted cut.
- {{ui:Cuts}}: {{ui:Everything it touches}}, or {{ui:Only the ticked elements}}.
- The list of elements, with the volume the solid takes out of each.

## Add and Keep inside

In the lab build (0.16). When the solid touches a mass, a straight wall or a floor, Properties offer {{ui:Mode}}: {{ui:Cut}} (the default), {{ui:Keep inside}} and {{ui:Add}}.

**Add** joins the solid to the element: a pier or a corbel on a wall, a plinth under a floor. On a wall or floor the added material belongs to one of its layers. Choose it in {{ui:Material of}}; it starts as the thickest structural layer. The plan and the section draw it with that layer's hatch, with no line between the two, and draw it over the other layers it passes. A solid that only touches a face counts.

**Keep inside** trims the element to what lies inside the solid, for example a wall to a circle. On walls and floors it applies only to the elements you tick in the list; {{ui:Everything it touches}} is switched off for them. A wall or floor wholly inside the solid is left as it is and stays linked. One wholly outside the solid is not changed, and the list says so.

The order is always the same: added solids first, then {{ui:Keep inside}}, then openings. Doors, windows and cutting solids in {{ui:Cut}} mode therefore still go through what was added.

On a mass, {{ui:Keep inside}} leaves what lies inside the solid and {{ui:Add}} joins the solid to it.

Roofs, ceilings and curved walls take {{ui:Cut}} only, or nothing at all for a curved wall.

## Quantities and IFC

- The volume taken out, or trimmed away, comes off each element's net volume. The walls and floors schedules show it as {{ui:Cut by cutting solids}}.
- What {{ui:Add}} puts on a wall or floor is added to its net volume. The schedules show it as {{ui:Added by solids}}, and by material it counts under the chosen layer.
- A cut that goes right through also comes off the net area (volume divided by thickness). A recess or notch leaves the area as it is. {{ui:Keep inside}} that goes through the thickness reduces the area to the trimmed outline; {{ui:Add}} does not change it.
- A saved IFC file holds each cut as an opening element that voids its wall, floor, ceiling or roof. {{ui:Keep inside}} on a wall or floor is written the same way, as an opening that takes away everything outside the solid. {{ui:Add}} is written as a projection element joined to its wall or floor, with the layer's material. A mass is written as a solid with the cut, intersection or union applied. BimCraft keeps the solid itself in its own property set, so your own file opens with the ghosts.

## Cuts made by a family

A family with a [void](topic:family-editor#voids-a-family-that-cuts-its-host), placed on a floor, roof, ceiling or wall face, makes a cutting solid of its own with that one host as its target. You change it through the family and its element, not in its own properties. The saved IFC holds it as an opening in the host, filled by the family's element.

## Limits

- Curved walls are not cut, trimmed or added to. Properties say which element was left whole.
- Roofs and ceilings take {{ui:Cut}} only.
- Stairs, ramps, doors and windows are not cut.
- A layered wall has every layer cut; the layers do not wrap round a cut or an added solid.
- {{ui:From a solid}} takes closed solids only: a mass, or an imported or library solid. A wall, floor or roof cannot be the cutter.
- A solid made of several boxes that share faces (some masses) counts as not closed.
- A sleeve made from the crossings list is a cutting solid too; it follows its pipe or duct. See [Make sleeves](topic:mep-against-structure#make-sleeves).

To cut a column, floor or beam out of a wall, or a wall out of them, see [Join walls, floors, columns and beams](topic:join-elements).
