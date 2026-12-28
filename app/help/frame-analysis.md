---
title: Analyze the structural frame
summary: Forces, reactions and deflections of the model's beams, columns and braces under load cases and combinations you set, kept in the IFC. An analysis aid, not a code check.
section: tasks
order: 60
keywords: total force, share a load, tank, equipment weight, several beams, analysis, units, feet and inches, display unit, structural analysis, design checks, utilisation, rolled, welded, AISC 360, EN 1993-1-1, frame analysis, analytical model, stiffness method, loads, load case, combination, dead load, live load, self weight, own weight, reactions, bending moment, shear, axial force, deflection, deflected shape, supports, pinned, fixed, release, report, pdf, csv, craftscript, frame3d, beams, columns, members, utilization, Code_Aster, solver case, export to a solver
---

The {{ui:Analysis}} tab on the right finds the forces in the open model's beams, columns and braces, the reactions at the column feet and how far the members bend, for the loads you give it.

:::warning
It is an **analysis aid, not a code check**. The analysis applies no design code: it does not size members or check capacities, and it does not pick load factors. An engineer checks the analytical model, its loads and supports, and decides what the numbers mean. The {{ui:Design checks}} block below it checks rolled steel I-shapes to AISC 360 or EN 1993-1-1, an aid until an engineer has reviewed it: see [Design checks](topic:frame-analysis#design-checks).
:::

To see which floor area each column, beam and wall carries without typing loads, use [the gravity load takedown](topic:load-takedown) at the bottom of the same tab.

## Run it

1. Open an IFC model and the {{ui:Analysis}} tab.
2. Pick one or more beams, columns or braces in the view, choose a {{ui:Case}}, a {{ui:Load}} and a {{ui:Direction}}, type the value and press {{ui:Add load}}: kN/m for a load spread along a member, kN for a point load.
3. Press {{ui:Run analysis}}.

The table lists each member's largest axial force, shears, bending moments, torsion and deflection; click a member's name to pick it in the view. Below are the reactions. {{ui:On the model}} draws the deflected shape, or one action as a diagram beside each member. The results go out of date when the model changes: run it again.

Each load and setting is one change in the {{ui:Changes}} list: {{ui:Undo}} takes it back, and {{ui:Save as IFC}} keeps them in the file (the project's `CadCraft_Analysis` property set), so the next time the model opens here its loads are still there.

## Move a point load

This is in the lab build.

While the {{ui:Analysis}} tab is open, every point load of every load case on a beam, column or brace has a round handle on its member in the 3D view (point at a handle to read its size, member and distance), with a short tail on the side the force comes from (none for a load along the member's own axes). Drag the handle: the load slides along that member only, and the beam and the view stay where they are. It snaps to the two ends, the middle and the thirds, and otherwise to round distances of your unit, coarser as you zoom out. Let go to keep it, or press Esc while dragging to leave it where it was. Each drag is one {{ui:Undo}} step. Then run the analysis again.

You can also type the distance: pick the member, and in the list under the Loads block each point load has its own distance field, measured from the start of the member. It follows the handle while you drag. A distance past the end of the member is not taken.

Loads are not drawn on the plan, so there is no handle there. Distributed loads cannot be dragged, and members read from the file's analytical records have no handle. The handles are put away while you walk, measure or place an element, and at most 300 are shown; the list shows the loads of up to 20 picked members.

## One total force over several members

This is in the lab build.

A tank, a unit or a stack of goods that stands on several members can be typed as one number. In the Loads block choose the {{ui:Load}} {{ui:Total force over members}}, pick the members in the view, type the {{ui:Total force (kN)}}, choose a {{ui:Direction}} (down, or along X, Y or Z of the model) and how it is {{ui:Shared}}:

- {{ui:By length}}: one line load, the total divided by the lengths added together, on every member. A longer member gets more.
- {{ui:Equally}}: every member gets the same force, spread over its own length.

For example, 24 kN on beams of 3, 4 and 5 m: by length they get 6, 8 and 10 kN (2 kN/m each); equally they get 8 kN each (2.667, 2 and 1.6 kN/m). The table under the form shows each member's length, share and line load, and the sum (lengths in your unit, forces in kN); press {{ui:Add load}}.

The load stays one line in the list, with {{ui:Edit}} and {{ui:Delete}}: change the number and the shares follow. While editing you can remove a member in the table, or select members and press {{ui:Add the selected members}}, then {{ui:Save load}}. The shares are worked from the members as they are each time: if a member's length changes they change, and if a member is deleted the others carry the whole total, which the list and the report say. {{ui:Undo}} brings it back. If none of the members is left, the load is not applied.

This is statics by a simple rule, **not by stiffness**: a stiffer member does not take more, and where the thing actually rests is not looked at. Each share is spread evenly over the member's whole length, along the true length of a sloping member. If that does not describe your case, give each member its own load. The report lists the total, the rule, each member's share and a check that the shares add up to the total. An edition of the app from before this feature opens the file without the total load and gives no message: check the loads there before relying on its results. If you change a load or an analysis setting there and save, the total load is no longer in the file.

## How the analytical model is made

- Every IfcBeam, IfcColumn and IfcMember whose shape is one straight extrusion becomes a member on its section's centroid line. Its section properties come from the profile: I, U, L and T shapes, rectangles and tubes, circles and round tubes, or any closed outline (then the torsion constant is an estimate, said in the report). Anything else is left out and counted.
- In a model, beams stop at a column's face and sit below the floor. Each member end is carried along its own line onto the axis of the member it frames into, when that axis is close (within about the size of the sections), and that member is split there. The report says how many ends moved.
- **Column feet** nothing goes below are supports: fixed (the start) or pinned (held in place and against twisting, free to turn). Pick a column and type a **Base spring** in kN/mm along X, Y and Z: a direction with a spring is no longer held and resists with that stiffness; leave 0 for none. The spring is in the results (the foot moves, the reaction is the spring force) and is written into the IFC file with the support.
- **Beam ends** are rigid or pinned by the {{ui:Beam ends with no connection}} rule; **braces** (IfcMember) are pinned at both ends. Pick one member, or several (a whole floor of beams), to give their ends, or the feet of columns, a rule of their own. A field reads **Mixed** when the picked members differ and changes nothing until you choose; a choice is written to every picked member in one undo step.
- Materials by name: concrete (E = 30 GPa), timber (E = 11 GPa), otherwise steel (E = 200 GPa).
- **Slabs and walls** (concrete) are analysed as plates. Each one is meshed into four-node shell elements, a mesh size from its span (a tenth of the shorter side, between 150 and 800 mm). The mesh is tied to the frame by **shared nodes**: mesh lines run along every beam and column axis that lies in or on the slab's plane (the slab's mid-surface is put on those axes when they are within half the slab thickness plus half the member's size), and along the foot or head of a wall that stands on or under the slab. Beams are split at the mesh nodes, so the slab and its beams share them and work together. A slab edge with no beam, wall or support under it is free. Beams that are not square to the slab's edges, or that cross it without ending on it, do not get their own mesh lines. A pressure on the slab is carried by its shell elements to the members and supports under it, and the reactions add up to the load.

If the frame can move without bending anything — a mechanism — the run stops and says where and which way.

## Show the analytical model

Switch on {{ui:Show the analytical model}} in the **Analytical model** block, before any run. The lines, nodes and supports the analysis would use are drawn over the building: blue lines are members, small crosses are nodes, a box is a fixed support, a triangle a pinned one, a small ring near an end is a released end. Each end that was carried onto the member it frames into has an orange line and a label with the distance moved. The block counts the nodes, members, supports, moved ends, locked nodes and members left out, and lists the moved ends; click a member to find it. The drawing is not a result: it follows the model when it changes.

## Lock a node

Pick a node, type the position you want (X, Y, Z in the display unit) and choose {{ui:Lock at this position}}. A locked node keeps that place whenever the model is made again, and is drawn with a red pin. A lock is matched by the spot where the model makes the node by itself (within 10 mm), so changing a beam elsewhere does not lose it; move the node along the axes it joins, because a node taken off every axis it joined leaves that member unconnected. {{ui:Free}} gives one node back, {{ui:Free all locked nodes}} all of them. Select members and choose {{ui:Leave out the selected members}} to take them out of the analysis; they are listed, can be found by a click and {{ui:Bring back}}. Locks and left-out members are kept with the analysis settings in the model file (one undo step each); a file without them opens as before. Dragging a node in the 3D view is not built: type its position.

## Save it

{{ui:Save analytical model (JSON)}} writes the model as a text file with the same nodes and members the block counts. Layout (format `cadcraft-analytical-model`, version 1):

| Field | Holds |
|---|---|
| `format`, `version` | the layout name and its number |
| `units` | length mm, force N, stress MPa, moment N*mm, density kg/m3, area mm2, inertia mm4, angle deg; global axes with Z up |
| `releaseOrder` | the order of the six release flags: N, Vy, Vz, T, My, Mz |
| `nodes` | `id`, `x`, `y`, `z` |
| `members` | `id`, `ends` (two node ids), `section` (name, A, Iy, Iz, J), `material` (name, E, G, rho), `E`, `roll`, `releases` (`i`, `j`: six flags, true = free), `element` (the GlobalId of the beam, column or brace it came from) |
| `supports` | `node`, `kind` (fixed, pinned, other), `fix` (six flags, true = held), optional `k` springs |
| `cases`, `combinations` | the load cases (kind, own weight, loads) and the factors of each combination |
| `notIncluded`, `counts` | members left out are not in the file; the counts of nodes, members and supports (slabs and walls are not in this JSON file; they go into the IFC file as surface members) |

The assistant can read the same JSON (the analytical model tool) and lock or free a node.

## Code_Aster case

This is in the lab build.

{{ui:Code_Aster case (.zip)}}, beside the report buttons, saves the analytical model as input files for Code_Aster, a separate open-source solver that you install on your own computer. **The case has not been run in the solver**, so read the solver's message file and check the results before you rely on them. Results are not read back into BimCraft.

1. Open the model and the {{ui:Analysis}} tab, and set the loads, cases and combinations as in [Run it](topic:frame-analysis#run-it). You do not have to press {{ui:Run analysis}} first.
2. Under {{ui:Results}}, press {{ui:Code_Aster case (.zip)}}. The zip goes to your downloads, and nothing in the model or your settings changes.
3. Unzip it into a folder and, where Code_Aster is installed, run the command in the table below.

The zip holds four files:

| File | Holds |
|---|---|
| `.mail` | the mesh: nodes, members, plates, spring points and their groups |
| `.comm` | the commands: materials, sections, supports, one static run for each load case and each combination, and the results written out (MED and text) |
| `.export` | the launch file: `run_aster` *name*`.export` in the unzipped folder |
| `README.txt` | units, the names used in the mesh and what they stand for, how to run it, what was left out |

The units are mm, N and s, so stresses are in MPa, mass in tonne and density in t/mm3. Members are Euler-Bernoulli beams, as in the analysis here. Slabs and walls are written as flat four-node thin plates (a thick slab can give a somewhat different result from the analysis here), and rigid floors and springs are written too. A member end with a release gets its own node, tied to the joint in the directions that are not released. A load on part of a member splits the member; a load that varies along it is written as 10 equal steps. The analysis is linear and first order: the {{ui:Second order (P-Delta)}} tick and the design checks are not part of the case. Loads you put on the slabs belong to their load case and are written with it.

The same button works on a model read from the file's structural analysis records, and what the reader of those records left out is listed too. After saving, a window says what the case holds and what was left out or changed; the README lists it again.

## In the IFC file

{{ui:Include the analytical model in the IFC file}} writes the model into the open file as IFC structural analysis records: an analysis model, a point connection per node (with the held directions as a boundary condition), a curve member per member (its releases as boundary conditions on the member's connections, its section and material in the set CadCraft_Analytical) and the assignment of each member to the beam or column it came from. It is one undo step and is saved with the file; writing again replaces the earlier records. It also writes the **springs** (the stiffness of a direction that is not held, in the file's force and length units), each **load case** as a structural load case (own weight in its set) with its loads as structural actions on the connections and members (node forces and moments, point loads at their distance, full or partial line loads with start and end values, in global or member axes), each **combination** as a load combination with its cases attached by their factors, and each **slab or wall plate** the analysis holds as a surface member (shell) with its thickness and outline, joined to its corner connections and to the slab or wall it came from, with its **area loads** as planar actions (uniform, in global axes or along the plate's own z). Opening the file again brings all of these back. Loads of a kind this program does not read (such as temperature loads, surface loads that vary over the surface or line moments) are counted as left out in the Analytical model block, never invented. Area loads from a file are applied to their load case and named in the run notes; the Loads block does not list them. When an IFC holds such records but has no beams, columns or braces of its own, the panel makes its model from them and says so, and starts from the load cases, loads and combinations the file holds; the line above the buttons counts surface members, cases, combinations and loads. When the file has both, the Analysis tab asks which to analyze: **the analytical model in the file** (the default) or **the beams and columns**. The model in the file is what was written then, so later changes to beams, columns, slabs or walls are not in it. Loads you change while working from it are kept apart from the loads on the beams and columns. Your choice is saved with the file. After you write the records in the current session the beams stay in use, and if you then change loads and save, the file opens on the beams; writing the records again brings the default back. Working from the records, rigid floors and the pressures you type still apply, and design checks that need a drawn I-shape report the member as not checked. Records written by other programs beyond the sample and hand-made files have not been tried, and curved members are still left out and counted. No solver is added.

## Cases, combinations, signs and the report

The analysis starts with **Dead** (own weight), **Live** and **Dead + live**; add cases and combinations with the factors your design code asks for. N > 0 is tension; My > 0 puts the member's local −z side in tension (a beam sagging under gravity has My > 0). {{ui:Report (PDF)}} and {{ui:Report (CSV)}} hold the assumptions, sections, cases, reactions with their sums, member forces, displacements and an envelope. {{ui:Export as CraftScript}} writes the frame for PartCraft's Script workspace, where the library function `frame3d` solves it in readable code.

The method is the direct stiffness method, linear and first order unless you tick Second order (P-Delta), checked against textbook cases.

**Second order (P-Delta).** Tick *Second order (P-Delta)* beside Run: each combination is solved again with the members' axial forces acting on the deflected frame (each member cut into 4 pieces, so the bending of a member between its ends counts too), until the axial forces settle. The result line gives the number of passes and how much the sway grew; the moments, deflections, design checks and report then use these results. Above the frame's elastic critical load the run stops and says so. It is elastic with small rotations, flexural only, with no stiffness reduction or notional loads (not the AISC direct analysis method by itself); slabs, walls and rigid floors stay first order.

**Floor pressure on slabs.** For concrete slabs (the analysis reads a slab as plates when its material is concrete), the Loads block has {{ui:Pressure on every slab}}: type kN/m², pick the case above and press {{ui:Add to slabs}}. It is spread over every slab the analysis found, downward, and listed with a Remove link. It is one pressure for all slabs, not one per slab, and it is not a code load: type the value your engineer gives you.

**Natural frequencies (finite elements).** The {{ui:Finite elements: natural frequencies}} block under the results finds the lowest modes of the same model with the finite element engine: beams with their end releases, slabs and walls as flat four-node shells, rigid floors, supports. Choose how many modes (3, 6, 10 or 20) and the slab element (the four-node shell for thick or thin slabs, or the thin-slab one) and press {{ui:Find the frequencies}}. The table gives each mode's frequency in Hz, its period in seconds and its effective modal mass along X, Y and Z as a share of the mass that can move; {{ui:Show on the model}} draws any mode the way the deflected shape is drawn. Mass is the material density times the volume: loads do not add mass, and a material with no density has none. The report (PDF, CSV) carries the table. It is elastic and small-movement only, and no seismic or wind load is made from a code here. Not a code check; your engineer reviews the results.

**Response spectrum, time history and pushover.** Three more blocks sit below the frequencies, using the same finite element model. Mass for all of them is the material density plus the downward loads of the cases you tick, each times a factor you type (for example Dead at 1 and Live at the share you count as mass).

{{ui:Response spectrum}} reads each mode off a spectrum you give (a table of period and acceleration, or the ASCE 7 shape from SDS, SD1 and TL; the {{ui:Use the Seismic block values}} button copies those from the Seismic block) and combines the modes by CQC, SRSS, the ten percent rule or an absolute sum, then puts the X, Y and Z directions together (100 % + 30 % or SRSS). It gives the base shear, storey drifts, member end forces and a mode table that warns when the modes used carry less than 90 % of the mass. You can scale the results by a factor or up to a base shear you type; the block never computes that base shear itself. Results have no sign.

{{ui:Time history}} runs a ground acceleration by modal superposition (exact for the record's straight lines between points) or by direct integration (Newmark average acceleration with Rayleigh damping). The input is a made-up sine or pulse (always labeled synthetic), a record you paste, or a text file you open (time and acceleration, one acceleration per line with a step, or a PEER-style file with a DT= header; in g or m/s²). It gives the roof displacement and base shear against time, the drift of each level, and the envelope of the member end forces. Models with a very long record keep it for the session only.

{{ui:Pushover}} pushes the roof sideways in small steps (pattern like the first mode, or uniform), with plastic hinges at the ends of members that have an I shape. A hinge yields at the plastic moment, which falls as the axial force grows (worked out from the drawn shape, fillets ignored); hardening is optional, P-delta is optional, and a gravity combination can be applied first. It gives the capacity curve (base shear against roof displacement), the first hinge, and the state and plastic rotation of each hinge. {{ui:Run the nonlinear time history}} runs the same hinges under the Time history block's record on small models. Hinges form at member ends only (put a node where one should form inside a span); a member released at both ends gets none, and yielding and buckling of braces are not modeled; slabs and walls stay elastic; no acceptance criteria are given. Not a code check; your engineer reviews the results. The settings are saved with the model, and the report carries the tables.

Not built yet: buckling, a missing-mass correction for the response spectrum, record scaling, acceptance criteria for hinges (dynamic response is there, above), area loads other than the one pressure on every slab (the floor area each member carries is worked out apart from the frame: see [Take down the gravity loads](topic:load-takedown)), member offsets, tension-only braces, walls and slabs in the frame, design code checks of welded shapes and of sections other than rolled I-shapes. See [Not built yet](topic:not-built-yet).

## Mark a result as checked

A person who has looked through a result can put their name to it: {{ui:Mark as checked}}, then type the name (the one used last is filled in) and, if wanted, a note. The line then reads who checked it and on which day (the day in your own time zone), and the report starts with that line. The name is what was typed here: a record, not a proof of identity and not a professional seal.

The mark stays while the figures stay the same. They are compared to six significant digits, so working the same model out again keeps the mark, and a figure that changes makes the line read that it was checked before the result changed, with the old name and date. Putting the change back (or one {{ui:Undo}}) brings the mark back. After opening a file, the line says it cannot be compared until the result has been worked out in this session. {{ui:Remove the mark}} takes it off. Marking and removing are each one {{ui:Undo}} step, and the mark is saved inside the IFC file, so it goes wherever the file goes.

For the frame analysis, the {{ui:Mark as checked}} button is under the results. The figures marked are each member's largest forces and deflections and the reactions, for every load case and combination, with the names of the cases and combinations. The design check tables, frequencies and other blocks are **not** part of the mark. The PDF and CSV reports start with the line. The record is the property Check in the set CadCraft_Analysis on the project.

## Units

Lengths follow the unit you pick in the toolbar ({{ui:Units}}), like the rest of BimCraft: the load positions you type and see ({{ui:From}}, {{ui:To}}, {{ui:At}}), the points of node loads and reactions, the floor heights in {{ui:Seismic}}, and the deflection and drift columns (feet and inches show these small lengths in decimal inches). Change the unit at any time; the tab redraws. Forces stay in kN and kN·m, and the report (PDF, CSV) and the CraftScript file stay in millimeters with the unit written. Section sizes, bar diameters and covers in the {{ui:Concrete}} block stay in millimeters, as they are named.

## Design checks

The {{ui:Design checks}} block (the same as DetailCraft's) takes a {{ui:Design code}}, ASCE 7 + AISC 360 or EN 1990 + EN 1993-1-1, and a {{ui:Steel grade}}. Give each load case its kind (dead, live, wind …) and {{ui:Make combinations}} writes the code's load combinations of your cases; the analysis then runs them like any combination.

{{ui:Check members}} then checks each **rolled steel I-shape** with DetailCraft's checks (tension, compression with buckling, bending with lateral-torsional buckling, shear, bending with axial force, deflection; the clauses are in the report) and shows how much of its capacity it uses, colored on the model. It is an **aid until an engineer has reviewed it**.

**Which members are checked.** An IFC profile does not say whether a steel I-shape is rolled or welded, so BimCraft calls it rolled only when its profile name (else the element's type name) is a size from the AISC W or S tables or the EN 10365 IPE, HEA or HEB tables (`W12x26`, `IPE 300`, `HEA200`, `HE 200 A`) **and** the depth, width, web and flange in the file match that size within 1 %. Every other I-shape (a plate girder, a size under another name, an edited size) is taken as welded and comes back **not checked**, as are tubes, angles, channels and other sections, slender parts and torsion. Check those members with an engineer.

**One member's own values.** With a design code chosen, pick one or more beams, columns or braces: below {{ui:Ends of}} in the Loads block, {{ui:This member}} shows {{ui:Steel grade}}, {{ui:Effective length factor (strong axis)}} and {{ui:(weak axis)}} (the K factor of column buckling), {{ui:Unbraced length}} (the distance between points that hold the member sideways) and {{ui:Deflection limit (L / n)}}. An empty box follows the model's value, shown faintly in the box; type a value and every picked member takes it, and a box reads **varies** when the picked members differ. {{ui:Clear}} goes back to the model's values. Each change is one undo step and is saved in the file with the other analysis settings. Run {{ui:Check members}} again after a change: the results line of a member with values of its own is marked **own design values** (point at the mark to read them), and the report lists them. A member split in two or more for the analysis takes the same values in each piece. Weld checks still use the model's steel grade, and a steel grade typed here is dropped if you change the design code. Values of a member that has been deleted are left out, and the panel says how many; undoing the delete brings them back. The results remain a check for the engineer to judge.

## Next

- [Mark load-bearing elements and show only the structure](topic:load-bearing-and-structure-view)
