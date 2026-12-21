---
title: Wall finishes, tile set-out and substrates
summary: Put finishes on the two faces of a wall, lay out tiles from a start point, set the substrate layers behind them, and read the quantities in the wall finish schedules.
section: tasks
order: 82
keywords: wall finish, finishes, tile, tiles, set-out, splash-back, shower wall, waterproofing, substrate, adhesive, joint, waste, covering, schedule, quantity
---

## What you'll do

Finish the faces of walls (paint, board, tile) and read how much of each finish the building needs.

## Steps

1. Open {{ui:Draw}} › {{ui:Walls}} › {{ui:Wall finishes…}}. A panel opens over the drawing.
2. Pick a wall. On the {{ui:Face}} tab choose its left or right face, then add a finish: {{ui:Full height}}, {{ui:Splash-back}}, {{ui:Shower wall}} or {{ui:By corners}}.
3. For a tile finish, choose where the set-out starts (a corner, the center, an opening's edge or a point), the tile direction and a straight, brick or diagonal pattern (the diagonal turns the grid 45 degrees about the start point and cuts the tiles at the edges, the openings and the zones over it). To pick the corners of a zone on the wall itself, open the elevation that looks at the wall and use {{ui:Finish zone}} there (see Edit in elevations and sections); the tile set-out is drawn on that view. The count of whole and cut tiles shows at once.
4. On {{ui:Finish types}} make or change a type: name, kind, the tile size and joint, waste, and the build-up from the wall outwards (substrate, waterproofing, adhesive, finish).
5. On {{ui:Substrates}} change the substrate layers on their own and read what the wall measures finished.
6. On {{ui:Schedules}} read the wall finishes by zone, by finish and by room.

## What you should see

- The finishes drawn in the plan and as coverings in the model; moving or retyping a wall moves its finishes with it.
- Every change is one undo step.
- Quantities net of openings. Tile counts marked with ≈ are estimates.

## Good to know

- The panel advises and never blocks.
- Wall finishes also appear in {{ui:Schedules}} as Wall finishes by zone, by finish and by room.
- A tile type also takes an {{ui:Adhesive (kg/m²)}} rate, a {{ui:Grout density (kg/L)}} and the {{ui:Spacers in a pack}}; its adhesive, grout and spacers are listed in the Finishing materials schedule. Grout needs a thickness on the finish layer. The start values are our own: check the product sheet. See [Room finishes and finish schedules](topic:room-finishes).
- Tick {{ui:Use offcuts}} on a tiled wall finish type and the schedules gain a {{ui:Saved by offcuts}} column: a cut piece is taken from the leftover of an earlier cut of the same finish (zone after zone, in the order of the schedule) when it is large enough in both directions, with one joint lost to the saw, and each piece taken that way is one tile saved. Offcuts are not shared between a finish here and one in the Room finishes dialog.
- Skirting, cornices and copings with a drawn shape along a wall are swept from a profile: see [Profiles and sweeps](topic:profiles-and-sweeps).
