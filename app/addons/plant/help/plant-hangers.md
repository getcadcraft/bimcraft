---
title: Plant: duct supports and shared hangers
summary: Hang ducts and pipes on rods, shared trapezes, wall brackets or floor frames, see what each one carries, check channel, rods and anchors with your own values, and make drawings and a parts list.
section: tasks
order: 67
keywords: duct support, trapeze, hanger, threaded rod, channel, strut, pipe clamp, anchor, wall bracket, floor frame, load sharing, deflection, parts list, bill of materials, shared support
---

A drafting and study aid, not an engineering approval. Everything here is to be checked by an engineer.

Switch Plant on, draw pipe and duct runs, then open the **Plant** tab and the section **Hangers and duct supports**. For shoes, guides and anchors on one pipe, see **Pipe supports** above it.

## Place hangers

Each run is listed with its weight per meter. Tick the runs, then:

- **Place along the ticked runs**: runs that lie side by side share hangers. There is one near each end and enough between that no gap is over the spacing. For a shared stretch the closest spacing governs.
- **Add a hanger there**: one hanger at the distance you type along the first ticked run, carrying every ticked run that passes that point.

The **Arrangement** is one rod (one pipe or round duct), a trapeze on two rods, a wall bracket, or a floor frame on two posts. Under **Where it is fixed** type the height of the structure above (the level's height when empty), the floor level for posts, and for a wall bracket the distance from the services to the wall face and its side. No wall or slab is found for you: the heights and distances are as you type them.

**Spacing.** For steel, copper and plastic pipe (PVC and PEX) it comes from the pipe as a beam, with the settings and the material values under Pipe supports (see [pipe supports](topic:plant-supports) for where each material's values come from), and never more than your largest pipe spacing. For ducts, and for a pipe of any other material, type the spacing under **Spacing, limits and resistances**: no code table is built in. A run with no spacing is left out and named.

All hangers of one level only. A run that changes level or direction gets hangers leg by leg. Services at different heights share a channel under the lowest one; the others stand on spacers.

A shared hanger also counts as a support under **Pipe supports** (its span check and automatic placement) and in the pipe stress check, where a run held only by hangers keeps an anchor at each end.

## What each hanger carries

The weight of a run is its wall, its contents and its insulation (the insulation thickness comes from the run). Steel (7850 kg/m3), copper (8940 kg/m3) and water (1000 kg/m3) are built in. Wet and drainage systems are taken full; gas, vent and refrigerant lines start empty; typed contents replace both. **You type** the density of PVC, PEX and insulation, the duct sheet thickness (with a percentage for joints and stiffeners) and the weight of each valve or damper. A cable tray, conduit or flexible duct needs its own kg/m, typed beside the run, which also replaces the figure of any other run. A run whose weight is not known is said to be so; it is never guessed.

Along each run the weight is shared between all that holds it: its hangers and its pipe supports. Pipes are taken as a continuous beam (two equal spans give 3/8, 10/8 and 3/8 of a span's weight), ducts half a span to each side; you can choose one rule for both. The end length of a run goes to the end hanger unless you say that the ends are carried by what they connect to. Risers count as part of the run's length.

## The checks

Press a hanger's mark to see them. Loads are vertical only, multiplied by the load factor 1.35 (EN 1990) for strength and by 1.0 for deflection.

- **Channel**: bending stress from your fy with factor 1.00, mean shear in the webs, and deflection against the span divided by your number. A trapeze or frame is a beam on its two rods or posts; a wall bracket is a cantilever. The section is worked out from the dimensions you type (gross: no slots, corner radii or local buckling) unless you type the maker's I and W.
- **Rod**: tension against 0.9 × fub × As / 1.25 (EN 1993-1-8, table 3.4), with 0.85 for cut threads not made to EN 1090. As comes from the thread (ISO 898-1), fub from the property class.
- **Anchors**: tension and shear on the most loaded one against **your** design resistances, with (N/NRd)^1.5 + (V/VRd)^1.5 up to 1 when both act. At a wall bracket the top row takes the moment divided by the distance between the bolt rows. The resistance you type must already allow for the concrete, the edge distances and the spacing.
- **Posts**: compression with buckling (EN 1993-1-1, 6.3.1), your buckling curve and length factor.
- **Channel to rod** (trapezes) and the **clamp** of a one-rod hanger: against the resistances you type from the maker. On a channel the services rest on the steel, so their clamps carry no weight.

A check with no value from you is shown as **not checked**, and the hanger is not reported as passing. Anything over its limit also appears in **Problems**.

Not checked: thermal, friction, anchor and seismic forces along or across the run, channel torsion and local buckling, welds, base plates, and the structure the anchors go into.

## Changes, drawings and parts

A hanger is an assembly in the model with its channel, rods, nuts, posts, plates, anchors and clamps as parts, so it goes out in the IFC file. When a run moves the hangers are rebuilt on it; one that no longer has its run is flagged. **Use these parts on every hanger** puts a new channel, rod or anchor count on all of them. Hangers made alike share a mark (H1, H2 and so on).

**Drawings (SVG)** and **Drawings (DXF)** give one sheet per mark: the view across the services with dimensions, the parts and the checks. **Parts list (CSV)** adds up everything to order; **Schedule and checks (CSV)** lists every hanger with its figures. **Drawings (DWG)** writes the same sheets as DWG files, and **Parts and schedule (Excel)** saves the parts list and the schedule as two sheets of one workbook.

**Out of date.** After the hanger drawings, the parts list or the schedule are made, each shows a notice, with a button that makes it again, as soon as the runs, the hangers or their limits change.

Your values (strengths, resistances, densities, spacing) and the channel, rod and anchor choices are kept in the model file, in one property set on the project, so they go with the file to another computer. A file made before this opens as it did, using the values this browser still holds until you change one. Each change you make to a value is one undo step. Without an open model they stay in the browser.
