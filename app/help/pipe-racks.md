---
title: Pipe racks
summary: Place a pipe rack as steel the analysis reads: columns, tier beams, struts and braces from the bays, width and tier heights you type, kept as one assembly you can change later.
section: tasks
order: 60
keywords: pipe rack, rack, tier, bay, bracing, steel, structure, analysis, plant steel, column, tier beam, strut, brace, IfcMember
---

A pipe rack is the steel frame that carries pipes in a process plant. In BimCraft it is a set of ordinary steel members: columns, one beam across at each frame on every tier, struts between the frames, and braces in the bays you choose.

## Place one

1. In the Structure tools press {{ui:Pipe rack}} (beside {{ui:Footing}}), then {{ui:New pipe rack}}.
2. Type the **bays** along the rack (4x6000 means four of 6000), the **width** between the two column lines and the **tier heights** (top of steel, measured up from the current level).
3. Choose the sections for the columns, the tier beams, the longitudinal struts and the braces, the bays to brace (numbers; empty for none), the brace pattern (cross, K or one diagonal) and the sides.
4. Type the start point and direction on the plan, then press {{ui:Place}}.

The window counts the members and the steel before you place. Placing is one undo step.

## What is in the file

The rack is one **assembly** holding one IfcColumn, IfcBeam or IfcMember (the braces) for each member, so the {{ui:Analysis}} tab reads every one of them: select the model, run it, and the frame has the rack's members. Tier beams are named "Tier beam B-T1-2", the number after T being the tier and the last the frame, so a pipe support can find the beam under it.

Each member's axis is its centroid line. A beam is placed with the top of its steel at the tier height, so its axis is half a section depth lower; the braces meet the tier beams on that axis.

## Change it

Press {{ui:Pipe rack}} and {{ui:Edit}} on the rack. Change a bay from 6 m to 5 m and press {{ui:Apply}}: the same members stay (the same GlobalIds), moved, and members that no longer exist (a bay you took away) are removed.

## What this does not do

These are starting values, not design. The rack is not checked for strength here: use Analysis and Design checks, and have an engineer check the result. Guard rails, ladders and deck panels are made in DetailCraft; a platform's members can be written from the same generator, but BimCraft's window places racks only. The pipe loads on the tiers are DetailCraft's: BimCraft's own pipe model does not send loads to the rack yet.
