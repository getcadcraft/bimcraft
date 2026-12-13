---
title: Develop a building mass from a site study
summary: Take a building mass studied in CivilCraft's site view and develop it into levels, walls and floors, with the site's place on the map kept.
section: tasks
order: 71
keywords: mass, building mass, massing, site study, develop, CivilCraft, hand over, levels, walls, floors, footprint, georeference, IFC
---

CivilCraft's site view can draw building masses on a parcel and test them against the ground, the limits you type and the sun. **Develop in BimCraft** there opens BimCraft in a new tab with the masses; **Masses as IFC** saves them as a file you open here the usual way. Either way each mass arrives as a site, a building with one level per floor, and one block (the mass itself) carrying its numbers.

## Develop a mass

1. Pick a mass in the 3D view. Properties shows its use, floors and floor height, footprint, gross floor area, how it sits on the slope, and its parcel.
2. Click **Develop this mass**.

In one undo step, every level of that building gets walls round the footprint (the footprint is the walls' outer face; each wall goes up to the level above, and the top one is one floor high) and a floor under the whole building. The block is replaced, and the building keeps the study's numbers in the property set `CadCraft_SiteMass`, marked as developed. There is no roof: a roof depends on the design.

## The site's place

A file from CivilCraft is written in the project's own length unit and, when CivilCraft's project had a coordinate system, carries it as the project's map conversion. Developing a mass leaves that alone, so the building stays where the map says it is.

## Cost and value

Before developing a mass you can set it against your own rates: see [Development appraisal](topic:development-appraisal).

## Push and pull faces

Shape a kept mass without retyping its outline. In the Program panel, open the massing options and choose {{ui:Push and pull}} on a row.

- Pick a face: the roof, the floor, or a side. Type a distance and choose {{ui:Move the face}}: positive pulls it out, negative pushes it in. A side face moves its wall and the walls next to it follow; a change that would make the outline cross itself or leave the mass flat is refused and says why.
- For part of a side face, give where it starts along the wall, how wide, and how high (empty is the full height), then choose {{ui:Pull out a block}} (a bay or a wing joined to the mass) or {{ui:Push in a notch}}.
- Floors, gross floor area, volume and the site check (building lines, servitudes) update at once; each change is one undo step.
- In the IFC file the mass stays a swept solid while it is a single prism and becomes a faceted BREP once a block is pulled out; its bodies are kept in the property `Solid` of `CadCraft_SiteMass`, so reopening gives the same shape. Develop uses the main outline only.
- Dragging a face in the 3D view is not available yet; distances are typed.
