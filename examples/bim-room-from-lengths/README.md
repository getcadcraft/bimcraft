# Room from typed lengths

app: bimcraft
version: 0.15
status: ready
license: Apache-2.0

## What it does

Starts a new building (the lengths to type are also listed in `recipe.md`), draws the four walls of a 5 m by 4 m room with the Wall tool by typing each length, and reads the room's area. BimCraft makes the room as soon as the walls close. No file is needed.

## Run it

1. Open BimCraft (in the browser at https://getcadcraft.com/use/bimcraft, or in CadCraft Studio). In the box that opens, click **New building**.
2. Set **Units** to Millimeters, then set **Wall type** to **Exterior 2×6** (choosing Millimeters changes it, so set it after Units), **Levels** to 2 and **Level height** to `3000 mm`, then click **Create**. The plan of Level 1 opens.
3. Click **Wall** on the Architecture ribbon. Click once on the plan to start, then move the pointer to the right of that point.
4. Type `5000` and press Enter. Then type `@0,4000` and press Enter, `@-5000,0` and Enter, and `@0,-4000` and Enter. The last wall ends on the first point and closes the room.
5. Press Esc twice to leave the Wall tool, then click **Zoom to Fit**.
6. Click **Settings** (the gear at the top right). Under **BimCraft** › **Walls**, set **Dimensions on the plan** to **On every wall** and click **Done**. By default the plan shows a wall's length only on the selected wall.

## What you should see

The four walls, each with its length on the plan (5000 and 4000, from the setting in step 6), and the room named Room 1 with its area in the middle of the plan: 18.38 m². The Design checks panel on the right reads the same room:

```
Rooms (1)
Area: 18,376,561 mm²
```

The walls are the default **Exterior 2×6** type, 184 mm (7 1/4 in) thick, drawn on their center lines, so the room measures between the inside faces: 4,816 mm by 3,816 mm, a little less than 5 m by 4 m (20 m²). The panel also notes that the room has no door yet, which is true: this example draws walls only.

![Room from typed lengths in BimCraft 0.15](screenshot.png)
