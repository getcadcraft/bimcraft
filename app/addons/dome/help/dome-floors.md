---
title: Dome generator: floors inside the dome
summary: Add upper floors as slabs that follow the inside of the shell, with their area, the area with headroom, the clear height, a stair hole and the load they put on the dome.
section: tasks
order: 4
keywords: dome, framed floor, joists, joist spacing, ceiling, top floor, open to the dome, attic, air handler, floor, floors, floors every, quick fill, storey height, level, storey, slab, stair hole, headroom, clear height, loft, mezzanine, ring load, own walls, shell
---

## What you'll do

Add a floor for each upper level and read how much of it you can use.

## Steps

1. Open **Floors inside** and press **Add a floor**. You can add up to six. For a stack of equal storeys use the quick fill instead: type a storey height in **Floors every** (in feet when Units is feet, inches and pounds) and press **Fill the floor list**. It makes a floor at every such height (the top of the first at one storey, the next at two, and so on) for as long as the room left above the top, up to the inside of the crown, is at least your **Headroom**, and for at most six. If the list already has floors a line in the panel asks whether to replace them (**Replace the list** or **Keep my floors**); there is no browser dialog. The floors it makes are ordinary rows with a starting slab thickness (not from any standard) and no load: change any of them. The line under the button says how many floors it made and why it stopped.
2. Type its **Top level**: the height of the top of the floor above the dome's floor. Type the **Slab** thickness and, if you want its weight to count, a **Load** on it.
3. For a stair, tick **stair hole** and type its **Hole width**, **Hole length**, **Hole angle** (where it stands round the dome) and **Hole from center**. Leave the boxes empty for no hole.
4. Choose what the floors stand on with **Floors stand on**: **Own walls or columns** (no load on the shell) or **The shell (ring load)** (each floor hangs on the shell as a ring load, and the forces include it).
5. Choose how each floor is built with **Built as**: **Framed: joists** (sheathing on joists; a new floor starts framed) or **Concrete slab**. A framed floor also has a **Joist spacing**; leave it empty for the starting figure (16 in, or 400 mm), which is ours, not from a standard. The joists are counted for the quantities (how many, and their total length), and the floor is timber, not concrete, in the quantities. The dome holds no self-weight for a framed floor, so type the whole floor's load in its **Load** box. Nothing here checks the joists' span or strength. In BimCraft the floor is a framed BimCraft floor: pick it and change its joist depth, spacing, direction and sheathing in **Properties**.
6. Under the floors choose what is **Over the top floor**: **Open to the dome** (the default: nothing is added) or **A ceiling**, at the **Ceiling height above that floor** (2400 mm to start; yours to change). The top floor is the highest one in the list, or the dome's own floor when there is none. The ceiling is cut to the inside of the shell at its height; if it would not fit under the crown, none is made and a problem says so. In BimCraft it is a BimCraft ceiling drawn by outline (an IfcCovering CEILING), which you can edit there; with a ring-shaped dome it stays the generator's own part.
7. Each floor is one row with its name at the top, the name BimCraft gives its level (**Dome floor 2**, **3** and so on by height; the dome's own floor is Dome floor 1), and its top. The cross at the right of that row removes that floor: its tooltip says which (for example **Remove Dome floor 2**). A floor's name follows its height, so if you type a lower top for Dome floor 3 the rows are renamed in place.

## What you should see

- A table of floors: **Floor area**, **With headroom**, **Clear height at the center** (to the floor above, or to the shell), the concrete, the weight and the load, and **Remarks**.
- The floor's edge follows the inside of the concrete at its level, so a higher floor is smaller. It works in a round dome, an oval, a long plan, joined domes and a ring.
- Framed floors add to the quantities: the timber, the joists and their total length. A ceiling adds its area.
- Remarks say when a floor is not inside the shell (left out), is under the headroom at the crown, overlaps another floor, cuts through an opening or when a stair hole does not fit.
- In BimCraft, each floor is written as a slab on a level that height above the dome's floor (BimCraft's own level is used if one is within 1 mm, otherwise a level named "Dome floor 2" and so on is added). **Remove the dome** leaves those levels.

## What is and is not covered

- With **The shell (ring load)** the floors are ring loads on the shell in the membrane forces, the bending, the wind, the earthquake and the long-term cases of a round dome (a floor's typed load takes its own live-load factor, **Factor on a floor's typed load**). With **Own walls or columns** nothing is added to the shell. Neither designs the slab, the walls or the stair.
- The floor load is yours: no code value is in the boxes.
- Stair openings are rectangles; the stair itself is not drawn.

## Next

- [Shapes, plans and joined domes](topic:dome-shapes)
- [The forces](topic:dome-forces)
