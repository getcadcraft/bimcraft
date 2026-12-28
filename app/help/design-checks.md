---
title: Design checks: does the design work to live in and to build
summary: Rooms with no door, doors and windows with no room left on their wall, stairs and ramps against your own figures, floor edges with no guard where the ground meets each outside wall how far each beam end sits on its support and walls and columns that sit off the drawing under the plan, in their own tab beside Properties.
section: tasks
order: 31
keywords: outside the shell, sticks out, through the roof, outside the walls, overhang, BCF, meant to stick out, design checks, design review, room with no door, headroom, stair width, riser, tread, ramp slope, ground, grade, beam bearing, bearing length, seat, seating, precast, beam on wall, support length, buried wall, hanging wall, ground slopes to the wall, off the drawing, against the drawing, traced drawing check, underlay, profile, CSV, guard, railing, half wall, sunk floor, raised floor, buildability, livability, ceiling air terminals, diffuser, grille, ceiling grid, ceiling panel, cut panel
---

## What you'll do

Ask whether a design works to live in and to build, and fix what you find. The Design checks tab is beside {{ui:Properties}} on the right, for any building.

## Three different checks

| Check | The question it answers |
| --- | --- |
| {{ui:Design checks}} | Does the design work to live in and to build? |
| {{ui:Clash check}} | Do elements run into each other, such as a duct through a beam? See [Check for clashes](topic:clash-check). |
| {{ui:Model checks}} | Is the data in the model sound: properties, IDs, levels, stacked copies? See [Check a model for common problems](topic:model-checks). |

Design checks never reports elements that overlap or get in each other's way, and does not repeat Model checks. The tab has a button that opens each of the other two.

## Steps

1. Open or start a building.
2. Open {{ui:Design checks}} on the right. It reads the model, and reads it again after each change while the tab is on screen.
3. Read each finding: what it is, why it matters and its figures.
4. Click {{ui:Show}} to select the elements and zoom to them.
5. Fix the design. Some findings from an add-on have a button that makes the change.
6. Open {{ui:Limits you can type over}} and type your own figures.

## What it looks at

