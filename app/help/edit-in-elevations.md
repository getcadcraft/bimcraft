---
title: Edit in elevations and sections, sheet sizes, title blocks and renaming
summary: Click a figure and type a size in an elevation, a section or the 3D view, move walls, doors, windows and levels and draw walls, openings, levels, dimensions and notes right in an elevation or a section, keep your own sheet sizes and title blocks as data, and rename families, sizes and elements from the project browser.
section: tasks
order: 36
keywords: ceiling height in section, drag ceiling, curtain wall in elevation, ramp height in section, footing depth, move footing in section, move pipe in section, duct height, cable tray height, move equipment in elevation, railing height in elevation, move object in section, mark in section, mark in elevation, tag in elevation, tag all untagged, drafting line, hatch in section, hatch in elevation, masking region in section, detail lines, trim to floor edge, click a figure, type a size, temporary dimension, sill height, head height, type a dimension in elevation, dimensions in 3D, click-and-type dimensions, new level in elevation, dimension in elevation, edit in elevation, edit in section, elevation view, section view, move wall in elevation, window sill, level height, drag level, draw wall in section, notes on elevation, annotation, sheet size, custom sheet size, paper size, title block, title block template, sheet format, border, fields, client, drawn by, revision, rename family, rename type, rename element, project browser
---

## What you'll do

Change the building where you see it from the side, set up the sheets your office uses, and give families, sizes and elements the names you want.

## Edit in an elevation or a section

An elevation or a section is a view, like a floor plan. It opens in the drawing area where the plans show, not in a separate window.

1. Turn on {{ui:Draw}}. Either click an elevation mark on a floor plan (every floor plan has a mark for North, East, South and West outside the building), or open {{ui:Elevations}} or {{ui:Sections}} in the {{ui:Project browser}} and click a row: the view opens for editing at once. The small printer button at the end of the row plots it: a new sheet opens with that view already on it. In a layout with view tabs each view you open, a floor plan, a ceiling plan, an elevation, a section or the 3D view, has a tab of its own on the view bar: close it with its x, and drag a tab (or press Alt+Left or Alt+Right on it) to put it in another place.
2. The view opens as the sheets draw it, with what you can change on top. Its row in the project browser is marked as the current view. {{ui:Back to the plan}}, a click on a plan row, another level or a drawing tool takes you back to the plan.
3. With {{ui:Select and move}}:
   - drag a wall that faces the view along it;
   - drag a door or window along its wall, and a window up or down to change its sill;
   - drag a level's line up or down to change its height;
   - drag a note;
   - click a floor, roof, beam, column or stair: square grips show, and you drag them (see **Floors, roofs, beams, columns and stairs** below);
   - click a ceiling, curtain wall, ramp or footing: see **Ceilings, curtain walls, ramps and footings** below.
4. {{ui:Door}} and {{ui:Window}}: click on a wall where it goes (a window at the height you click).
5. {{ui:Wall}} (sections): click where it starts and where it ends on the section's plane; it is drawn on the level under your first click, up to the next level.
6. {{ui:Note}}: click and write in the box that opens in the view. Notes are kept in the file and drawn on every sheet that shows the view.
7. {{ui:Level}}: click at the height where a new level goes. It is as tall as the gap to the level above (3000 mm at the top); drag its line to change it. A second level within 50 mm of another is refused.
8. {{ui:Dimension}}: click where it starts and where it ends. The clicks catch wall, door, window and level edges, and the dimension is horizontal or vertical, whichever way you move. It is kept in the file and drawn, with its length, on every sheet that shows the view. Click it with {{ui:Select and move}} to pick it.
9. {{ui:Mark}}, {{ui:Tag like this one}} and {{ui:Tag all untagged}} (in the lab): see [marks in elevations and sections](topic:tags-and-schedules). {{ui:Tag tread}} and {{ui:Number risers}} label the steps of a stair: see [riser numbers and a tread tag](topic:stairs-and-railings).
10. {{ui:Finish zone}}: put a wall finish on the face this view looks at. Pick the finish type next to the button (make one first in {{ui:Wall finishes}}, tab {{ui:Finish types}}), click one corner on a wall and then the opposite corner. The zone is measured along the wall and up from its base, and it is one undo step. The finish zones of that face are drawn on the view, and a tile finish shows its tiles up to the cut line: the whole tiles in outline, the cut ones shaded. {{ui:Show finishes}} turns the drawing off.
11. {{ui:Delete}} or the Delete key removes the picked wall, door, window, floor, roof, beam, column, stair, ceiling, curtain wall, ramp, footing, placed object, equipment, device, railing, run, dimension, note or mark. Ctrl+Z undoes the last change while the view is open. Esc goes back to {{ui:Select and move}}; pressed again it returns to the plan.

