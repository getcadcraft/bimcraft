---
title: Dome generator: bars and the spraying sequence
summary: Lay out the reinforcing bars of a round, oval, long or joined dome, or a ring, as a schedule and as bar elements, and plan the foam passes and the concrete layers with the volume, weight and time of each.
section: tasks
order: 5
keywords: dome, bars, rebar, reinforcing, schedule, hoops, meridian, ring beam cage, ties, dowels, laps, spraying, shotcrete, foam, layers, passes, rate, csv
---

## What you'll do

Turn the bar count into a layout with a schedule, and turn the shell's thickness into the layers it is sprayed in.

## Steps

1. Under **Concrete shell**, type the **Bar size** and **Bar spacing, both ways**. That alone counts one mat.
2. Open **Bars and schedule** and type what you want laid out. Every box is optional and an empty box adds nothing: **Mats of bars** (one or two), **Up bars of an oval follow** (the lines of steepest ascent, or the vertical sections), **Stock bar length**, **Lap length (times the bar size, empty = no laps)**, **Ring beam bars (at least 4, empty = no cage)** with their size, **Tie size** and **Tie spacing**, **Dowel size**, **Dowel spacing** and the two dowel legs, and for bends and hooks the **Bend diameter** (times the bar size) and a hook type (none, 90, 135 or 180 degrees) for each kind of bar, with the **Hook extension**. A lap, bend or hook figure that a spec pack gives fills an empty box with its clause shown.
3. Read the schedule: marks, sizes, counts, lengths and weights, the totals, and the steel ratio at the crown and at the base against the one you asked for.
4. Press **Download bar schedule (CSV)**.
5. Tick **Draw the bars (as reinforcing bar elements)** to put each mark into the model as reinforcing bar elements when you place the dome.
6. Open **Spraying sequence**: the foam passes, the first concrete layer (it embeds the bars) and the layers after it, each with its volume, weight and the running total. Type a rate to see the time, and the hours to wait between layers of the same material. **Download spraying sequence (CSV)** saves it.

## What you should see

- Round bars as level curves, up bars thinned toward the crown, trim along the openings and each seam of joined domes, the stem wall bars, the ring beam cage and dowels (left out at doors; on a ring with an opening they run round the rounded ends too, along the footing), and the mats of a ring's flat end walls with trim bars round an opening in them. Laps lie side by side, so two bars run through each lap.
- Thicknesses marked as a starting figure are not from any standard: type your own.

## What is and is not covered

- Bars are drawn on every shape: a round dome, an oval, a long plan, joined domes (each dome stops a cover short of the seam) and a ring. The layers of the spraying sequence have exact areas for every shape except the ring, whose areas are approximate and say so. A ring has trim bars at its openings by the same rule as a round dome, on its outer face.
- No lap, length or spacing comes from a code. The boxes take your engineer's figure.
- Lengths are centre lines. With a bend diameter typed (or given by a spec pack) hooks and the bends of ties and dowels are added by the arc of their centre line; with it empty there are sharp corners and no hooks, and the page says so. On an oval the up bars follow the lines of steepest ascent of the mat, worked out step by step from the base to the crown, so they cross the round bars at a right angle; a fill bar starts part-way up wherever a gap between neighbours passes the spacing you typed (the page counts them and gives the largest and smallest gap). The choice **Up bars of an oval follow** keeps the old lines, the vertical sections through the axis, which cross the round bars up to about 30 degrees off a right angle on a 70 x 40 ft oval, and the page gives the angle. Two mats in a thin shell can overlap, and the page says so. Trim bars can sit where a mat bar also runs.
- A spacing below 75 mm (3 in) for the shell bars, the ties or the dowels is allowed, and warned about beside its box and in the Bars remarks: what you typed, the minimum, about how many bars it makes and about how long the layout takes on this dome. The 75 mm is our own starting figure, not from a standard: a practical limit for placing and spraying round bars.
- The bars are counted before they are laid out. Above 20,000 bars the page does not lay them out on every change: it shows the estimate (bars, pieces, and rough seconds from the last layout timed on your machine) and a button **Lay the bars out anyway**, which runs the layout once in the background (with a busy line and a **Cancel**); the result stands until you change a box. The count under Quantities and the steel ratios still show, counted, not laid out. Above 200,000 bars (a typing slip such as 2 mm) nothing is laid out and the page says why. These three numbers are ours, chosen for responsiveness, not from any standard.
- Past 40,000 pieces nothing is drawn (the schedule is still given).
- Bars are drawn in BimCraft (reinforcing bar elements). In ModelCraft and CadCraft's 3D tab the bars are left out when the dome is too big for one call, and the status line says so.

## Next

- [Shapes, plans and joined domes](topic:dome-shapes)