- **Doors and windows** in walls drawn with the Wall tool: one that reaches past the end of its wall or into a corner, one taller than its wall, and one that leaves less wall beside it or over it than your figure.
- **Rooms**: a space closed by walls with no door, full-height gap, room separator, stair or ramp leading into it. A space smaller than your smallest room is not counted. A counted room under **{{ui:Smallest room to live in}}** gets a look finding, see [A room smaller than the area you type](topic:design-checks#a-room-smaller-than-the-area-you-type).
- **Stairs and ramps**: width, riser, tread and slope against your figures, and the clear height over every step and along every ramp, measured to the floors and ceilings above. A stairwell or other opening in a floor counts as open.
- **A level no stair reaches**: in a building with more than one level that holds a floor you drew or a room, a level above the lowest one where no stair or ramp starts or ends. A level with no floor and no room is not asked for a stair.
- **Raised and sunk floor edges**: an edge of a floor you drew where the drop is more than your figure, with no wall, half wall or guard railing of your guard height, and no stair or ramp arriving there. A handrail is not a guard.
- **Ground along outside walls**: where the site's finished ground meets each outside wall. See the next heading.
- **Beam bearing**: how far each end of a beam sits on its wall, column or girder. See [Beam bearing](topic:design-checks#beam-bearing).
- **Door clearance**: a pipe or duct run, a piece of equipment, a family element that is not furniture, or a column that stands in a door's swing or on the clear space in front of it. See [Door clearance](topic:design-checks#door-clearance).
- **Outside the shell**: beams, members, ceilings and floors that come out past the outside face of the walls or through the roof. See [Parts that come out of the building](topic:design-checks#parts-that-come-out-of-the-building).
- **Ceiling air terminals**: a diffuser or grille that does not sit in a panel of its suspended ceiling's grid, or is not at the ceiling's height. See [Ceiling air terminals](topic:design-checks#ceiling-air-terminals).

Add-ons can add their own findings under their own heading. The Dome generator lists its dome findings there.

To see every stair against a building regulation pack in one table, and refit the risers and going, use {{ui:Check stairs}}: see [Stairs and railings](topic:stairs-and-railings).

## Ground along outside walls

In the lab build (0.15). When the model has ground (see [The site's ground, the building pad and paving](topic:terrain)), the group {{ui:Ground along outside walls}} reads the finished ground just outside each outside wall, from one end to the other, and again 1 m further out. The finished ground includes the building pad's grading and every brush stroke.

For each wall you get the ground at its two ends, the lowest and highest, the wall's base, a profile drawing and a table of the heights. All heights are measured from the floor of the wall's own level: a minus sign is below the floor. The walls are named by the side of the plan they face. Each drawing, table and CSV runs from left to right as you see the wall from outside.

In the drawing, the shaded area is the ground at the wall, the dotted line the ground 1 m out, the dashed line the floor and the thick line the base of the wall.

| Flag | When |
| --- | --- |
| {{ui:buried}} | The ground stands more than your figure above the floor. The starting figure is 0, so any ground above the floor is flagged. |
| {{ui:hanging}} | The gap between the ground and the wall's base is more than your figure (starting figure 300 mm). A wall with {{ui:Base on the ground}} is measured to its stepped base. With a foundation drawn on the level the finding is only {{ui:Look at}}: check that the foundation reaches down there. |
| {{ui:slopes to the wall}} | The ground 1 m out is more than your figure higher than at the wall (starting figure 20 mm). |

The spacing of the heights (starting figure 500 mm) and the three figures are under {{ui:Limits you can type over}}. Tick {{ui:Only the selected walls}} to check just the walls you picked, outside walls or not. {{ui:Save heights as CSV}} writes one line for each height, in millimeters or, with imperial units, in feet. The flagged walls are also in {{ui:Problems}}.

An upper wall that stands on the building below is left out unless the ground reaches it.

**What it does not see:** a dip or bump between two heights; drains, waterproofing, retaining walls, light wells, decks and the kind of soil; how deep a foundation reaches. Curved walls and imported ground with very large triangles have not been tried. It is not a code check.

## Beam bearing

In the lab build (0.16). The group {{ui:Beam bearing}} measures how far each end of a beam you drew sits on what carries it, and lists the ends that sit too little or rest on nothing. It is an aid: the engineer decides.

**What a seat is.** The **seat** (also called the bearing length) is the length of the beam's center line, measured from the end inward, that lies inside the outline of the wall, column or beam that carries it. A beam that stops at the far face of a 200 mm wall has a 200 mm seat. A beam that meets a wall at a slant is measured along the beam, which is the long way: at 45 degrees over a 200 mm wall the seat is 283 mm, although the wall is still 200 mm wide.

**What counts as a support.** A wall or column whose top is within 25 mm of the beam's underside, or one that holds the beam's whole depth inside its own height (the beam is built into it). A beam counts as a support where the other beam's end meets its side, at an angle. When several qualify, the longest seat is used.

**How much is needed.**

| Beam | Starting figure | Where it comes from |
| --- | --- | --- |
| Concrete | the clear span divided by 180, and at least 75 mm (3 in) | figures commonly published for precast members |
| Steel | 100 mm (4 in) | a starting figure of ours, not from a standard |
| Timber | 40 mm (1 1/2 in) | a starting figure of ours, not from a standard |

The clear span is the distance between the inner faces of the two end supports, or the beam's length when one is missing. A project in feet or inches starts from the inch figures.

**What is listed.** An end with too little seat is {{ui:Act on}}. An end with no support is {{ui:Look at}}: {{ui:resting on nothing}}. An end with a wall, column or beam within 500 mm beyond it, or a wall or column topped no more than 1 m under it, is an end that stopped short. An end that runs on more than 5 mm past the far face of its last support is a free end (a cantilever): it is not listed, and the group says how many there are. A support in the middle of a beam is not measured. A level with beams but no wall, column or carrying beam gets one line, not one for each end. {{ui:Show}} selects the beam and its support and zooms to the end. Each end is named by the side of the plan it faces (left, right, top or bottom), and the findings are also in {{ui:Problems}}.

**Try it.** On a level 3 m high, draw two walls at least 100 mm thick with 6 m between their faces, 2.5 m high, so that their tops meet the underside of a 500 mm deep beam whose top is at the level above. Draw a concrete beam across them that reaches 100 mm onto one wall and 40 mm onto the other. One end is listed: it sits 40 mm and needs 75 mm, because 6 m divided by 180 is less than the least figure. Lengthen that end to 80 mm and the finding goes.

**Your own figures.** Open {{ui:Limits you can type over}} and type them under {{ui:Beam bearing}}. Unlike the other limits they are kept **in the model file**, so they travel with the project and each change is one step you can undo. A length can be 10 to 1,000 mm and the span divisor 50 to 500. Empty a box, or click {{ui:Use the starting figures}}, to go back. Clear {{ui:Check beam bearing}} to turn the group off.

**What is not checked:** bearing stress, pads, the support itself, slabs and planks, beam-and-block floors, openings in the supporting wall, and beams of an opened model that were not drawn with the Beam tool. A beam cut back at a column face (see [Beams](topic:beams#beams-at-columns)) has no seat there and is listed: the connection carries it. {{ui:Cut beams back at columns}} is on in a new building, so expect this for beams that run into the side of a column. Shaped, slanted and attached wall tops are not followed.

## Against the drawing

In the lab build (0.16). The group {{ui:Against the drawing}} compares the walls and columns of a level with the drawing kept under its plan (see [Walls from a traced drawing](topic:walls-from-a-drawing)), and lists those that sit off it, with the distance each is off. A drawing is a reference, not a rule, so every finding is {{ui:Look at}}.

**Try it.** Drop a DWG or DXF plan on a level, make the walls from it and open this tab: nothing is listed, and the line under the group says how many walls and columns were looked at. Move one wall 80 mm sideways: one finding says it is 80 mm off the drawing and toward which side of the plan. {{ui:Show}} selects the wall and zooms to it, and the finding is in {{ui:Problems}} too.

**When a wall passes.** At least 80 % of its length must lie on straight drawn lines that run the same way (within 1 degree), either with its center line or with one of its two faces, within 10 mm. Pieces of line in a row add up, so door gaps in the drawing do not matter much. Half a wall thickness at each end is not measured, because there a joined wall runs to the center of the wall it meets. Otherwise the finding is one of these:

- **off the drawing**: moved by the distance given, the wall would lie on the drawing. A wall between two drawn faces is measured back to the middle between them.
- **no line of the drawing runs along more than** a share of it: only part of the wall is on a line.
- **no line of the drawing near this wall**: nothing runs the same way within 600 mm.

**When a column passes.** Its middle is within 10 mm of the middle of a small closed shape of the drawing (up to 2 m each way), a circle center, a block insertion point or a point. Farther off, the distance to the nearest of these is given; with none within 600 mm it says there is no mark near the column.

**Which drawings count.** Every drawing under the plan of the same level, taken together, where it is now: move, turn or scale the drawing and the walls are compared with its new place. A drawing you hid (with Hide, the model tree, or the view's annotation settings) does not count, the same as it is not drawn or snapped to. A level with no drawing shown is skipped, and the group says how many were.

**Your own figures.** Open {{ui:Limits you can type over}} and type the {{ui:Tolerance}} (1 to 500 mm), the {{ui:Share of the wall on a line (%)}} (30 to 100) and the {{ui:Search distance}} (50 to 5,000 mm) under {{ui:Against the drawing}}. Like the beam bearing figures they are kept **in the model file** and each change is one step you can undo. Empty a box, or click {{ui:Use the starting figures}}, to go back.

**What is not checked:** curved walls (the group says how many were left out), layers (every line of the drawing counts, so a dimension line or furniture can look like a wall line), lines of the drawing that have no wall, and doors and windows. A wall moved by just half its thickness, or by its whole thickness, can put a face or its center line on a drawn line again and is then not listed.

## A kind of building the building rules do not cover

Some buildings, such as a concrete shell dome from the Dome generator, are of a kind that ordinary prescriptive building codes do not cover. When an add-on says a building in your model is of such a kind, a group called {{ui:Building rules for this kind of building}} compares it with the places you picked under {{ui:Settings}} > {{ui:Global}} > {{ui:Building regulations}} (the Building regulations add-on must be on).

- If none of the packs you ticked says it covers that kind, there is one finding per building, for example "Dome A, a concrete shell dome, is not covered by the building rules listed for Italy, TX, US". It says you will likely need a structural design and review by a licensed engineer you hire, and to ask the building department what it needs. {{ui:Show}} selects the building.
- If no place is picked, or the add-on is off, the finding is softer: it says no place is picked, and its {{ui:Pick a place}} button opens the setting.
- A pack can list the kinds it does cover (a `covers` list in the pack, such as `concrete-shell-dome`). When a ticked pack lists the kind, the finding goes away.
- A cost range for the engineer's review is shown only when a pack carries one with the page it was read from and the day it was read. Today no pack has one, so none is shown, and we do not estimate one.

This is a pointer, not a ruling: your local building department decides what it needs. The same finding is listed in {{ui:Problems}} under Design checks.

## Living: is the furnished home comfortable?

The group {{ui:Living}} reads the furniture you placed and the rooms the walls make, and asks five things. Every figure is **a comfort figure of ours, typed over by you**. None of it is a check against any regulation.

- **Kitchen triangle.** Needs a sink, a hob and a fridge in the room. The legs are straight lines between the middles of the **fronts** of the three pieces, and the sum of the legs. A finding is raised for a leg shorter than 1,200 mm or longer than 2,700 mm, for a sum over 6,600 mm, and when another piece taller than 600 mm stands across a leg (Show selects it). With several of a kind, the nearest three are used, and the finding says so. If a room is a kitchen by name, or has one of the three, and one is missing, you get a {{ui:Look at}} line that names what is missing.
- **Turning space.** The largest circle that fits in the room, clear of furniture and of the swing of the doors. It is looked for in rooms whose name says kitchen, bathroom, toilet or entrance, and found to 2 mm. The circle wanted is 1,500 mm to start. Show draws the circle found on the plan.
- **Walking width.** The widest way from each door to the front of each piece that has a role (and to a wardrobe), and from door to door. The width is found on a grid of 10 mm in a bedroom and up to about 25 mm in a large hall, so it is good to one cell. The way wanted is 900 mm to start. Show marks the narrowest place on the plan.
- **Beds, bathrooms and toilets for the number of people.** Type the number in {{ui:People living here}}. A single bed counts as one place and a bed 1,400 mm wide or more as two. A bathroom is a room with a bath or a shower in it. At 4 people or more to one bathroom, or to one toilet, a finding is raised (the figures can be changed). With 0 people nothing is counted. A home with no furniture says so in one line.

**How a piece is recognized.** First by your mark ({{ui:Mark selected piece as}}), then by its family (sink, bed, toilet, bath, shower, basin), then by a whole word in its name, in English: sink, hob, cooktop, hotplate, stove, cooker, fridge, refrigerator, freezer, bed, bunk, toilet, wc, bath, bathtub, tub, shower, basin, washbasin, lavatory. There are no hob or fridge families, so a cabinet is a hob or a fridge by its name or by your mark.

**Mark as.** Select one or more pieces in the model, then choose Sink, Hob, Fridge or Bed in {{ui:Mark selected piece as}}. {{ui:None (not this)}} says a piece is not any of them, and {{ui:Clear the mark}} lets the name decide again. Marks are kept in this browser, with the limits.

Click {{ui:Show}} on a finding to select its pieces and draw what was measured on the plan (the triangle, the circle or the narrow place); the drawing is not part of the model and goes when the finding goes. The findings are also in {{ui:Problems}}.

**Not built or not tried:** a fix made by itself; reach and counter heights; several homes in one building told apart; rooms joined over a stair; very large models; furniture from another program that has no family of ours (it is found only if it is in the furniture category).

## Fixtures against a table

Type or paste your own table of the plumbing fixtures you want into the box under {{ui:Fixtures against a table}} and click {{ui:Compare}}. One line each, with commas, semicolons or tabs (so two or three columns of a spreadsheet can be pasted); a heading line is allowed:

```
kind, level, wanted
toilet, Level 1, 2
basin, All, 3
drinking fountain, Level 2, 1
```

The kinds are toilet, basin, shower, bath, sink, urinal and drinking fountain. The level is the level's name, or **All** to count the whole building. **Every number is yours: BimCraft has no code table of fixtures, and this is not a code check.**

For each line the result shows what is wanted, what is found and the difference. A line that is short is also a finding; {{ui:Show}} opens that level's plan and selects the fixtures of that kind there. Fixtures no line counts are listed as **not in the table**. A line that cannot be read is named and left out of the comparison. The table is kept in the model and is one step you can undo.

A fixture is recognized like the other pieces: by your mark, then its family (toilet, basin, shower, bath, sink), then a whole word of its name in English (for urinal and drinking fountain also those words), and for a sanitary terminal from another program by its type. A word counts wherever it stands, so a toilet roll holder reads as a toilet: mark it **None (not this)**.

## Door clearance

This group looks at every door and everything that might stand in its way: pipe and duct runs, pieces of equipment, family elements that are not furniture, and columns.

- **The swing** is the area the plan symbol of a hinged door sweeps, on the side the door opens to, outside the wall. Something in it is a finding to **act on**: the door cannot open its full way. A pipe inside the wall's own thickness is not in the swing.
- **The landing** is a clear space as wide as the door and {{ui:Clear landing in front of a door}} deep (900 mm to start), from the face of the wall on each side of the door. Something on a landing, outside the swing, is a finding to **look at**. Type 0 to switch the landing part off; the swing is still checked.
- **How far it reaches in** is the smaller side of the overlap of the thing and the area, in plan. A touch of less than 10 mm is not a finding. Each door and thing give one finding; the swing wins over the landing.
- **Height:** a thing counts only when it is not wholly above the head of the door and not wholly under the floor. A pipe routed over the door passes; the finding goes when you raise it and check again.
- **Sliding, pocket, barn and garage doors** have no swing, so only the landing counts, on both sides. So does a door whose swing side is not known (a door of another program's file, or in a curved wall): each landing is then at least as deep as the door is wide.
- **Show** selects the door and the thing and tints the area on the plan.
- **Furniture** is left to the Fit check: a chair in a door's swing is listed there, not here.
- **The figure is ours.** The landing depth is a starting figure, not from a standard; type your own.

**Linked models:** a door in a linked model is read too, and a finding on it names the linked model. With the link unloaded its findings are not listed.

## Parts that come out of the building

In the lab build (0.16). The group {{ui:Outside the shell}} reports what comes out of the building where it should not. It is not an overlap check: a beam running into a wall is for the [Clash check](topic:clash-check).

**What is checked.** Beams and members (also those another program wrote), ceilings, floors, and the joists of a framed floor, reported against their floor.

**Past the walls.** Each level's outline is the outer face of its outside walls. A part that reaches more than the tolerance past it is listed:

| Finding | When |
| --- | --- |
| sticks out past the outside walls ({{ui:Act on}}) | Part of it is inside and part is beyond. |
| is outside the building ({{ui:Look at}}) | All of it is beyond. It may be meant: a porch, for one. |

The figures are how far it reaches and the length outside (beams and members) or the area outside (ceilings and floors). A floor counts as inside when it is inside the walls of its own level or of the level below.

**Through the roof.** The top of each part is compared with the outer surface of the roof over it, at its ends and every 500 mm. More than the tolerance above it is listed with the height. Where no roof covers a point, nothing is said about that point.

**Tolerance.** 20 mm, a starting figure of ours. Type your own under {{ui:Limits you can type over}}, {{ui:Outside the shell: tolerance}}. Designer is responsible for confirming values.

**What is left alone.** The roof itself and its overhang, with its rafters and purlins past the walls; window canopies; floors with the use {{ui:Balcony}} or {{ui:Canopy}} (chosen with the Floor tool or in {{ui:Properties}}); parts marked {{ui:Meant to stick out}}; and beams and members whose name or type holds balcony, canopy, overhang, cantilever or eave (these English words only).

**A courtyard** closed by walls counts as outside when its space is named courtyard, patio, terrace, light well or the like.

**A level with no closed outline** of outside walls gets one line that says it was not checked, when it has walls, beams, members or ceilings.

**The buttons.** {{ui:Show}} selects the part and zooms to it. {{ui:Meant to stick out}} marks it: it is not listed again, the mark is saved in the IFC file, one undo step takes it back, and the box {{ui:Meant to stick out}} in the part's {{ui:Properties}} sets or clears it. {{ui:Save as BCF}} writes one issue per finding, with its elements and a view of them, to send to someone else. The same button is on the other groups of this tab whose findings name elements. The findings are also in the Problems flag.

## Ceiling air terminals

For a suspended ceiling with a [panel grid](topic:floors-and-roofs), this group looks at the air terminals in it: diffusers, round diffusers, grilles, filter grilles, air valves, and air terminals from another program's file. Each belongs to the ceiling on its level that is over its middle. [Fill a room](topic:mep-equipment) puts items in the middles of the same panels that are checked here.

- **Across a grid line** (to act on): it does not sit inside one panel. The figure is how far it reaches over the line. A reach no more than {{ui:Reach over a ceiling grid line or edge that still counts as a touch}} (5 mm to start) is not a finding.
- **Past the edge** (to act on): part of it is outside the ceiling or over an opening in it.
- **In a cut panel** (to look at): the panel under it is cut by the ceiling's edge or an opening.
- **Two or more in one panel** (to look at): one finding names them all.
- **Height** (to look at): it is more than {{ui:Terminal off the ceiling height allowed (0 = off)}} (25 mm to start) above or below the ceiling's underside. Type 0 to switch this off.

{{ui:Show}} selects the terminal and draws it on the plan in red, with its panel dashed. The ceiling plan shows the grid itself. The line under the group's title counts the terminals and ceilings looked at, and the terminals with no ceiling over them; a second line counts those under a ceiling with no grid, and another the sloped or shaped ceilings that are left out.

To accept a finding with a reason, open {{ui:Problems}}, find it under {{ui:Design checks}} and choose {{ui:Accept}}; it stays accepted when the checks run again.

Both figures are ours, not from a standard; type your own under {{ui:Limits you can type over}}. **Not looked at:** lights, sprinklers and other ceiling items, sidewall registers and wall caps, sloped ceilings, ceilings with no grid (including stretch ceilings), terminals in linked models, and the width of the grid's framing.

## A room smaller than the area you type

A room closed by walls whose area is under {{ui:Smallest room to live in}} gets a **look** finding in the group {{ui:Rooms}}, such as "Bedroom 2 is smaller than 6.5 m²", with the room's area. Click it to select the room and its walls. The figure starts at 6.5 m² (or the same area in ft² when the model is in feet and inches); it is a starting figure of ours, not from a standard, and the finding says whether it rests on ours or on yours.

- Type a figure over it to change it: a bigger one finds more rooms, 5 clears the finding for a 5.2 m² room. Type **0** to switch the finding off. A figure outside 0 to 100 m² is refused with the range shown.
- The figure is kept in this browser with the other limits. Rooms smaller than {{ui:Smallest space counted as a room}} are not rooms here and get no finding.
- A room named like a bath, WC, toilet, closet, wardrobe, store, storage, pantry, hall, corridor, landing, utility, laundry, garage or plant (also the Spanish and French words for them) is left out at any size. The name is read as you typed it. A room with no name is checked.
- When an assistant plans a batch of changes, the card of planned changes counts this finding with the others under Design checks, as one it would add or clear.

## The limits are starting figures

Every limit is a starting figure of ours, **not from a standard**. Type your own over it in the units you work in; leave a box empty to go back to the starting figure. They are kept in this browser (the [Beam bearing](topic:design-checks#beam-bearing) and [Against the drawing](topic:design-checks#against-the-drawing) figures are kept in the model). This is not a code check, a structural check or an approval. With a building regulations add-on on, its results are in {{ui:Problems}}, and a stair figure it already reports is not listed again here.

## What it does not see

Each group has a {{ui:What this does not see}} line. Read it. In short:

- Only walls, doors and windows drawn with BimCraft's own tools are judged for doors, windows and rooms. A door from another program still counts as a way into a room.
- Headroom is measured only to flat floors and ceilings. Beams overhead, ducts, roofs, other stairs and sloped surfaces overhead are not seen.
- Only the edges of floors you drew are looked at. The edges of room floors, stairwells and other holes, roofs and the ground outside are not. A raised floor with nothing drawn beside it is measured to its own level.
- A wall with a shaped, slanted or attached top is not judged for the height over its openings.
- Ceiling air terminals checks only air terminals, against flat ceilings with a panel grid.
- Door clearance sees the swing as drawn in the plan symbol, in plan only: the leaf in 3D, door hardware, trim and the insulation of a duct beyond what is typed are not seen, and a door in a curved wall has no swing read (both landings are used instead).

"Nothing listed" means none of these checks found anything. It does not mean the design is complete or safe.

## What a finding rests on

Under each finding a small grey line says what it rests on, so you know how much weight to give it and where to look it up:

- **Our starting figure, not from a standard**: the limit is one BimCraft starts with. It is not a code. Type your own limit over it and the line says **your figure**.
- **Method**: the finding comes from a named method, for example the geometry of the model as drawn, or the Dome generator's own shell checks.
- **A clause of a document**: an add-on that knows a document names it and the clause. Only the name is given, never the text of the standard.
- **Basis not given**: the add-on that made the finding did not say. Treat it as a pointer, and ask the add-on's author.

The same line is at the end of the entry in the Problems list.

## Next

- [Stairs and railings](topic:stairs-and-railings)
- [Check for clashes](topic:clash-check)
- [Check a model for common problems](topic:model-checks)

The space in front of and above an electrical panel is checked with the electrical circuits, not here: see [Space around a panel](topic:electrical-plan#space-around-a-panel).

The audit's **Likely mistakes** rule set lists the Outside the shell findings too, with solid masses and parts of an unlikely size: see [Audit the model](topic:audit-the-model).
