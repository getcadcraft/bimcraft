---
title: The site's ground, the building pad and paving
summary: Bring the ground into the model from survey points, contours, a LAS / LAZ scan, a GeoTIFF, a LandXML surface (CivilCraft's) or a few spot elevations; cut the house's building pad in with its slopes and cut / fill; drape driveways, walks and patios on it; hand it to CivilCraft as LandXML.
section: tasks
order: 25
keywords: boundary, survey point, ground type, layers, topsoil, subsoil, slab, terrain, ground, site, topography, survey, points, PNEZD, contours, LAS, LAZ, LiDAR, GeoTIFF, DEM, elevation, spot elevation, grade, grading, pad, building pad, cut, fill, earthwork, daylight, slope, driveway, walk, patio, paving, LandXML, CivilCraft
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

**Height, material and color of a region.** In a region's {{ui:Properties}}, {{ui:Height above the ground}} lifts or sinks its top (negative is below; a new region sits 3 mm up), {{ui:Material}} takes one of the project's materials and {{ui:Color}} gives it a color of its own. Where a region goes down into the ground it is cut out of the ground, so the ground's volume and the regions' volumes are not counted twice; a part raised above the old surface stands on top. The {{ui:Ground regions}} schedule lists each region with its kind, material, area, area on the slope and volume.

**From CivilCraft.** CivilCraft's ground comes across the site link (see [Neighboring buildings and the parcel from CivilCraft](topic:site-from-civilcraft)) as editable terrain. When it arrives it replaces the terrain in place and keeps your pads, paving and regions; one undo step puts the previous ground back.

## What stands on the ground

A fence, a column, the base of a wall, the foot of a stair and the top of a floor drawn by outline can take their height from the site's finished ground: the existing ground with the building pad cut into it, the same surface the paving and the footings use.

- **Fence.** In the Railing tool, Fence kind, choose {{ui:Follows the slope}} or {{ui:Stepped}} before you draw. The posts stand on the ground. A gap under a panel over the limit is listed in Problems.
- **Column.** In {{ui:Properties}} of a column choose {{ui:Base}}: {{ui:On the ground}}. The base is the ground height at the column's point, kept as its base offset. Typing a base offset puts it back {{ui:At the level}}.
- **Wall.** In {{ui:Properties}} of a wall tick {{ui:Base on the ground}} and type the {{ui:Step}} (200 mm; 8 in. in an imperial project). The underside of the wall steps with the lowest ground along each step length, below or above its level, through the wall's bottom profile ({{ui:Edit wall profile}} shows it). Doors and windows keep their heights above the level. A curved wall cannot have it.
- **Stair.** In {{ui:Properties}} of a stair choose {{ui:Bottom}}: {{ui:On the ground}}. See [A stair whose foot ends on the ground](topic:stairs-and-railings#a-stair-whose-foot-ends-on-the-ground).
- **Floor by outline.** In {{ui:Properties}} choose {{ui:Top}}: {{ui:On the ground}}. See [A floor on the ground](topic:floors-by-outline-and-ramps#a-floor-on-the-ground).
- **When the ground changes.** Bringing in new ground, changing a pad or a survey, or shaping it with the brush, makes everything that stands on the ground again, in the same undo step. One Ctrl+Z takes the change and the rebuilds back together. What is not set to the ground is not touched.
- **No ground.** If you delete the ground, what stood on it keeps its last heights.

Window heights are not set from the ground.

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

## Boundary

The ground can end where you say: at the plot line, or at the edge of the part you want to show.

1. Select the ground and press {{ui:Draw a boundary…}} in its **Properties** ({{ui:Draw it again…}} once it has one). The Terrain tool's {{ui:Work on}} then reads {{ui:Boundary}}.
2. Pick how to draw it: {{ui:Corners}} (click each corner; click the first corner again, double-click or press {{key:Enter}} to finish) or {{ui:Rectangle}} (two opposite corners). {{ui:From the site outline}} uses the plot outline of the site.

The ground is cut along the boundary, with its sides going down to the base there. The survey is kept: {{ui:Remove boundary}} brings the whole ground back, and each change is one Undo step. The boundary stays when you bring in a new survey, shape the ground or add a pad. A boundary with fewer than three corners, one that crosses itself, one too small to hold ground, or one that misses the ground is refused.

If a building pad, paving or a region reaches outside the boundary you are told before it is applied. They stay in the model. The parts beyond the ground are not drawn, and they come back when the boundary is removed. Footings, plants and other things outside the boundary find no ground there.

## Survey points

Press {{ui:Edit points…}} in the ground's **Properties**. The Terrain tool's {{ui:Work on}} then reads {{ui:Survey points}}, and the points show on the plan. With more than 5,000 points only those near the pointer show.

- **Add** a point: type its height in {{ui:Spot elevation}} (from the level's floor), then click inside the ground where there is no point.
- **Pick** a point by clicking it, then type a new height.
- **Move** a point by dragging it.
- **Delete** the picked point with {{key:Delete}}.

Each is one Undo step. The contours, cut and fill, pad, paving and whatever stands on the ground follow. The existing ground is kept, so cut and fill still compare it with the edited ground. Points inside a building pad's grading or under paving cannot be changed.

## Copy and paste shape points
The ground's {{ui:Properties}} have {{ui:Copy the shape points}} and {{ui:Paste shape points}}. After a paste, click where the lower left corner of what you copied goes. Points copied from a floor take the ground's height at that spot as zero, and the floor's sides and fold lines become **break lines**: the ground's triangles keep them as edges, so a hollow stays crisp. Points under a building pad or paving are left out and counted. One Undo removes a paste. Points copied from the ground keep their real heights on the ground; on a floor the height at the base point is taken as zero.

## Ground type and layers

Under the ground's **Properties**, {{ui:Ground type}} names a list of layers from the top: each with a name, a material from the project (or none) and a thickness. The last layer goes down to the underside; leave its thickness empty. {{ui:New type…}} starts another type, {{ui:Add a layer}} adds one, the arrows reorder them. Types are kept with the project. Every ground starts with one layer called Ground.

With {{ui:Body}} set to constant thickness the layers must fit in that thickness. Sections and elevations show each layer in its material's color and hatch, following the slope, and the 3D view shows them on the sides of the ground. A building pad cuts into the upper layers. Where a pad fills, the top layer takes the fill. Thickness is measured upright.

**Properties** lists the ground's plan area, the volume of each layer and the total, inside the boundary and after the pads. The same figures are in the element's quantities in the IFC file, together with a material layer set. The figures come from the survey and the layers you typed. Designer is responsible for confirming values.

## Save as slab

{{ui:Save the ground as}} chooses what the IFC file holds: a {{ui:Terrain element}} (the usual choice) or a {{ui:Slab}}, for programs that read slabs more readily. Both carry the same body and layer set, and BimCraft opens either as the same ground with its boundary, points, type and pad. A slab may be counted as a slab by other programs and by tools that work on all slabs.

## Worked example: a sloping lot in three layers

A 30 m square that falls 3 m from one side to the other, cut to the part you want and built up in three layers. It takes a few minutes.

Make a text file named `sloping-lot.xyz` with these nine lines (easting, northing, height, in meters):

```
0 0 0
0 15 0
0 30 0
15 0 1.5
15 15 1.5
15 30 1.5
30 0 3
30 15 3
30 30 3
```

### Cut the ground to a boundary

Start a new building in millimeters. Choose {{ui:Terrain}}, set the file's units to meters and open the file with {{ui:Open a survey file…}}. Select the ground and press {{ui:Draw a boundary…}} in its {{ui:Properties}}. With {{ui:Corners}}, click four corners of a square about 20 m on a side inside the ground, then click the first corner again. {{ui:Ground area}} in Properties gives the area inside (400 m² for a square of exactly 20 m).

### Raise a point

Select the ground and press {{ui:Edit points…}}. Type a height about a meter above the ground there in {{ui:Spot elevation}} (2800 in the picture), press {{key:Tab}} and click inside the boundary, away from the other points. The contours bend round the new point.

### Give it layers

Select the ground. In {{ui:Properties}} set {{ui:Depth under the lowest point}} to 3000. Choose {{ui:Ground type}}, then {{ui:New type…}}. Press {{ui:Add a layer}} twice and name the layers from the top: Topsoil 300, Subsoil 1000, and Rock with no thickness. Properties lists each volume. With 400 m² inside the boundary, the topsoil is 120 m³ and the subsoil 400 m³ (area times thickness); the rock takes the rest.

Choose {{ui:Section}}, click once on each side of the ground to run the line down the slope, and open the section. The three layers follow the slope.

### Look at it in 3D

Open the 3D view. The layers show on the sides of the ground and the raised point shows on top. {{ui:Save the ground as}} then chooses a terrain element or a slab for the file.

## Good to know

- The ground needs an IFC4 model, like every new building.
- Contours show on the plan of the ground level at the interval set in the ground's **Properties**; every fifth is heavier.
- The ground is saved as an IFC terrain element or, if you choose, as a slab (a closed triangulated surface, or one for each layer, so sections cut it); the pad and paving are saved with it. Delete the ground to start again — its pad and paving go with it.
