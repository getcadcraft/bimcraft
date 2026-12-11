---
title: Room finishes and finish schedules
summary: Say what covers the floor, walls and ceiling of each room, add zones such as a tiled splashback, and get finish schedules by room, wall and zone with areas, tile counts, grout and adhesive, paint cans and door casings.
section: tasks
order: 22
keywords: wallpaper, wallpaper rolls, strips, pattern repeat, half-drop, cutting plan, finish, finishes, finish schedule, room finishes, floor finish, wall finish, ceiling finish, skirting, tile, tiles, cut tiles, tile count, waste, substrate, screed, backing board, plaster, grout, adhesive, tile spacers, offcuts, diagonal tiles, brick bond, paint, primer, coats, cans, coverage, door casing, architrave, trim, jamb extension, finishing materials, zone, splashback, dado, wet area, interior, quantities
---

## What you'll do

Tell BimCraft once what each room is finished in. The finish schedules then give the areas, the tiles to order and the substrate volumes, and change with the model.

These finishes are data: names, areas and quantities. They build nothing. To stand a real lining wall inside a room, use [Finish walls](topic:wall-tools).

## Steps

1. Turn {{ui:Draw}} on, open **Schedules** in the left panel and click **Room finishes**.
2. Under **Finish types**, click **Add a finish type**. Give it a name, a kind (Tile, Sheet, Coat or Board) and a thickness. For a tile, give the tile length and width, the joint and a waste allowance in percent. If something goes under the finish (a screed, a backing board, a plaster coat), name it under **Substrate** and give its thickness.
3. Under **Rooms**, choose the floor, wall and ceiling finish of each room. Type a skirting name and its height if the room has one.
4. Under **Zones**, click **Add a zone** for a part of a room that takes another finish:
   - a **wall** zone is a band between two heights above the floor (a tiled splashback from 0 to 1200, a dado). It is on every wall of the room, or pick walls of that room in the model and click the **On** button to keep it to those;
   - a **floor** or **ceiling** zone is an area you type. It is taken out of the room's own finish.
5. Under a tile finish, set the **adhesive** (kg/m²), the **grout density** (kg/L) and the **spacers in a pack**; tick **Use offcuts** to buy fewer tiles. Under a Coat finish, set the **coats**, the **coverage**, a **primer coat**, the **can sizes** and a waste. The figures under each finish follow what you type. Rates are typed in metric units whatever the project's length units.
6. For a tiled floor, choose the pattern under the floor finish of the room: **Laid straight**, **Brick bond** or **Diagonal (45°)**. Brick bond and diagonal floors are also drawn on the plan.
7. Under **Door casings**, tick **Count door casings** and give the casing width, the length it is sold in and the frame depth. Tick **Windows too** for windows.
8. Click **Save**. It is one step in Undo. Lengths are typed in the project's units.

The start values of the adhesive rate, grout density, pack, coats, coverage, can sizes, casing width, stock length and frame depth are our own, not a standard or a maker's figure: check them against the product sheet and what you buy.

## The schedules

These entries join the Schedules list:

- **Finishes by room**: each room with its floor, wall and ceiling finish, their areas, and the skirting with its length.
- **Finishes by wall**: each stretch of wall on a room's side and the band of it a finish covers, with its length, gross area, deductions, net area and, for tiles, whole tiles, cut tiles and tiles to order.
- **Finishes by zone**: each zone with its finish, net area, tiles and substrate volume.
- **Finish quantities**: one row per finish: net area, whole and cut tiles, tiles to order, the substrate and its volume, and the finish's own volume. With **Use offcuts**, a last column says how many tiles were saved.
- **Finishing materials**: adhesive, grout and tile spacers by room and finish, paint and primer in liters and cans, door casings and jamb extensions by length. It is there once there is something to buy. Export it like any schedule.

Group, total, save and export them like any schedule: see [Lay out, save and export a schedule](topic:schedule-layouts). Click a figure to select what it came from: the deductions of a wall select its doors and windows.

## How finishes are measured

