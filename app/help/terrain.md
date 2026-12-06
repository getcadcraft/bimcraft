---
title: The site's ground, the building pad and paving
summary: Bring the ground into the model from survey points, contours, a LAS / LAZ scan, a GeoTIFF, a LandXML surface (CivilCraft's) or a few spot elevations; cut the house's building pad in with its slopes and cut / fill; drape driveways, walks and patios on it; hand it to CivilCraft as LandXML.
section: tasks
order: 25
keywords: terrain, ground, site, topography, survey, points, PNEZD, contours, LAS, LAZ, LiDAR, GeoTIFF, DEM, elevation, spot elevation, grade, grading, pad, building pad, cut, fill, earthwork, daylight, slope, driveway, walk, patio, paving, LandXML, CivilCraft
---

## What you'll do

Put the house on its site. The ground becomes part of the model: shown in 3D, cut in sections and elevations, with contours on the plan. A building pad is cut into it under the house, driveways and walks follow it, and footings step down with it.

## Bring the ground in

1. Open {{ui:Build}} and choose {{ui:Terrain}}.
2. Either:
   - **Open a survey file…**: survey points (PNEZD, PENZD or plain easting, northing, elevation; comma, tab or space separated), contours in a DXF or DWG (polylines at their elevation, 3D polylines), a LAS or LAZ scan (ground points kept, thinned to about one per square meter), a GeoTIFF or ASCII elevation grid, or a **LandXML** surface such as CivilCraft exports (its own points and triangles are kept; when the file holds several surfaces, BimCraft asks which one is the ground; its units come from the file). Choose the file's units first (LandXML says its own).
   - Or type a **Spot elevation** (from this level's floor, so `-1'` is a foot below it) and click spots on the plan, change the elevation and click more, then **Make the ground**. Three spots are enough to start.

Survey coordinates far from the model (state plane, UTM) are moved onto the house, and the elevations are set so the ground at the house is about 8" under the first floor. **Raise the ground** in **Properties** corrects that by any amount.

## The building pad

1. Choose {{ui:Building pad}}.
2. Set the **Margin** around the house, how far the **pad sits below the floor** (8" under a slab, more under a crawlspace) and the **Slopes** out to the existing ground (`2:1` = two feet out for each foot up or down).
3. Point inside the house and click.

The ground is flattened under the house and out to the margin, then slopes up into the hillside (cut) and down to the low side (fill) until it meets the existing ground. **Properties** of the ground and of the pad give the cut and fill volumes. Move the walls and the pad follows.

## Driveways, walks and patios

Choose {{ui:Paving}}, pick **Walk**, **Driveway** or **Patio**, and click the corners. Click the first corner again, double-click or press {{key:Enter}} to finish. The paving follows the finished grade; change its kind or thickness in **Properties**.

## Footings step to the grade

With the ground in the model, stem walls and crawlspace footings follow it: along each wall the footing stays its depth under the ground outside, stepping in whole 8" steps where the ground falls (see [Foundations under the walls](topic:foundations)).

## Hand it to CivilCraft

**LandXML for CivilCraft** (in the Terrain row, or the ground's **Properties**) downloads the existing ground and the finished grade as a LandXML file. Open it in CivilCraft for real grading, drainage and earthwork.

## From a point cloud or CivilCraft to editable ground

The ground does not have to be rebuilt by hand between the apps. Pick the way that matches what you have.

**From a scan, in one flow.** In the Point clouds add-on, open the cloud (LAS, LAZ, E57, PLY, PCD, XYZ or PTS) and run {{ui:Classify}} to find the ground points. In the {{ui:Make terrain}} section choose the {{ui:Ground detail}} and the {{ui:Body}}, then press {{ui:Make terrain}}. The terrain is made from the ground points of the cloud, and BimCraft says how many it kept and how far the cloud's ground points lie from the surface. The Terrain tool then asks about unit, system and datum as it does for any file. If the model has its ground already you are asked before it is replaced; the pad, the paving and the regions stay. See [Show a point cloud beside the model](topic:point-clouds).

**From a file.** The Terrain tool's {{ui:Open a survey file…}} also opens E57, PLY, PCD, XYZ and PTS scans, and an IFC model that holds a ground surface (a terrain with a triangulated body, such as CivilCraft's IFC ground).

**Ground detail.** Choose how many points the ground keeps: 20,000, 50,000, 100,000 (the start) or 200,000 (marked slower). A file with more points is thinned to the lowest point in each cell, and the result says how many it kept of how many were read and how far the points left out sit from the ground (typical and largest). More points follow the ground more closely and make each grading change slower.

**Body.** The ground is a solid. Under {{ui:Body}} choose {{ui:Down to a level under the lowest point}} and type the {{ui:Depth under the lowest point}}, or {{ui:Constant thickness}} and type the {{ui:Ground thickness}}: the underside then follows the ground at that thickness. A constant thickness has to be above zero.

**Sub-regions.** Choose {{ui:Region}} in the terrain tools and click its corners to mark a named area of the ground: {{ui:Lawn}}, {{ui:Gravel}}, {{ui:Planting}}, {{ui:Topsoil strip}}, {{ui:Paving base}} or {{ui:Other}}, each with its own {{ui:Name}} and {{ui:Depth}} (above zero). It needs at least three corners and has to lie over the ground. The region follows the grade, and {{ui:Properties}} gives its {{ui:Area (plan)}}, {{ui:Area on the slope}} and {{ui:Volume}}. Regions are kept when you save and open the file again.

**From CivilCraft.** CivilCraft's ground comes across the site link (see [Neighboring buildings and the parcel from CivilCraft](topic:site-from-civilcraft)) as editable terrain. When it arrives it replaces the terrain in place and keeps your pads, paving and regions; one undo step puts the previous ground back.

## Good to know

- The ground needs an IFC4 model, like every new building.
- Contours show on the plan of the ground level at the interval set in the ground's **Properties**; every fifth is heavier.
- The ground is saved as an IFC terrain element (a closed triangulated surface, so sections cut it); the pad and paving are saved with it. Delete the ground to start again — its pad and paving go with it.
