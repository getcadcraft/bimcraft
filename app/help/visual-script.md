---
title: Build with a node graph (Visual script add-on)
summary: The Visual script add-on wires numbers, lists and points into nodes that draw. Every Draw tool is a node, and View, Sheet, Schedule and Export nodes take the graph on to drawings on sheets, a PDF and schedule files.
section: tasks
order: 180
keywords: visual script, node editor, node graph, nodes, wires, parametric, series, range, tool node, add tool, column grid, automate, make sheet, place view, plan view, title block, export pdf, schedule csv, workbook
---

## What you'll do

Draw with a graph of nodes instead of clicking each element: change a number, run again, and what the last run made is replaced.

The add-on is off until you turn it on. It opens as the **Script** tab on the right. It asks to draw, to make views and sheets, and to write files.

## Steps

1. Open or start an IFC model, then open the **Script** tab.
2. Choose {{ui:Add node}} › **Tool…**, type a few letters of what you want (for example `col`) and press Enter to add the first tool listed, or click another.
3. Fill in the node. A port marked with a red `*` is required. A port left empty is not sent to the tool, so the tool uses its own default. Hover or focus a port's name to read what it takes.
4. Wire the other ports: drag from an output dot to an input dot. Ports for points take wires only, for example from **Line** or **Point**. A **Series** wired into a Point makes a list of points.
5. Press {{ui:Run}}.

## From the model to drawings and files

The {{ui:Add node}} menu has four more groups. Their nodes do what the app's own Views, Sheets and Schedules do.

- **View**: **Make plan view** sets the scale a level's floor plan prints at and gives a `view` to wire on. The picture and render nodes are here too.
- **Sheet**: **Make sheet**, **Place view**, **Fill title block field**, **List your sheets** and **Delete sheet**. Only your own sheets are meant, not the ready-made drawing set.
- **Schedule**: **Export a schedule** writes one schedule as CSV, Excel or tab-separated text. Type the schedule in **Source** (for example `walls`, `doors` or `rooms`) and pick the **Format**.
- **Export**: **Export PDF** writes your sheets as one PDF. Leave **Sheets** empty for all of them, or wire in one `sheet`. **Export USD** and **Save the model** work as the app's own commands do.

A graph from numbers to a PDF: **Levels**, **Rectangle**, **Walls**, then **Make plan view** (wire `walls` into its **After** port), then **Make sheet**, then **Place view** (wire `sheet` and `view`), then **Export PDF** (wire `sheet` into **Sheets**).

- **After** only sets the order: the node runs once what is wired into it has run.
- The first {{ui:Run}} asks where to save each PDF or schedule, and later runs replace what is in that file. A browser without a save dialog downloads a new copy each time.
- A run started by {{ui:Auto}} never asks for a file. It updates a file you already chose; otherwise the export node says to press Run.
- With {{ui:Replace}} ticked, a run also takes away the sheets the last run made before making them again. After the page is reloaded, sheets from before are left alone.
- **Fill title block field** on a sheet with the plain strip gives that sheet the side title block, which is where those words are shown.

## The outputs of a tool node

- **made**: the GlobalIds the node created. Wire it into **List item** to take one, or into another tool that takes elements.
- **result**: the whole answer of the tool. Wire it into **Watch** to read it.

## Good to know

- A port that shows **JSON** takes lists and settings typed as JSON, for example `[0, 3000, 6000]` or `{"count": 3, "spacing": 6000}`.
- When the tool refuses, its node turns red and says why. Nodes that do not depend on it still run.
- With {{ui:Replace}} ticked, a run first takes away what the previous run made, then draws. The removal is one Undo step and each drawing tool adds one more.
- A graph that names a tool this BimCraft does not have still opens: that node says **unknown tool**, keeps its values and does not run.
- The graph is kept by the add-on, and {{ui:Export}} and {{ui:Import}} write and read it as a `.json` file.

## Related

- [Write an add-on for BimCraft](topic:addon-api)