- **Walls**: each stretch of wall on the room's side, its length along the room times the height the finish covers, less the part of each door and window inside that height. A wall lower than the room is finished to its own top. The project's measurement method decides which openings are too small to deduct ([Schedules](topic:plan-schedules-and-pdf)).
- **Floors and ceilings**: the room inside its wall faces, less the islands in it.
- **Skirting**: the room's wall length less the width of its doors. While door casings are counted, it stops at the casing: the door width plus twice the casing width.
- **Tiles**: laid as a grid from one corner of the surface, with one joint between tiles. A tile wholly on the surface is a whole tile; a tile partly on it (at an edge, round an opening) is a cut tile. Tiles to order are whole plus cut, plus the waste allowance, rounded up. Every cut tile is counted as a new tile unless the finish says **Use offcuts**.
- **Brick bond and diagonal floors**: laid from the same corner as the straight grid; a diagonal floor is that grid turned 45 degrees.
- **Substrate volume**: the net area times the substrate's thickness.
- **Wallpaper**: a sheet finish sold in rolls is counted in strips and rolls, not by area: see "Wallpaper in rolls" below.
- **Use offcuts**: a cut piece is taken from the leftover of an earlier cut of the same finish when the leftover is large enough in both directions, with one joint lost to the saw. A tile is turned a quarter to fit only if **Tile has a direction** is not ticked. Angled cuts are taken at their bounding rectangle. The counts of whole and cut tiles stay; the tiles to order drop.
- **Grout**: the length of the joints in the layout (each joint once, the joint round the edge included) times the joint width and the tile thickness (the finish's **thickness**; with none typed there is no grout figure). The weight uses the density.
- **Adhesive**: the net area times the rate. **Spacers**: one where joints meet inside the surface.
- **Paint**: the net area, with openings already taken off, times the coats, divided by the coverage, plus the waste. Primer is one coat at its own coverage. The cans are the fewest that hold it, and of those the ones with least left over. A total over several rooms can need fewer cans than the rooms added up.
- **Door casings**: two legs of the opening height and a head of the width plus twice the casing width, on both faces of an inner wall and on the inside of an outer wall. A wall thicker than the frame gets a jamb extension two heights and a width long, as wide as the difference. A Library door's own frame depth is used where it has one. The lengths to buy are cut at the long point of each miter and fitted longest first. A window sill is not counted.
- A count marked **≈** is worked out from the area instead of laid out tile by tile: a surface with a typed zone taken out of it, or a very large one.

## Wallpaper in rolls

Tick **Sold in rolls** on a **Sheet** finish and give the **roll width**, the **roll length**, the pattern **repeat** (0 for a plain paper), how the pattern is matched (**No match**, **Straight** or **Half-drop**) and a **trim** added to every strip. A room that has this finish on its walls gets a **Start at** choice: the wall edge where the first strip goes (the first edge by default). Once any finish is sold in rolls, a **Wallpaper** entry joins the Schedules list; without one it is not there.

- **Strips**: the walls are walked from the start corner, round the corners, in strips one roll wide. The last strip of a walk counts whole. A strip is as long as the height the finish covers plus the trim.
- **Doors and windows**: a strip wholly within a door is one short piece above it; wholly within a window it is two pieces, above it and below it down to the sill. A strip that only partly meets an opening is full length.
- **Zones**: a wall that another finish covers in full takes its strips out; where a zone covers only part of the height, the strip is cut to the height left.
- **Pattern**: a full strip starts on the roll at the next multiple of the repeat. With half-drop, every second strip starts half a repeat later.
- **Rolls**: full strips are cut first, in wall order, and a new roll is opened when the next strip does not fit. Each short piece is then cut from what is left at the end of the earlier rolls at a mark that matches, or from a new roll. The result is the same every time.
- **Schedule**: per room and finish, the strips, the short pieces, the length cut and the rolls it touches; per finish a total line with the rolls to buy, the waste in length and in percent.
- **Cutting plan (CSV)**: the button under the schedule saves one line per piece: finish, roll, piece, room, wall, length and start mark on the roll. A roll shorter than a strip is said in the schedule's note and no plan is made.

Not worked out: sloped or curved walls, ceilings, strips drawn on elevations. Imperial roll sizes are typed like any length.

## Good to know

- The finishes are kept in the building file (property set `CadCraft_Finishes` on the project). Each room that has a finish also gets the standard IFC property set `Pset_SpaceCoveringRequirements`, so other programs read the names.
- The tile layout starts at a corner. A layout centered on the room, the start that saves most tiles, herringbone, waterproofing of wet rooms, price lists, and skirting corner or end-cap pieces are not worked out.
- Wall finishes drawn with the **Wall finishes** tool give adhesive, grout and spacers in Finishing materials too (without offcuts). Do not put both on the same wall surface, or it is counted twice.
- A curved wall, and a room boundary that is not a wall (a room separator), is listed as **Other boundary** with its length and no openings.
- The **Finishes** entry that was there before lists the finish layers of the wall types; **Layers: area and volume** lists every layer of every layered type. The room finishes here are what is applied to the room on top of those.
- An assistant can set finishes for you with `finishes_set`: see [Let an AI assistant work with your model](topic:assistants).
- Curtains and blinds for the windows of each room have their own schedule: see [Curtains and blinds for each window](topic:curtains-and-blinds).
- A trim with a drawn shape, such as a skirting board that follows the walls and stops at doors, is a sweep, not a room finish: see [Profiles and sweeps](topic:profiles-and-sweeps). The skirting named here is only a name and a height for quantities.
