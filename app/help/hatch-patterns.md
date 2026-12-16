---
title: Hatch patterns of your own, and .pat files
summary: Read the hatch patterns of your office from a .pat file, edit their line families with a live swatch, save them back to .pat, and use them for hatch regions and material cut fills.
section: tasks
order: 176
keywords: hatch, hatch pattern, pat, .pat, pattern file, pattern editor, line family, angle, dashes, fill, cut fill, material, office standard, import, export
---

## Where the patterns are

A project keeps its own patterns. Open the window with {{ui:Patterns…}}: on the bar while the {{ui:Hatch region}} tool is on, or under the cut fill pattern in the {{ui:Material library…}}. Save the model to keep them.

## Read a .pat file

1. Set {{ui:Numbers in .pat files are in}} to millimeters or inches. A .pat file has no unit of its own.
2. Click {{ui:Read .pat file…}}. Every pattern in the file is added and drawn in the list. A pattern with the same name as one already there takes its place. Patterns that cannot be read are counted in the message.

## Edit or draw a pattern

A pattern is made of line families. Each family is one set of parallel lines:

- {{ui:Angle}}: in degrees.
- {{ui:Origin X}}, {{ui:Origin Y}}: a point the first line goes through.
- {{ui:Delta X}}: how far each next line is shifted along itself. {{ui:Delta Y}}: the distance between lines (not 0).
- {{ui:Dashes (mm)}}: dash and gap lengths, for example `6, -3`. A negative number is a gap, 0 is a dot. Empty draws whole lines.

The sizes in this window are millimeters. The swatch follows as you type. Click {{ui:Save in project}}. A saved pattern keeps its name, because hatch regions and materials use it by name; a pattern in use cannot be deleted.

{{ui:Save .pat file…}} writes all the project's patterns to one file, in the unit chosen above.

## Use a pattern

- A hatch region: choose it in the pattern list on the bar, or in {{ui:Properties}} of a region you have drawn.
- A drafting view taken into another project brings the patterns it uses. A pattern of the same name already there is the one used.
- A material: choose it as the cut fill pattern. Walls show it in plans and sections at fine detail, on screen, in PDF and in DWG or DXF.

A pattern under 50 mm across is taken as a paper pattern: a new hatch region starts at the view's scale (50 in a 1:50 view), and a wall fill is scaled the same way. A larger pattern is drawn at its real size. Type another pattern scale if you want it.

In the IFC file, other programs get each family's angle and spacing; BimCraft draws the dashes. A drawing with a very fine pattern over a large area is drawn coarser.

## Line a pattern up where it sits

Select a hatch region (or several). {{ui:Properties}} has:

- {{ui:Pattern start X}} and {{ui:Pattern start Y}}: the point the pattern starts at, in the view's own coordinates.
- {{ui:Pattern angle (°)}}: how far the pattern is turned, counter-clockwise. It adds to the angles of the pattern's own lines.
- {{ui:Align pattern}}: click where the pattern should start, then click an edge for the courses to run along. A click away from any edge takes the direction from the start point to that click.
- {{ui:Reset pattern}}: no start point and no angle, as before.

In an elevation or a section, select a hatch region and type the angle and the start point on the drafting bar; {{ui:Align pattern}} is not there.

The values are kept with the region in the project. A region you move takes its pattern along. The plan, sheets and PDF show the pattern where you put it. In DWG and DXF, a placed line pattern is written as a hatch with that base point and angle. Three cases are written as separate lines instead: concrete, insulation and earth fills, a region partly under a masking region, and a region you have not placed.

This section is for hatch regions. It does not move the cut fill of a wall's material, or the tiles of a wall finish (see [Wall finishes](topic:wall-finishes) for where tiles start). Other programs that read the IFC file get each line family's turned angle and spacing, not the start point.

## A pattern on a wall, floor or roof face

A material also has a surface pattern. It is drawn on the faces that an elevation or a section sees (not cuts), under the lines: the two faces of a wall, and the top of a floor or a roof. The cut fill stays as it was.

1. Open the {{ui:Material library…}}. For the material, choose {{ui:Surface pattern}} (a built-in pattern or one of your own), its scale (1 = as large as the cut fill) and its color.
2. The outermost layer of the type decides: a wall's two outer layers give its two faces, and the top layer of a floor or roof type gives the top face. A type whose outer layer has no surface pattern shows none.
3. In an elevation or a section, click {{ui:Align pattern}}. Click a start point on a face that shows a pattern, then click an edge for the pattern to run along (a click away from any edge takes the direction from the start point). The pattern moves and turns on that face only.
4. Or select the wall, floor or roof: {{ui:Properties}} has {{ui:Surface pattern}} with the start point X and Y and the angle for each face, and {{ui:Reset pattern}}. The same three values show in the Align pattern row of the elevation.

The values are measured on the face itself: along the face from the wall's start point (or the lowest corner of a floor or roof) and up the face. A wall's left face is the side to the left of its direction. They are kept as the property set CadCraft_SurfacePattern on the wall, floor or roof, one set of three values per face, so they stay with the element and in the IFC file. Elevations and sections on sheets and in PDF show the pattern where you put it. In DWG and DXF a face seen square on is written as a hatch with that base point and angle; a sloped face is written as separate lines.

The plan does not draw floor or roof surfaces, so a surface pattern does not show there.

