---
title: Dome generator: shapes, plans and joined domes
summary: Round, oval and long plans, a sphere taller than half its diameter, a ring-shaped dome, and up to four more domes joined to the first. What each box means and what the analysis does and does not cover.
section: tasks
order: 3
keywords: partial torus, partial ring, porch, covered porch, interior end, exterior end, arches, c shaped, courtyard, opening, rounded ends, end wall, dome, oval, ellipse, ellipsoid, long, vault, joined, conjoined, two domes, torus, ring, tall sphere, plan, width, straight, seam, footing, free shape
---

## What you'll do

Pick the shape under **Shape**, then type its sizes. Every box takes feet and inches when **Units** is set to feet, inches, pounds.

## Steps

1. Under **Shape**, choose the **Curve**: **Part of a sphere**, **Half an ellipse (flatter or taller)** or **Ring (half a tube turned round a courtyard)**.
2. Choose the **Plan**: **Round**, **Oval (half an ellipsoid)** or **Long (two half domes and a straight vault)**.
3. For an oval, **Diameter of the form** is the long axis and **Width of the oval (its short axis)** is the short one; the **Height of the curve** is the rise. A 70 by 40 ft oval with a 22 ft rise is typed as 70, 40 and 22 with **Units** in feet.
4. For a long plan, **Diameter of the form** is the width of the two half domes and **Length of the straight vault** is the straight part between them.
5. For more than a half sphere, tick **More than a half sphere (the sphere goes on past its widest point)** and type a height up to one and a half times the diameter. The diameter stays the form's diameter at the springline; the result gives the widest diameter and the height where it is.
6. For a ring, type the outer diameter and **Tube width on plan**. The result has two ring beams (outer and inner) and a courtyard.
7. **Partial ring.** In **Curve**, choose **Partial ring (a ring with part of the tube left out)**. Type **Opening (degrees)**, how much of the circle is left open (up to 300), and **Opening faces (degrees round)**, the direction of the middle of the opening (0 is to the right of the plan, counted counter-clockwise). Then set **End 1** and **End 2**, each on its own; the sketch and the plan number them. A C-shaped home 50 ft across with an opening of 90 degrees is typed as 50 ft, a tube 12 ft wide and 90; an opening of 180 degrees gives a half ring.
8. For each opening in a ring, **Face** says which wall it is on: **Outer wall** or **Courtyard wall**. A window facing the courtyard is a **Courtyard wall** opening.
9. To join domes, use **BimCraft**: place each dome on its own and drag one into another in the plan (see [the dome in your model](topic:dome-bimcraft)). The **Joined domes** section of the panel now holds only that line, except for a saved design that already has joined domes of its own: it keeps its boxes (**Across**, **Along**, **Diameter**, **Height**, **Curve**, **Stem wall**, **Remove this dome**) and builds as before.

## What you should see

- The plan and section redraw as you type. An oval or joined dome can take a moment: the picture is rougher while you type and fine again a moment after you stop.
- Where two domes meet, each shell is cut and the floor plan is left open between them; the ring beam of each dome stops where the other dome is. The result lists each seam with its crest height and the headroom under it.
- An oval, long or joined dome is built as a closed mesh (not a solid of revolution), so each part is one solid in the model.

## Partial ring: the two ends