Each change is the same change the plan makes, one undo step: the plan, the 3D view and the sheets follow.

{{ui:Solid}} in the view's toolbar draws an outline in this view and extrudes or turns it: see [Solids drawn in the model](topic:free-solids).

## The units of a dimension in an elevation

A dimension you place with {{ui:Dimension}} in an elevation, a section or an unrolled elevation is kept as two points of the view. It is not tied to an element and does not follow one. When walls, doors or windows have [units of their own](topic:plan-dimensions#units-of-one-object), BimCraft looks at what the two ends lie on now and writes the figure in those units, with the unit after it (600 cm):

- An end is on a wall, door or window when it lies on its edge: the left or right edge for a horizontal dimension, the lower or upper edge for a vertical one. An end that is only in line with the edge of a door or window counts too, as long as it is on the same wall: along the foot of the wall, for example.
- Both ends on one element: its units. A door or window and its wall: the door's or window's, else the wall's. Two elements: their units when both have the same ones.
- An end on a level line that is also the foot or the top of a wall counts as the wall's.

In every other case the figure is in the drawing's units: an end on nothing, on a level line alone, on a floor, roof, beam, column or other element, or on a wall that a nearer wall hides; and an end where several elements meet, such as walls of two levels, when they do not have the same units. Move a wall or a window and its old dimension no longer lies on it, so the figure goes back to the drawing's units: place the dimension again.

## Crop from a scope box and split a view

A section or elevation can stop where a scope box stops, and a long one can be split into dependent views for several sheets: see [Views and sheets](topic:views-and-sheets). (In the lab.)

## Drafting lines, hatch and masks

In the lab. An elevation or a section has a second row of tools for drawing over the view: {{ui:Line}}, {{ui:Polyline}}, {{ui:Rectangle}}, {{ui:Arc}}, {{ui:Circle}}, {{ui:Hatch}} and {{ui:Mask}}. What you draw belongs to that view only. It is kept in the file, is cut by the view's crop, and is drawn on the sheets that show the view, in their PDF, and in the drawing set's DXF and DWG. A floor plan does not show it.

1. Pick a tool and click the points. {{key:Enter}} or a double-click ends a polyline, a hatch or a mask; a click on the first point closes it. An arc is its start, its end, then a point on it.
2. Points catch the ends, middles and edges of what the view draws, level lines, and other drafting. Which of these catch follows the snap settings. Hold {{key:Shift}} to keep a segment level or upright.
3. With {{ui:Select and move}}, click an item to pick it ({{key:Shift}} adds another), drag it to move it, and press {{key:Delete}} to remove it.
4. {{ui:Move}} and {{ui:Copy}}: pick the item, then click the point to go from and the point to go to.
5. {{ui:Trim / extend}}: click the edge (an edge of the model, a level line or a drafting line), then click the drafting line on the part you want to keep. A line that stops short of the edge is carried on to it. Only open lines and polylines are trimmed.
6. {{ui:Pattern}} and {{ui:Pattern scale}} set the hatch; {{ui:Draw its edge}} sets the edge of a mask. {{ui:Line weight}} and {{ui:Line type}} set the pen. Changing one while an item is picked changes that item.

Each change is one undo step. Deleting a section line deletes the drafting of that section. Changing a section's line afterwards does not move what you drew, so look the view over after you move or turn it. Insulation lines, splines and detail pieces are drawn on plans and drafting views, not here.

## Floors, roofs, beams, columns and stairs

In the lab. With {{ui:Select and move}}, click a floor (in its thickness), a roof, a beam, a column or a stair. Where several lie under the click the smallest is picked; click the same spot again to pick the next larger one. The picked one shows square grips:

- **Floor**: drag it up or down, by its middle or its top face. The status line shows its offset from its level, as the **Offset** box in **Properties** counts it. Drop it on another level's line and its top stands level with that line.
- **Roof**: drag its eave up or down; the height is kept as the roof's plate height above the level of its walls.
- **Beam**: the middle grip moves it up or down; while the beam lies in the plane of the view (within 10°) it also moves along the view, and the end grips make it longer or shorter, with the columns and joints following as they do from the plan. A beam turned away from the view moves up and down only.
- **Column**: the top and base grips change its height and its base offset; the middle grip moves both. A top dropped on a level's line runs to that level.
- **Stair**: the top grip. Drop it on a level's line and the stair runs up to that level; between levels it goes up the height you drag to. The risers are counted again, and a height the stair's rules refuse is refused with the rule's own message.

**Catching levels.** While you drag, a height catches a level's line first, then the top or bottom edge of a wall, door, window or another member, within 8 pixels. The status line says what it caught ("Caught Level 2."). Hold {{key:Alt}} to switch catching off; heights then go in steps of 10 mm. A pinned element refuses to move, with the pin's message. Each change is one undo step.

**Click and type.** Click a floor, a column or a beam and its figure stands on it: a floor's offset from its level, a column's height, a beam's top above its level. Type the size and press {{key:Enter}}, as with the other figures.

## Ceilings, curtain walls, ramps and footings

In the lab. In a section or an elevation, with {{ui:Select and move}}, click the ceiling's line, the curtain wall, the ramp or the footing. A ceiling is picked in front of the wall behind it; click the same spot again for the next thing under it. The picked one shows square grips, and the status line says its heights above its level.

| Picked | Grips | What a drag does |
|---|---|---|
| Ceiling | middle | Raises or lowers it: the ceiling's height above its level. The room under it and the ceiling plan follow. |
| Curtain wall | top, base | Change its height or where it starts. A top that follows a level stays tied to it, and its offset from that level changes. |
| Curtain wall | middle | Moves the whole wall up or down. |
| Curtain wall | the two ends | Make it longer or shorter along the view. They show only while the wall lies in the plane of the view (within 10°). |
| Ramp | top, base | Change the height of its top or of its foot. The ramp keeps its length in the plan, so its slope changes. |
| Footing | middle | Moves it up or down. A pile cap's piles go with it. |
| Footing | depth (at the underside) | Makes it deeper or shallower; its top stays. |

- **Catching.** As for the other kinds, heights catch level lines and the edges of what the view shows, the status line says what was caught, and {{key:Alt}} switches catching off.
- **Ramp rules.** A height that would break a rule of the ramp's rule set (for a plain ramp, steeper than 1:12) is refused with the rule's sentence and nothing changes. A ramp that is already steeper can still be made gentler. A top that is dragged away from a level's line is no longer tied to that level.
- **Shaped curtain walls.** A curtain wall cut by a roof, or with a shaped top or outline, has no top or base drag: the status line says so. Its middle grip still moves it.
- **Figures.** A ceiling shows its height, a curtain wall its height and base, a ramp its top and base, a footing its top and depth. Click one, type and press {{key:Enter}}.
- {{ui:Delete}} removes the picked one. A pinned one refuses, with the pin's message. Each change is one undo step.

A ramp's width, length and place in the plan, a footing's place and size in the plan, and a curtain wall's grid are not changed here: use the plan or **Properties**.

## Objects, equipment, railings, pipes, ducts and cable trays

In the lab. With {{ui:Select and move}}, click a placed object or family (a table, a basin), a piece of equipment, an electrical device, a railing, or a pipe, duct or cable tray. A run is picked on its drawn body, the others anywhere on their outline. The status line says the height above its level, and a figure you can click and type stands on it.

- **Objects, equipment and devices**: one grip in the middle. Drag it up or down and along the view; hold {{key:Shift}} to keep to one direction. The base catches level lines and edges. A thing on a wall moves along the view only while that wall faces the view (within 10°). Pipes and ducts fixed to a piece of equipment follow it.
- **Railings**: grips for the base and the top change the base height and the railing's height; the middle grip moves the whole railing. A stair's handrail follows its stair, so only its height can be changed.
- **Pipes, ducts and cable trays**: grips at both ends and in the middle. Drag the middle up or down and the whole run moves, with the runs joined to it; a joined vertical piece stretches or shortens. Drag it along the view to shift it sideways (only for a run seen side on or end on, within 10°). Drag one end up or down and the run takes the slope that results. A duct or tray also shows its underside height, which catches edges such as a ceiling. A run fixed to a piece of equipment is not moved: move the equipment instead.

{{ui:Delete}} removes the picked one, and each change is one undo step. A pinned one refuses, as in the plan.

## Click a figure and type

In the lab. With {{ui:Select and move}}, click one thing in an elevation or a section and its sizes stand on it as figures:

- **Door or window**: head height, width, height, the distance to each end of its wall and to the next door, window or opening on each side. Where another wall crosses or butts into its wall nearer than the end or the next opening, the distance on that side runs to that wall's face. A typed distance that would take it past the end of the wall or into another opening is refused. A window also shows its sill height; a door's head follows its height, so its head figure only reads. Heights are counted from the level the wall stands on, as the **Sill** box in **Properties** counts.
- **Wall opening** with no door or window: sill, head, width, height and the distances.
- **Wall**: height, base offset, length, and the names of its base and top levels (the names only read; change **Wall height** in **Properties**). A wall seen end-on shows its heights.
- **Floor** (click inside its thickness, where no wall or line is): thickness, and the height to the floor above. Typing the second one moves the floor above.
- **Level line**: the distance to the level below and above. Of each pair the upper level moves, and the levels over it go with it.

1. Click a figure. A white field opens on it.
2. Type the size and press {{key:Enter}}. {{key:Esc}}, or a click elsewhere, leaves it as it was.

When the drawing has a [second unit](topic:plan-dimensions#a-second-unit-in-brackets), a figure shows it in brackets. The field opens without it: type in the first unit.

Typing does what the same box in **Properties** does, in one undo step, and what **Properties** would refuse (a pinned wall's length, a size that does not fit) is refused with the same message. A length or width shows only while the wall is square to the view (within one degree); heights always show.

**In the 3D view**, pick one wall, door or window: the same figures lie on the face of the wall you are looking at, and you click and type them the same way. They step aside while the view is moving.

**Turn them off**: the **123** button, {{ui:Click-and-type dimensions}}, beside the plan's dimensions button and in the 3D view's toolbar, has a box each for {{ui:Floor plans}}, {{ui:Elevations and sections}} and {{ui:3D view}}. The choice is kept in this browser.

Not built: figures for roofs and stairs. A floor dropped on another level's line takes the offset that puts its top there; it stays on the level it was drawn on.

## Sheet sizes and title blocks

1. Open a sheet ({{ui:New sheet}}, or one of yours under {{ui:Sheets}}). Beside {{ui:Paper}} are {{ui:Title block}} and {{ui:Formats…}}.
2. {{ui:Paper}} lists every standard size (Letter to Arch E, A4 to A0) and your own.
3. {{ui:Title block}}: {{ui:Strip (bottom)}}, {{ui:Column (right)}} with the usual fields, or your own. The fields of the one you pick show under the sheet's name: type the client, who drew it, the revision.
4. {{ui:Formats…}} makes your own: a sheet size (name, width, height, border) and a title block (where it goes, its width, its fields one per line; end a field with * to make it large).
5. {{ui:Export}} saves them as a library file and {{ui:Import…}} adds one to another model. They are kept in the model, so a template carries them.

## Rename families, sizes and elements

1. In the {{ui:Project browser}}, open {{ui:Families}}.
2. The pencil beside a family renames it; every size's type takes the new name.
3. Open a family's sizes to rename a size, or an element placed from it (up to 40 per size are listed).

Each rename is one undo step.
