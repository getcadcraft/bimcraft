---
title: Design checks: does the design work to live in and to build
summary: Rooms with no door, doors and windows with no room left on their wall, stairs and ramps against your own figures, floor edges with no guard and where the ground meets each outside wall, in their own tab beside Properties.
section: tasks
order: 31
keywords: design checks, design review, room with no door, headroom, stair width, riser, tread, ramp slope, ground, grade, buried wall, hanging wall, ground slopes to the wall, profile, CSV, guard, railing, half wall, sunk floor, raised floor, buildability, livability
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
- **Rooms**: a space closed by walls with no door, full-height gap, room separator, stair or ramp leading into it. A space smaller than your smallest room is not counted.
- **Stairs and ramps**: width, riser, tread and slope against your figures, and the clear height over every step and along every ramp, measured to the floors and ceilings above. A stairwell or other opening in a floor counts as open.
- **Raised and sunk floor edges**: an edge of a floor you drew where the drop is more than your figure, with no wall, half wall or guard railing of your guard height, and no stair or ramp arriving there. A handrail is not a guard.
- **Ground along outside walls**: where the site's finished ground meets each outside wall. See the next heading.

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

## The limits are starting figures

Every limit is a starting figure of ours, **not from a standard**. Type your own over it in the units you work in; leave a box empty to go back to the starting figure. They are kept in this browser. This is not a code check, a structural check or an approval. With a building regulations add-on on, its results are in {{ui:Problems}}, and a stair figure it already reports is not listed again here.

## What it does not see

Each group has a {{ui:What this does not see}} line. Read it. In short:

- Only walls, doors and windows drawn with BimCraft's own tools are judged for doors, windows and rooms. A door from another program still counts as a way into a room.
- Headroom is measured only to flat floors and ceilings. Beams, ducts, roofs, other stairs and sloped surfaces overhead are not seen.
- Only the edges of floors you drew are looked at. The edges of room floors, stairwells and other holes, roofs and the ground outside are not. A raised floor with nothing drawn beside it is measured to its own level.
- A wall with a shaped, slanted or attached top is not judged for the height over its openings.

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