- **Interior end** (the start): the closed, rounded end. It is half a dome made from the tube's own section and turned a half turn about the vertical line through the end of the tube's center line, so the shell is smooth where the tube meets it and the inside runs to the shell. The footings run round it, and so do the stem wall and the floor.
- **Exterior end**: a covered porch. The rounded shell stays, with **two arched openings** through it leading out, one 45 degrees either side of the tube's own direction. A **framed wall** (not concrete) stands across the tube, set back from the end. Between the wall and the arches is the porch, with the floor slab under it.
- **Porch figures** appear when an end is exterior and serve both ends: **Porch depth** (along the middle of the tube, from the outside of the rounded end back to the porch side of the wall), **Framed wall thickness**, **Width of each arch** and **Height of each arch**. An empty box uses the starting figure shown in it. The starting figures are ours, **not from a standard**: a depth of 1,800 mm or the rounded end's own depth (half the tube's width) if that is more, a 140 mm wall, arches up to 1,200 mm wide and 2,100 mm high, less in a small tube. A figure that does not fit is held to what does, and a remark says so. A tube too low or too narrow for the arches keeps an interior end and says why.
- **In BimCraft** the framed wall is one of BimCraft's own walls (an interior stud wall at your thickness) with the tube's shape as its top. Add its doors with the Door tool. Remove takes the wall, and the doors you put in it, with the dome. Placing again replaces the wall, so add the doors when the design has settled.
- **Quantities and drawings.** The floor area, inside volume and headroom area leave the porch out. The porch floor, the face of the framed walls and what the arches cut from the form are rows of their own, and the framed wall is not counted as concrete. The plan shows each porch, its wall and arches; the sections show B-B through a porch end and the end seen from outside.
- **What is not analysed.** No structural result is claimed for a porch end. The arches, the pier left between them, their edges (no thickened frame or trim bars are added) and the framed wall are not analysed. **The shell analysis meshes a porch end whole**, without its arches: do not use its figures at or near that end. The wall's framing, insulation and weather sealing are not designed. A licensed engineer must design and check the structure.
- **The Ends box is always there** for a ring with an opening: **Rounded (half a small dome)**, **Flat wall** or **Open (a covered walkway)**. A flat wall is as thick as the shell's base, with foam and a membrane outside it; one of BimCraft's own walls. Choosing it shows a line that says what the member who asked for porch ends advises. A flat end wall has a mat of bars on each face (one in the middle with one mat), with trim bars round a door or window in it, drawn and counted in the schedule (the set **End wall mats**). Saved designs with flat or open ends build as before. **Flat wall** (as thick as the shell's base, with foam and a membrane outside it; one of BimCraft's own walls) or **Open (a covered walkway)** (the tube is cut off; only the swept part has a floor and footings). The member who asked for porch ends advises against a flat wall, which in their view weakens that end; no structural result is claimed either way. Choose **Rounded** there to set each end on its own.
- Openings may be on the outer wall or on the courtyard wall, with radial sides and **arched, segmental or flat heads** (an arched head is the default for a new opening, as on a round dome) and an optional **frame** (the concrete thickened on the inside face round the opening, following an arch). The ring is built from revolved profiles, which can only be cut flat, so an arched head is made by cutting flat up to the crown and giving back the two spandrels above the arch as closed meshes in every layer: shell, foam, membrane and the stem wall, in the plan, the sections, the 3D view, the quantities, the model and the IFC file. Straight parallel sides, entries, hoods and a door or window are still for round domes only. An opening across the ring's own opening, too close to an end, or where a porch's framed wall meets the tube wall, is left out and named.
- The quantities and the floor, the areas of the faces, the length of the outer and courtyard faces and the courtyard's area are exact from the same construction: the tube is the whole ring's figure times the swept angle, plus the two ends.
- **No closed solution is printed for a ring with an opening.** The membrane forces, the bending of the arch, the wind and earthquake solution and the local buckling figure all assume the tube goes all the way round. Use **Run the shell analysis**, which meshes the tube, its ends and both footings, with openings on both faces, and also gives buckling and cracking. An opening in an end wall is not in its mesh.
- The bars (hoops, bars over the tube, the stem walls' bars, both ring beams, ties and dowels) are laid out over the swept part. **The rounded ends (half domes) have their own bars and the ring beam's cage, ties and dowels run round them, along the footing; a flat end wall has its mats.** All of it is drawn and is in the schedule: **a ring with ends shows higher bar totals than it did before this was added, because the steel was always there and was not counted**; the panel says so. A porch end keeps its cage and ties, has no dowels under its arches and no bars of its own. Trim bars round an arched opening follow the arch. All figures are our starting layout, not from a standard.
- A **sunk area** can be cut in the floor of a ring with an opening, and a **ramp along the wall** runs round the swept part and stops at the opening. A sunk area whose rectangle falls in the opening is refused (there is no floor there). A whole ring still refuses a sunk or raised area and says so.

## What is and is not covered

- **Round and ring**: the same analysis as before, extended to a sphere past its widest point and to the ring.
- **Oval, long and joined**: there is no closed analysis. Press **Run the shell analysis** for a finite-element solution of the whole shape (see [the shell analysis](topic:dome-shell-analysis)). The quick result analyses **two sections as round domes** (the long and the short axis of an oval; across and along a long plan; the first dome and the largest other dome of a joined set) and says they are **bounds for an engineer to start from**, not the answer for the whole shape.
- The two sections do not cover the straight vault of a long plan, where the vault meets the half domes, the ends of an oval, the valley between joined domes or the thrust of one dome on the next; the shell analysis does cover them in its own way, linear, uncracked and without buckling.
- Joined domes are cut along the other dome's own layer faces; near a seam the match of an oval or ellipse form is to first order.
- Opening frames (**Frame width round openings**) are built on oval, long and joined shapes too: the extra concrete is counted, but the frame is not drawn in the plan drawing of those shapes.
- Bars are laid out on every shape: oval, long, joined and ring (see [bars and the spraying sequence](topic:dome-bars-spray)). The up bars of an oval follow vertical sections through the axis and can cross the round bars up to 30 degrees off a right angle at 70 by 40 ft; the page gives the angle.
- A dome wholly inside another is refused; a dome that touches none is built and noted.
- In tangles of three or more joined domes of different stem heights a mesh can stay open at an edge or two.

## Common mistakes

- **The oval's height looks wrong.** The height is the rise of the form at the center, measured from the springline; a stem wall adds under it.
- **A joined dome does not show.** Its **Across** and **Along** are from the first dome's center, in the units shown, and it must overlap or touch to share a seam.

## Next

- [Floors inside the dome](topic:dome-floors)
- [The forces](topic:dome-forces)
