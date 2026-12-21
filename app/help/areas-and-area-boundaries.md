---
title: Areas and area boundaries
summary: Measure gross building area, rentable area or an area scheme of your own with use categories inside boundary lines you draw or take from the walls, list the areas with sums by category and level, and color them on the plan.
section: tasks
order: 35
keywords: area scheme of your own, use category, use areas, DIN 277, NUF, NRF, color fill, legend, sum by category, construction area, area, areas, area boundary, area scheme, gross building area, gross floor area, GFA, rentable, area plan, schedule of areas, pick walls, not enclosed, unenclosed room
---

## What you'll do

Draw the boundaries of an area scheme, place areas inside them, and read the totals.

## Where the tools are

- Ribbon layouts: {{ui:Architecture}} › **Room & Area** › {{ui:Area}} and {{ui:Area Boundary}}.
- Classic layout: the Draw bar › {{ui:Rooms}} menu.

## Steps

1. Choose {{ui:Area Boundary}}. In the row choose the {{ui:Scheme}}: Gross building, Rentable, or a scheme of your own (see below). Each scheme has its own boundaries.
2. Choose how to make the lines in {{ui:Make by}}:
   - **Draw**: click point after point.
   - **Pick walls: center line**: click a wall, and its center line is a boundary.
   - **Pick walls: the face clicked**: click a wall on the side you want; that face is the boundary. For gross building area click the outside of the outer walls.
3. Choose {{ui:Area}}. Choose the same scheme, type a name, number or type if you like, and click inside the boundaries.
4. The area is measured at once. Pick it to change its name, number or type in Properties.

## What follows what

- A boundary made by picking a wall follows that wall: move the wall and the area is measured again in the same step.
- A boundary you drew stays where you drew it.
- Faces of walls that meet at a corner meet there too, so four picked walls close an area with no gaps.
- Area boundaries show on the plan while a room or area tool is in your hand, so they do not clutter the plan the rest of the time.

## If the boundaries do not close

The area is still placed. It says **Not enclosed** and measures nothing until the boundaries close round it. This is advice: nothing is refused. {{ui:Save as IFC}} lists such areas before it writes the file: see [What Save as IFC warns about](topic:files#what-save-as-ifc-warns-about).

## Area schemes of your own and use categories

Gross building and Rentable are always there. Open {{ui:Schemes and fill…}} (in the Area and Area Boundary rows, and last in the {{ui:Rooms}} menu) to add more:

- {{ui:New scheme}} adds an empty scheme. Name it (60 characters at most) and add categories: a code, a name, a color and a group. A project holds up to 20 schemes of its own, each with up to 60 categories. Gross building and Rentable can be given a category list too.
- {{ui:Add Use areas (after DIN 277)}} adds a ready list: NUF 1 to NUF 7, TF (technical area) and VF (circulation area), with the groups NUF (the seven) and NRF (all nine). The list follows the categories of the standard as a starting point, from a public summary. It is not a check against the standard: rename, recolor, add or remove as you need.
- With a scheme that has categories, the Area row and an area's Properties offer a {{ui:Category}} list in place of the typed type. A scheme with no list keeps the typed type.
- Each change in the dialog is one undo step: renaming a category or changing its color carries to the areas, the schedule and the legend. A scheme that areas or boundaries still use cannot be deleted.
- If a file has areas of a scheme that its list does not have, they are kept as they are and shown by the scheme's id.

## The schedule

Left panel › {{ui:Schedules}} › **Areas**: scheme, number, name, type, level, area and perimeter, with a total. A click on a row picks the area. {{ui:Download CSV}} gives the same table.

When a scheme has a category list, the schedule also has a {{ui:Category}} column and, after the areas, sum rows: the area of each category on each level, then of each category in all levels, the group sums (NUF) and the total of the list (NRF). When a level also has gross building areas, a line gives the **construction area**: the gross building area minus the total of the use areas on that level. It is worked out from the two schemes, not measured, and it is only shown for a list whose total is NRF. The same rows are in the CSV.

## Color fill on the plan

Choose a {{ui:Color fill}} for the floor plan in {{ui:Schemes and fill…}}: Off, Room use, or any scheme that has areas on that level. Each category (or room use) is painted in its color, see-through, under the walls and the tags. A legend in the lower left corner of the plan names each color with its code, name and summed area. The choice is kept for that level's plan in the file. The fill and its legend are printed on a sheet and in the plan's PDF. An area that is not enclosed is not painted. A picked room or area keeps its highlight above the fill.

The twelve default colors differ in lightness as well as hue, and the legend always writes the code, so the fill does not rely on color alone. Room use colors are listed in the same dialog and can be changed there.

## In the IFC

An area is an IfcSpace with no body: PredefinedType GFA for the gross building scheme, USERDEFINED with ObjectType Rentable for rentable, and USERDEFINED with the scheme's name as ObjectType for a scheme of your own. An area of your own scheme also carries its scheme id, the category's name as AreaType and the category's code as AreaCategory. A BimCraft from before this version has no such schemes: it reads those areas as gross building areas. The schemes and categories are kept in the project's property set CadCraft_AreaSchemes. It carries GrossFloorArea and GrossPerimeter, and no net area, so it is not mistaken for a room. A boundary is an IfcVirtualElement.

## Not built yet

- A color fill in the DXF export of a plan.
- Choosing the fill for a callout or a ceiling plan on its own: the fill belongs to a level's floor plan.
- Rules that place the boundary for you, such as "to the glass line".

See also [Rooms and room separators](topic:rooms-and-separators), [Room and area tags](topic:room-and-area-tags).
