---
title: A map on the ground under the model
summary: Lay a street map or aerial picture on the ground under a georeferenced IFC model, and under its plans, PDFs and sheets, from map tiles, map services or a picture with a world file.
section: tasks
order: 28
keywords: map under plans, plan pdf, sheets, credit line, map, map layers, basemap, aerial, satellite, site, ground, tiles, xyz, wms, wmts, map service, world file, georeference, ifcmapconversion, projected crs, epsg, site context
---

## What you'll do

See the model in its place: the site's street map or aerial picture on the ground under it.

## Steps

1. Open an IFC model that carries its place on the map (a map conversion, IfcMapConversion, with a projected coordinate system). Exporters write it when the project's coordinates (survey point, shared coordinates) are set.
2. Choose {{ui:Show}} › {{ui:Map layers…}}. The dialog says the model's system, for example EPSG:28356. A model without a map conversion cannot have map layers: the dialog says so.
3. Turn on {{ui:Map layers from the internet}}. Until then nothing is asked of any server; when it is on, the servers you add see the area round the model and your internet address, never your model.
4. In {{ui:Add a layer}} choose tiles (an address with `{z}`, `{x}` and `{y}`), a WMS, WMTS or ArcGIS service ({{ui:Get layers}}, then choose one), or a picture with its world file.
5. Close the dialog. The map lies on the ground just under the model's lowest point, over the model's footprint and as far again round it.

## The same layers, to pick the site's place

{{ui:Site}} › {{ui:Pick on map…}} draws these layers in a window of their own, with no map conversion needed: click the map to give the site its latitude and longitude. See [Coordinates in BimCraft](topic:coordinates).

## The map under a level's plan, in its PDF and on sheets

With a map layer on, the plan of a level shows the map under the walls, at the right place and size. When the model's grid is turned against map north, the map is turned with it, and the corners the turn leaves empty stay see-through. The 3D ground is not changed by this.

- **Plan PDF.** {{ui:Print}} puts the map under the lines as one more picture and prints the layers' credit line (for example the map's copyright text) in the title strip. A layer you add yourself as a picture has no credit, so no line is printed for it.
- **Sheets.** A plan placed on a sheet carries its map under the lines, cut to the view, and the credit line in the view's lower left corner, once per view. The sheet PDF holds the picture.
- **Fine enough to print.** The plan PDF makes the map for the scale it is printed at (about 150 dpi, at most 4096 pixels on a side); sheets use 3072 pixels. A large site at a fine scale prints soft.
- **Tiles still arriving.** A PDF or a set of sheets waits up to about half a minute for all the map tiles. If some are still missing, the print says "map not complete" in its credit line and the status line says so; nothing is printed with half a map in silence.
- **DXF and DWG** leave the map out and count it with the pictures left out.
- **Switch it off.** {{ui:Show}} › {{ui:Map under plans}} (on by default; the choice is kept in this browser with the list of layers). Off, the plan, its PDF and the sheets are as they were without a map, and the 3D ground still shows it.

The map is the first model's, as in 3D. Linked models and a second open model do not move it. A model with no map conversion, or one whose system is in degrees, shows no map on its plans.

:::note
The map is drawn on the ground in 3D, under the plans, in their PDFs and on sheets; it is not saved in the IFC file. The list of layers is kept in this browser. Use only map services whose terms allow it.
:::
