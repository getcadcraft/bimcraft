---
title: Dome generator: design checks, services and the building record
summary: What the Design checks section looks at (openings in a curved shell, usable floor, where the foam is interrupted, pipes and ducts through the shell, places kept for later), what each button does, and how to save the Building record for whoever works on the home later.
section: tasks
order: 10
keywords: dome, design checks, pitfalls, arch, frame, opening, usable floor, furniture line, stem wall, thermal bridge, penetration, sleeve, vent, duct, conduit, chase, trench, kept for later, building record
---

## What it is for

A dome is easy to draw and harder to live in. The trouble is rarely the shell: it starts where the curve meets doors, windows, furniture, insulation, pipes and later changes. The **Design checks** section reads your design and tells you, with its own figures, where that is likely to happen. It is not a design and not an approval, and every limit it uses is a starting figure of ours, not from a standard. Type your own under **Services and places for later**.

**Where they are shown.** In BimCraft the findings are listed in the **Design checks** tab on the right, beside Properties, under **Dome generator**, each with its button and, once the dome is placed, **Show** to select its elements. The section in the dome panel is the count and **Open the Design checks tab**. In the other apps the findings are listed in the dome panel's own section. A button in the BimCraft tab changes the design in the Dome generator tab; place the dome again to change the model. Design checks are about whether the design works to live in and to build: they are not the Clash check (elements running into each other) and not Model checks (missing or wrong data).

The section header shows how many lines need a look. Lines that are fine are folded away under "Also listed".

## Openings (check 1)

- **New openings start arched and framed.** The switch "New openings: arched and framed" in the Openings section is on by default and remembers its setting. A new dome starts with an arched door; "Add an opening" adds an arched window and, when the frame figures are empty, switches the frame on at starting figures of ours (300 mm wide, 100 mm thicker). Turn the switch off for flat heads. Saved designs are never changed.
- **A flat head** is flagged with the force it interrupts. "Make it an arch" changes the head.
- **No frame** is flagged once for the dome. "Add a frame" sets the two frame boxes.
- **Too wide, too close.** An opening wider than a share of the circumference, or two openings with less wall between them than the least width, are flagged. The buttons narrow the opening or turn one of them round the dome.
- **A head high on the shell**, where the face leans in steeply, is flagged: water runs onto it like onto a skylight. "Add a hood" adds one.
- **An entry** (a short tunnel with a flat front wall) is the recommended way to get a flat, upright, easy-to-seal door plane. A door or window in an entry's flat wall, or in a partition inside the shell, needs no arch and is not flagged.
- Doors and windows you place with the host's own tools on the stem wall can be adopted as arched, framed openings.

## Usable space (check 2)

For the dome's own floor and for each floor above it: the area that keeps full standing height, the **furniture line** (where the shell is at the furniture height above the floor: 2,000 mm to start), the ring of floor between the edge and that line, its share of the floor, how far the wall leans in over that height, and the length of wall where a full-height cabinet can stand against the shell. On a dome with no stem wall that length is zero.

"Raise the stem wall to X" finds the stem height that keeps the share of floor you want. The furniture line is drawn dashed in the plan on its own layer. Round plans are exact; oval and long plans are measured at the two levels; joined domes and ring-shaped domes are not measured.

## Heat, air and moisture (check 3)

Only what the geometry can say: the foam is interrupted at the outline of every opening, at an entry's front wall when it has no foam, at the base where the foam meets the ring beam, and where a floor ties into the shell. Each is listed with its length. The insulated area is set against the whole outside, and the exterior coating's area is a quantity row that says it needs renewing from time to time. If you type the foam's thermal conductivity, the shell's U-value is worked from its thickness as layers in series. **Condensation is not calculated**: it depends on the climate and the mechanical design.

## Services and places for later (checks 4 and 6)

- **Penetrations.** List each vent, exhaust, duct, conduit or flue: its size, whether it goes through the shell, the stem wall or the floor, its direction round the dome and its height. Each is drawn as a sleeve, counted, and checked against openings (and their frames), floor edges and the other penetrations by a margin. Tick "Keep the crown whole" to flag any near the top. The shell's own concrete is not reduced by a sleeve. On an oval, long or joined plan the list is kept and counted but not placed.
- **Service zones.** A vertical chase on the inside face or a trench in the floor, drawn and counted as a marked volume, so runs can stay reachable.
- **Keep for later.** Tick it in an opening's More fold. The shell is left whole there, the frame concrete and the trim bars are built and counted now, and the place is drawn dashed in the plan. A new opening is not simply sawn into a finished shell; this gives it a place.

## The Building record

The button **Save the Building record** saves a Markdown page and the files that belong with it. It holds the shell's geometry and thicknesses, every opening (built and kept for later) with its frame, every penetration and zone with its position, the bar layout summary with where the bars stop and the trim bars lie, the ring beam and dowels, the spec lines in force, and a plain page "Before you cut or drill".

## What is not covered

No condensation or dew-point calculation, no cost (the section only says which choices are non-standard work, with no money), and no building-code check. A licensed engineer must design and check the structure.

## Sleeves and oval plans (DOME.35)

The concrete a sleeve takes out (its outer circle through the concrete's thickness there) is taken off the shell, stem or slab concrete in the quantities, as a "Concrete taken out by sleeves" line, and the report says so. The drawn shell is not cut. On an oval or long plan the position of a sleeve is worked out from the real plan outline (the sleeve is drawn level, though the face may lean); on a joined plan or a ring the list is kept and counted but not placed. The check limits include the steepest ramp and the most rise before a landing.
