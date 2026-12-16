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

## Check where the ground meets the walls

Open {{ui:Design checks}} on the right. The group {{ui:Ground along outside walls}} lists each outside wall with the ground along it, a profile drawing, and flags walls that are buried, hang above the ground or have the ground falling toward them. See [Design checks](topic:design-checks).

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

## What stands on the ground

A fence, a column and the base of a wall can take their height from the site's finished ground: the existing ground with the building pad cut into it, the same surface the paving and the footings use.

- **Fence.** In the Railing tool, Fence kind, choose {{ui:Follows the slope}} or {{ui:Stepped}} before you draw. The posts stand on the ground. A gap under a panel over the limit is listed in Problems.
- **Column.** In {{ui:Properties}} of a column choose {{ui:Base}}: {{ui:On the ground}}. The base is the ground height at the column's point, kept as its base offset. Typing a base offset puts it back {{ui:At the level}}.
- **Wall.** In {{ui:Properties}} of a wall tick {{ui:Base on the ground}} and type the {{ui:Step}} (200 mm; 8 in. in an imperial project). The underside of the wall steps with the lowest ground along each step length, below or above its level, through the wall's bottom profile ({{ui:Edit wall profile}} shows it). Doors and windows keep their heights above the level. A curved wall cannot have it.
- **When the ground changes.** Bringing in new ground, changing a pad or a survey makes the fences, columns and walls that stand on the ground again, in the same undo step. One Ctrl+Z takes the change and the rebuilds back together. A column that is not set to the ground is not touched.
- **No ground.** If you delete the ground, the three keep their last heights.

Stairs that end on the ground and window heights are not set from the ground yet.

## Shape the ground with a brush

Push a berm up, cut a swale or level a play lawn right on the ground, and read how much earth that moves.

1. Pick the ground, then {{ui:Shape with a brush}} in its {{ui:Properties}}, or choose {{ui:Shape ground}} in the terrain tools.
2. Choose the mode: {{ui:Raise}} and {{ui:Lower}} add or take the {{ui:Amount}} at the middle of the brush; {{ui:Flatten}} brings the ground to the {{ui:Elevation}} you type (the middle ends exactly there); {{ui:Smooth}} eases the ground toward the average of its neighbors; {{ui:Slope}} runs the ground evenly from one {{ui:Elevation}} to the {{ui:To elevation}} between two clicks.
3. Set the {{ui:Size}} (the radius of the brush) and the brush edge: {{ui:Soft bell}} fades out smoothly, {{ui:Hard edge}} does not fade.
4. Click the ground. Each click is one stroke and one undo step. The plan's contours and the cut and fill figures follow at once; the tool row adds up the cut and fill of the strokes since you opened it. {{key:Esc}} or {{ui:Done}} ends the tool.

- **The pad, paving and slopes stay put.** Points inside the building pad's grading and under paving never move; a stroke across their edge changes only the ground beside them.
- **The existing ground is kept.** Strokes are saved as point edits beside the existing ground, so the cut and fill still compare the existing ground with the finished one, and the pad, paving and regions are joined to the shaped ground again after every stroke. They are saved with the model and come back after you reopen it or recover it.
- **Points are added where they are needed.** Under the brush, large triangles are split so the shape is smooth, up to the ground's point limit; at the limit the brush works on the points the ground has and says so.
- **The volume figure is exact for the stroke:** the height changed over each triangle, summed, in cubic meters.
- **Drag along a path.** Hold the button and move: the brush works along the whole path as one stroke, one Undo step, with one cut and fill for the stroke. {{ui:Raise}} and {{ui:Lower}} lift the middle of the path by the {{ui:Amount}}, as one click does. The ground is worked as you move, dab by dab: in a 3D view that is showing, the changed ground is drawn at once (only the points under the brush are written into it, so a long stroke stays smooth, also on ground of 200,000 points), and the row counts the cut and fill so far. The change is stored as one step when you let go. A click that does not move is one dab as before. {{ui:Slope}} stays two clicks.
- **In the 3D view.** Tick {{ui:Brush in the 3D view}} in the brush row (the 3D view must be showing, for example {{ui:Split}}), or press the same choice on the 3D view itself while the brush is open (it shows at the top left of the 3D view, also when the 3D view is alone). In the 3D view alone, right-click the ground and choose {{ui:Shape ground}}: the brush opens with the 3D choice on. {{ui:Shape ground}} is in the right-click menu on empty ground in the plan too. a circle lies on the ground under the pointer, and a click or a drag with the left button shapes the ground the same way. The other buttons still turn the view.
- The model's own ground is rebuilt once, when you let go (not for each move). While you drag in a plan that has no 3D view showing, the plan draws the path and the running cut and fill. Not yet: shaped brushes.

## Good to know

- The ground needs an IFC4 model, like every new building.
- Contours show on the plan of the ground level at the interval set in the ground's **Properties**; every fifth is heavier.
- The ground is saved as an IFC terrain element (a closed triangulated surface, so sections cut it); the pad and paving are saved with it. Delete the ground to start again — its pad and paving go with it.
