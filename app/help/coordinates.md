---
title: Coordinates in BimCraft
summary: Where you are working: the pointer's position in the plan and the 3D view, the level you are on, the project origin and the site's survey point.
section: start
order: 22
keywords: coordinates, where am I, position, pointer, readout, x y z, level, storey, project origin, origin, base point, survey point, site, map coordinates, eastings, northings, georeference, units, location
---

## What you'll do

Know where you are in a model at a glance: which level you are drawing on, how far the pointer is from the project origin, and where the site's survey point is.

## Where the numbers show

- **Over the 3D view** (bottom right, beside the view cube): move the pointer over the model. The box shows the level the point is on and how high above that level's floor it is, then its **X, Y and Z**. Over empty space it reads the point on the floor of the lowest level.
- **On the plan** (bottom right, while {{ui:Draw}} is on): the level the plan shows and the height of its floor, and the pointer's **X and Y** while it is over the plan.
- When the file has a map conversion (it was exported with map coordinates), both boxes add the **eastings and northings** on the map grid, in the {{ui:Units}} you chose (always with the unit written beside them; feet and inches show as decimal feet). A drawing (DWG or DXF) keeps its own units: its pointer readout names them, and is never converted.

Every X, Y and Z is measured from the **project origin**, in the {{ui:Units}} chosen on the toolbar (feet and inches, inches, decimal feet, millimeters, centimeters or meters). Positive Y points to the model's north, which is not always true north. Map eastings and northings follow the same choice (feet and inches show as decimal feet); when the map system's own unit is different from the one you picked, it is named in brackets after the numbers, for example *(US survey feet)*, so a surveyor can see what the system itself is written in.

Turning a plan view (see [Views, view ranges and your own sheets](topic:views-and-sheets)) does not change these numbers: they stay the project's coordinates.

## Set the site's place on a map

The site's latitude and longitude say where the building stands on the earth. To choose them on a map:

1. Add a map layer in {{ui:Show}} › {{ui:Map layers…}} and turn on {{ui:Map layers from the internet}}. BimCraft adds no map of its own: you choose the server.
2. In the Draw tools, choose {{ui:Site}} (in the ribbon layout, {{ui:Massing and site}} tab, the arrow beside {{ui:Terrain}}), then {{ui:Pick on map…}}.
3. Type a latitude and longitude (`48.85837, 2.29448`) or an address and press {{ui:Find}}, drag the map and zoom with the wheel or the two buttons, then click the spot. An address needs the Address search (OpenStreetMap) add-on, which is off until you switch it on; the dialog offers to.
4. What you have drawn (walls and the site outline) is laid on the map at its true size, turned by true north, with a cross where the site's origin stands.
5. Press {{ui:Use this place}}. It is one undo step, and the status line says the place chosen.

For a worked example with pictures, see [Put your site on the map and bring in the neighbors](topic:site-on-the-map).

With map layers from the internet off, nothing is asked of any server; you can still type the numbers. In a model with a map conversion, setting the place writes the site's latitude and longitude only and leaves the map conversion where it is. The map is drawn in web Mercator and the outline with a flat approximation, so very near the poles, or across the date line, check the result.

## The two markers

- **Project origin** (a red circle with a cross): the point 0, 0, 0 every coordinate in the model is measured from.
- **Survey point** (a blue circle with a triangle): the site's reference point, the one its latitude, longitude and elevation, or its map coordinates, are given for. In the 3D view, point at it to read where it is.

When the site sits on the project origin, as in a new building drawn here, one marker shows both. Click the crosshair button in either box to hide or show the markers; BimCraft remembers your choice in this browser.

## What you should see

- The numbers change as the pointer moves, and the plan's box names the level you chose in the level list.
- The markers stay put while you orbit, pan and zoom.

:::tip
To read a point's latitude and longitude, use {{ui:Measure}} › {{ui:Location}}: see [Measure distances, face areas and locations in 3D](topic:measure).
:::

:::touch
On a touch screen the 3D box shows nothing until you use a mouse or a pen: a finger moves the view instead.
:::
