---
title: Systems browser
summary: List every pipe, duct and electrical system of the building as a tree with its source, runs and what it serves, then select, zoom to, isolate, rename or recolor it, and save the tree as CSV.
section: tasks
order: 39
keywords: systems, system browser, systems browser, distribution system, pipe system, duct system, electrical panel, circuits, isolate, show all, rename system, system color, source, serves, open end, not in a system, csv
---

## What you'll do

Open **Tools › Systems** to see the building's distribution systems in one tree. The tree follows the model: draw or change a run and its row updates without reopening the panel.

## What the tree shows

- **Pipe systems** and **Duct systems**: each system, with its source equipment, its runs grouped by size with a total length, fittings and valves counted by kind, and what it serves (fixtures, terminals, equipment).
- **Electrical panels**: each panel the circuits name, with its board as the source, each circuit as a line with its cable length, and the devices on it under Serves. Only circuits BimCraft made are read.
- **Not in a system**: parts that no system holds, and run ends joined to nothing, each named.
- Marks in orange: a system with no source equipment, and a run end connected to nothing.

Lengths are the same numbers as the Pipes and Ducts schedules, in your display unit. A file another program made keeps its own groups: each shows as the file says, none are merged, and groups that do not carry BimCraft's system record are not read.

## Use it

1. **Click** a row to select its parts in the plan and the 3D view. **Double-click** (or press **Z**) to zoom to them.
2. **Isolate** on a system row shows only that system in the 3D view and draws only its runs on the plan (walls stay on the plan). **Show all** brings everything back.
3. **Rename** and the **color** box on a system row change the system's own record. Each is one undo step. The plan's run labels, run colors and the schedules use the new name and color. Renaming changes what the file holds, so other programs see the new name too.
4. The **filter** box keeps the systems whose name, size, fitting, source or served item matches.
5. **Save as CSV** writes the tree shown: one line per system, source, run size, fitting, served item and mark.

Keys: arrows move, Right and Left open and close, **Enter** selects, **Z** zooms, **F2** renames.

See [Pipes and ducts](topic:pipes-and-ducts) and [Electrical circuits](topic:electrical-circuits).

:::note
Studio windows are checked after the release build; the Systems browser has been checked in the lab page only. Cable trays and conduits are not in the tree.
:::
