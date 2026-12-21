---
title: Fit check for furniture
summary: Measure the room around each piece of furniture you placed, and ask whether a piece you type in will fit.
section: tasks
order: 36
keywords: fit check, furniture, clearance, door swing, wardrobe, will it fit, free depth, way through, room, measured
---

## What you'll do

You have drawn a room and placed furniture in it. **Fit check** tells you, for each piece, whether there is enough room around it, with the numbers: "Free in front: needs 700 mm, measured 400 mm". It also answers **Will it fit?** for a piece you have not placed yet, such as a wardrobe you are about to buy.

Nothing in the model changes. The check only reads the room and the furniture.

## Check the room

1. Open the **Fit check** section in the left panel. Pick the level and the room.
2. Click {{ui:Check the room}}. The list shows one row for each check of each piece, with a tick or a cross.
3. The plan draws the zones that were checked: green where the check passes, red where it does not. The zones are only a drawing. They go away when you close the section, and they are never printed.
4. Click a row to zoom the plan to that piece and select it.
5. Click {{ui:Save list as CSV}} to keep the rows in a file.

The checks are:

- **Inside the room**: the piece's outline is inside the room. The number is how far it sticks out.
- **Overlap**: two pieces cross. The number is how deep, and the row names the other piece.
- **Free in front**: the free depth in front of the piece, measured to the nearest wall or piece, against the depth that kind of furniture needs.
- **Door swing**: nothing stands in the space a door swings through. The row names the door.
- **Window**: a tall piece does not stand in front of a window.
- **Way from the door**: a path as wide as **Width of the way** (800 mm to start with) goes from a door to the front of the piece. The measured number is the widest path that still gets through, to 10 mm.

Pieces that are placed in front of another, such as a desk's chair, count as part of it. Tables that stand free in the room are checked for the way through, not for a free front.

## What each kind needs in front

Under the room are the depths wanted in front of each kind of furniture in the room. The starting values are those of Furnish a room (a wardrobe 700 mm, a bed 600 mm). Change a number and the check runs again. The values are kept with the project's file name in this browser. Furniture that is not a starter piece uses 600 mm.

## Will it fit?

Type a width, a depth and a height in millimeters, pick the kind, and click {{ui:Will it fit?}}.

- **Yes**: the answer says which wall and how much free depth is left in front. A dashed outline on the plan shows the place.
- **No**: the answer gives the nearest miss, the check that fails by least, with its numbers. If no wall is long enough it says how long the longest wall is.
- **The door**: the answer also says whether the piece goes through the room's widest door, carried upright or on its side, or by how much it is too big.

It tries places against the walls, longest wall first, as Furnish a room does. It does not place the piece: the outline is not in the model.

While it works the button is dimmed so it cannot be pressed twice. If the room is large or full of furniture and the answer takes more than half a second, a small card says it is finding a place.

## Walking route

Under the results, {{ui:Walking route}} finds the shortest way on foot between two places in the room, round the furniture, and tells you how long it is and where it is narrowest.

1. {{ui:From}} and {{ui:To}} list the room's doors, the front of each piece, and {{ui:A point I click on the plan…}}; pick the last one and click the plan once to set that place.
2. {{ui:Width of the way (mm)}} starts as the width of way above; type the width of the person, the cart or the bed you want to carry past.
3. Press {{ui:Find route}}. A line is drawn on the plan from the first place to the second, with a diamond at the narrowest place and its width written beside it. The text gives the length and the narrowest place, for example "Narrowest: 0.86 m between Table and Wall".
4. If no way that wide exists, the text says so and the plan shows the widest way that does, with the pinch marked and the line dashed. {{ui:Clear}} takes the route off the plan.

How it is worked out: the walker is taken as a disc as wide as you typed. The disc's middle stays at least half that width from every wall and every outline of a piece, and the route is the string pulled tight round the corners that stick out. Round a corner the line follows an arc, so the clear width is never less than you asked. The lengths and widths are found from the outlines themselves, not from a grid, and are good to about a millimeter. The width needed is your own number; nothing here checks a code or a standard.

**Narrowest** is the clear gap at the tightest place along the route: the distance to the nearest edge plus the distance to the nearest edge of something else on the other side, so two pieces, or a piece and a wall. A start or end at a door or at the front of a piece is allowed to be close to that door or piece; the short step out of it is counted in the length but not in the narrowest place.

Not counted: door leaves swinging open, stairs, and anything that is not furniture. Pieces that touch each other or a wall count as one block, so a route never slips through a crack. The route is not saved and makes no undo step, and it is cleared when the room or a piece changes. The assistant can ask for the same route with its walking route tool, also between two rooms through a door; there the door's width counts as a narrow place.

## Problems

Every check that does not pass is listed in Problems as a note. A note never stops you saving.

For comfort rather than fit (a kitchen triangle, a turning circle for a wheelchair, the narrowest way, beds and bathrooms for the number of people), see [Living in Design checks](topic:design-checks).

:::note
Not covered: curved walls, the way into the building (stairs and corridors), and turning a long piece round a corner.
:::
