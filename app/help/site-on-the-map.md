---
title: Put your site on the map and bring in the neighbors
summary: A worked example: give the site its place by clicking a map, bring the buildings round it in as masses, and develop one into walls, floors and a roof.
section: tasks
order: 29
keywords: site, map, place, latitude, longitude, address, pick on map, neighbors, neighbouring buildings, neighboring buildings, context, surroundings, massing, mass, develop, OpenStreetMap, tutorial
---

## What you'll do

Draw a small house, tell BimCraft where it stands by clicking a map, stand the neighboring buildings round it as masses, and turn one of them into walls, floors and a flat roof. This is in the lab. The pictures use a made-up street, so your map and your buildings will look different.

## Before you start

1. Start a new building with two levels, 3 m apart, and draw a house about 12 m by 8 m on Level 1.
2. Open the map layers: {{ui:Show}} › {{ui:Map layers…}} (in the ribbon layout, {{ui:Map layers…}} is in the {{ui:View}} tab's {{ui:Graphics}} menu).
3. Turn on {{ui:Map layers from the internet}} and add a tile layer from a map server whose terms allow your use. BimCraft adds no map of its own.

Nothing is asked of any server while that switch is off. You can still type a latitude and longitude.

## Set the site's place

**Step 1.** Choose the {{ui:Site}} tool (in the ribbon layout, {{ui:Massing and site}} tab, the arrow beside {{ui:Terrain}}), then {{ui:Pick on map…}}. Type your address, or a latitude and longitude such as `48.85837, 2.29448`, and press {{ui:Find}}. You can also drag and zoom the map and click the spot. Your walls are drawn on the map at their true size, with a cross where the site's origin stands.

**Step 2.** Check that the walls sit where the house should be, then press {{ui:Use this place}}. The status line at the bottom says the place chosen.

Finding an address uses the Address search (OpenStreetMap) add-on. It is off until you switch it on, and the window offers to.

## Bring in the buildings round it

**Step 3.** Choose {{ui:Neighboring buildings…}} beside {{ui:Pick on map…}}. Switch on the Buildings (OpenStreetMap) add-on if the window asks. Set {{ui:Within}} (up to 500 m) and {{ui:Height when none is given}}, then press {{ui:Ask}}. One request goes to overpass-api.de with the site's latitude, longitude and that distance.

**Step 4.** Tick the buildings you want and press {{ui:Make the ticked ones masses}}. It is one undo step. A height marked as assumed was not in the map's data: check it.

## Develop one of them

**Step 5.** Go to the 3D view and click a mass. In {{ui:Properties}}, leave {{ui:Add a flat roof}} ticked and press {{ui:Develop this mass}}.

**Step 6.** The mass is replaced by a building with its own levels, walls, floors and flat roof. The other masses stay as they are.

## What you should see

- Your house in the middle and the neighbors round it, each at its own distance and height.
- New levels in the {{ui:Project Browser}} for the developed building. The masses themselves add none.
- One {{ui:Undo}} takes back the developing, and another takes back the masses.

:::note
The add-ons you switch on stay on until you switch them off in {{ui:Settings}} › {{ui:Add-ons}}. The map layers and their internet switch are kept in this browser. The building data are © OpenStreetMap contributors (ODbL), and outlines and heights are only as good as the map. The map outline uses a flat approximation: very near the poles, or across the date line, check the result.
:::

## Related

- [Coordinates in BimCraft](topic:coordinates)
- [A map on the ground under the model](topic:map-layers)
- [Neighboring buildings and the parcel from CivilCraft](topic:site-from-civilcraft)
- [Develop a building mass from a site study](topic:develop-a-mass)
