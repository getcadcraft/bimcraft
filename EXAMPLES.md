# BimCraft examples

Small things you can run in BimCraft in a minute, then read and change. Each one is a folder in [`examples/`](examples/) with the file to open or load, the steps, and what you should see when it works.

| [![Room from typed lengths, in BimCraft](examples/bim-room-from-lengths/screenshot.png)](examples/bim-room-from-lengths/) | [![Fit check on a furnished loft, in BimCraft](examples/bim-loft-fit-check/screenshot.png)](examples/bim-loft-fit-check/) | [![Clash check on a plant room, in BimCraft](examples/bim-plant-room-clash/screenshot.png)](examples/bim-plant-room-clash/) |
|---|---|---|
| **[Room from typed lengths](examples/bim-room-from-lengths/)** | **[Fit check on a furnished loft](examples/bim-loft-fit-check/)** | **[Clash check on a plant room](examples/bim-plant-room-clash/)** |

## Run one now

Nothing to install: BimCraft runs in the browser, and your files stay on your computer. This is **[Room from typed lengths](examples/bim-room-from-lengths/)**.

1. Open BimCraft (in the browser at https://getcadcraft.com/use/bimcraft, or in CadCraft Studio). In the box that opens, click **New building**.
2. Set **Units** to Millimeters, then set **Wall type** to **Exterior 2×6** (choosing Millimeters changes it, so set it after Units), **Levels** to 2 and **Level height** to `3000 mm`, then click **Create**. The plan of Level 1 opens.
3. Click **Wall** on the Architecture ribbon. Click once on the plan to start, then move the pointer to the right of that point.
4. Type `5000` and press Enter. Then type `@0,4000` and press Enter, `@-5000,0` and Enter, and `@0,-4000` and Enter. The last wall ends on the first point and closes the room.
5. Press Esc twice to leave the Wall tool, then click **Zoom to Fit**.
6. Click **Settings** (the gear at the top right). Under **BimCraft** › **Walls**, set **Dimensions on the plan** to **On every wall** and click **Done**. By default the plan shows a wall's length only on the selected wall.

The four walls, each with its length on the plan (5000 and 4000, from the setting in step 6), and the room named Room 1 with its area in the middle of the plan: 18.38 m². The Design checks panel on the right reads the same room:

```
Rooms (1)
Area: 18,376,561 mm²
```

The walls are the default **Exterior 2×6** type, 184 mm (7 1/4 in) thick, drawn on their center lines, so the room measures between the inside faces: 4,816 mm by 3,816 mm, a little less than 5 m by 4 m (20 m²). The panel also notes that the room has no door yet, which is true: this example draws walls only.

## The examples

| Example | What it shows |
|---|---|
| [Room from typed lengths](examples/bim-room-from-lengths/) | Starts a new building (the lengths to type are also listed in `recipe.md`), draws the four walls of a 5 m by 4 m room with the Wall tool by typing each length, and reads the room's area. |
| [Fit check on a furnished loft](examples/bim-loft-fit-check/) | Opens a furnished loft apartment, runs the Fit check (new in 0.13) on its first room, and reads the numbers: every clearance measured around each piece of furniture, one check that fails, and the answer to Will it fit? for a wardrobe you type in. |
| [Clash check on a plant room](examples/bim-plant-room-clash/) | Opens a small plant room model with its pipes and ducts and checks them against the structure with the Clash check. |

Every example was run on BimCraft 0.13 in the browser, and its page quotes what the app showed.

## More, outside this repository

The [examples repository](https://github.com/getcadcraft/examples) holds the examples of all eight apps, with recipes for the command line and for your own AI assistant.

## Add your own

An example is a folder with a `README.md` (what it does, how to run it, what you should see), the file to open or load and a `screenshot.png`. Open a pull request, or send it to us at [getcadcraft.com/suggest](https://getcadcraft.com/suggest). Examples here are Apache-2.0, like the rest of the repository.
