---
title: Design checks: does the design work to live in and to build
summary: Rooms with no door, doors and windows with no room left on their wall, stairs and ramps against your own figures, and floor edges with no guard, in their own tab beside Properties.
section: tasks
order: 31
keywords: design checks, design review, room with no door, headroom, stair width, riser, tread, ramp slope, guard, railing, half wall, sunk floor, raised floor, buildability, livability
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

Add-ons can add their own findings under their own heading. The Dome generator lists its dome findings there.

## A kind of building the building rules do not cover

Some buildings, such as a concrete shell dome from the Dome generator, are of a kind that ordinary prescriptive building codes do not cover. When an add-on says a building in your model is of such a kind, a group called {{ui:Building rules for this kind of building}} compares it with the places you picked under {{ui:Settings}} > {{ui:Global}} > {{ui:Building regulations}} (the Building regulations add-on must be on).

- If none of the packs you ticked says it covers that kind, there is one finding per building, for example "Dome A, a concrete shell dome, is not covered by the building rules listed for Italy, TX, US". It says you will likely need a structural design and review by a licensed engineer you hire, and to ask the building department what it needs. {{ui:Show}} selects the building.
- If no place is picked, or the add-on is off, the finding is softer: it says no place is picked, and its {{ui:Pick a place}} button opens the setting.
- A pack can list the kinds it does cover (a `covers` list in the pack, such as `concrete-shell-dome`). When a ticked pack lists the kind, the finding goes away.
- A cost range for the engineer's review is shown only when a pack carries one with the page it was read from and the day it was read. Today no pack has one, so none is shown, and we do not estimate one.

This is a pointer, not a ruling: your local building department decides what it needs. The same finding is listed in {{ui:Problems}} under Design checks.

## The limits are starting figures

Every limit is a starting figure of ours, **not from a standard**. Type your own over it in the units you work in; leave a box empty to go back to the starting figure. They are kept in this browser. This is not a code check, a structural check or an approval. With a building regulations add-on on, its results are in {{ui:Problems}}, and a stair figure it already reports is not listed again here.

## What it does not see

Each group has a {{ui:What this does not see}} line. Read it. In short:

- Only walls, doors and windows drawn with BimCraft's own tools are judged for doors, windows and rooms. A door from another program still counts as a way into a room.
- Headroom is measured only to flat floors and ceilings. Beams, ducts, roofs, other stairs and sloped surfaces overhead are not seen.
- Only the edges of floors you drew are looked at. The edges of room floors, stairwells and other holes, roofs and the ground outside are not. A raised floor with nothing drawn beside it is measured to its own level.
- A wall with a shaped, slanted or attached top is not judged for the height over its openings.

"Nothing listed" means none of these checks found anything. It does not mean the design is complete or safe.

## Next

- [Stairs and railings](topic:stairs-and-railings)
- [Check for clashes](topic:clash-check)
- [Check a model for common problems](topic:model-checks)
