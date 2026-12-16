---
title: Neighboring buildings and the parcel from CivilCraft
summary: Take the buildings, parcel and streets that CivilCraft's Address to site found round an address as suggestions, and add or show the ones you tick.
section: tasks
order: 30
keywords: site, address, parcel, roads, streets, paths, neighbours, context, civilcraft, ccsite, buildings, site outline, suggest, neighbors
---

## What it does

In CivilCraft, Surface › More › Address to site finds the buildings, parcel, zoning, flood zone and soil round an address from open data. Its "Send to BimCraft as suggestions" button (or "Save the site as a file", then open the `.ccsite.json` here) brings them to BimCraft. Nothing is added until you say so.

## How to use it

1. Start or open a model. The address point sits at the origin of the level you are on.
2. A box lists each neighboring building and the parcel with a checkbox. Untick what you do not want.
3. Buildings whose height the source did not give use the height typed at the top of the box. A building that gave only its number of levels counts 3 m a level, and the box says so.
4. Press "Add the ticked ones". The buildings become walls round their footprints, as tall as listed, in one undo step. The parcel becomes the site outline, as a second undo step.

Zoning, flood zone and soil are listed for information only; they are not drawn. Roads and paths are drawn as context (see below). Water and green areas from the map are counted in one line and are not drawn here; ModelCraft draws them.

## What to know

- The outlines are as good as the open data: OpenStreetMap and county parcel layers differ a lot from place to place. Check what matters against a survey.
- Positions are meters east and north of the address point on a flat approximation, good to a few meters within a few kilometers.
- The data carry their sources' licenses (OpenStreetMap is ODbL); the box shows the credit line.

## Neighboring buildings without CivilCraft

BimCraft can also ask for the buildings round the site itself. For a worked example with pictures, see [Put your site on the map and bring in the neighbors](topic:site-on-the-map).

1. Give the site its place (see [Coordinates in BimCraft](topic:coordinates)).
2. Choose {{ui:Site}} › {{ui:Neighboring buildings…}}. The buildings come from the Buildings (OpenStreetMap) add-on, which is off until you switch it on; map layers from the internet must be on too.
3. Press {{ui:Ask}}. Only then is one request sent, with the site's latitude, longitude and the distance in {{ui:Within}} (up to 500 m), to overpass-api.de. The answer is kept a day in this browser.
4. Tick the buildings you want and press {{ui:Make the ticked ones masses}}. Each stands at its place with its footprint and height. A height the map does not give is marked as assumed: the one typed in {{ui:Height when none is given}}, or 3 m for each level.
5. Masses add no levels. Pick one in the 3D view and {{ui:Develop this mass}} to give it its own building: a level for each floor, walls, floors and, if {{ui:Add a flat roof}} is ticked, a flat roof.

The data are © OpenStreetMap contributors (ODbL); the credit is kept with each mass. Outlines and heights are only as good as the map.

## One site, edited in both apps

Besides the one-time suggestions above, BimCraft and CivilCraft can share one site that both apps keep up to date. This is the site link.

1. In CivilCraft, open {{ui:Site link}} and press {{ui:Start a link and open BimCraft}}. The ground, retaining walls, road parts, curbs, parking lots and fences are sent. (You can also press {{ui:Save site link file}} in CivilCraft and open the file in BimCraft.)
2. In BimCraft the objects arrive as real elements of the site: you can select them, see them in plan and 3D, and put them in schedules. The {{ui:Site link}} button lists what is linked and what changed, with each object's kind: {{ui:Existing ground}}, {{ui:Retaining wall}}, {{ui:Road part}}, {{ui:Curb}}, {{ui:Parking lot}} and {{ui:Fence}}.
3. When CivilCraft sends the site again, BimCraft shows a bar: "Site changed in CivilCraft: N changed, N new, N removed." Press {{ui:Update}} to take it, {{ui:Show what changed}} to see it first, or tick {{ui:Update automatically}}.

These objects are made in CivilCraft and edited there. A linked wall or lot shows "Made in CivilCraft" in {{ui:Properties}} with its state (linked, changed in CivilCraft, changed here and waiting, removed in CivilCraft). Some values can be changed from BimCraft: a retaining wall's {{ui:Thickness}}, and a parking lot's parking region and {{ui:Bay angle}}. The field asks CivilCraft to make the change ({{ui:Ask CivilCraft to change it}}), and the object shows the new version when CivilCraft sends the site again. If CivilCraft does not take a change, BimCraft says so, and {{ui:Restore my change}} brings your edit back.

What BimCraft sends the other way: press {{ui:Send my buildings and regions to CivilCraft}} to send your buildings, the site outline and your terrain regions. CivilCraft can make a pad or a parcel from them.

## Roads and paths

When the site file holds streets and paths from CivilCraft's Address to site, the box has one more line, ticked to start with. Press {{ui:Add the ticked ones}} and they are drawn round the building: center lines and flat surfaces of their width, in the floor plans and in the 3D view, at the level you were on.

- They are context only. They are not elements of the model: you cannot select them, they are in no schedule and they are not written to the IFC file.
- To hide them, choose the {{ui:Site}} tool and untick {{ui:Show site roads}} in its row. {{ui:Remove site roads}} takes them away for this project.
- This browser keeps them for the project; open the site file again on another computer to show them there.
- A width the map did not give is estimated from the number of lanes or the kind of road, and the box says how many are.
- They are not on printed sheets, sections or elevations.
- The map's credit line is shown in the plan and in the Site tool's row.

CivilCraft's ground arrives as editable terrain: see [The site's ground, the building pad and paving](topic:terrain).

## Parking and curbs, including UK bays

A parking lot from CivilCraft is a set of bays in a region whose table of sizes it follows. The regions are {{ui:United States}}, {{ui:United Kingdom}}, {{ui:United Kingdom (Surrey)}}, {{ui:Australia}} and {{ui:Europe}}; CivilCraft also has a Buckinghamshire set for accessible bays. Each size shows the source it was read from. Change the lot's region in BimCraft's {{ui:Properties}} (the {{ui:Parking region}} field) and CivilCraft redraws the bays at that region's sizes. Curbs come across as curb parts and appear in the {{ui:Site link}} list as {{ui:Curb}}.
