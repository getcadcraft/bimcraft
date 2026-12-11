---
title: Audit the model: rooms, tags, LOD, clashes and interfaces
summary: Run ready checks for unnamed rooms, missing tags, elements below the level of development the project stage asks for, clashes between disciplines, LOD 350 interfaces, walls their roof does not cover and floor area claimed twice or by no room. Advice only: nothing is blocked.
section: tasks
order: 175
keywords: audit, check, unnamed room, missing tag, mark, lod, level of development, milestone, stage, clash, discipline, coordination, interface, lod 350, opening, lintel, header, penetration, sleeve, pipe, duct, attached wall, roof cover, room area, overlapping rooms, unclaimed floor, slab, problems, check report, advisory
---

## What you'll do

Look over the whole model in one go before you issue it. The audit runs ready rule sets and puts what it finds in the {{ui:Problems}} list as advice. Nothing is blocked: you fix a finding, or accept it with a reason, like any other problem.

## Steps

1. Open {{ui:Model checks}} › {{ui:Audit}} in the left panel, or {{ui:Tools}} › {{ui:Audit the model…}} (typed: `AUDIT`).
2. Choose the {{ui:Project stage}}. It is the same stage as in the drawing details.
3. Tick the rule sets to run.
4. Click {{ui:Run the audit}}.
5. Read the line for each rule set, then {{ui:Open the Problems list}}. A click on a finding picks its element.
6. {{ui:The check report}} downloads the report: every finding, who accepted what and why, and the rule sets that ran.

## The rule sets

- **Unnamed rooms**: a room with no name, or still called what the program called it ("Room 3").
- **Missing tags**: a door or window with no mark, a room with no number, an electrical device with no tag.
- **Elements below the stage's LOD**: each wall, floor, ceiling, roof, door and window whose LOD is under what the stage asks for. An element reads its type's LOD tag; a field-verified element is LOD 500. Elements with no tag are counted in one note, because they cannot be checked.
- **Clashes between disciplines**: elements of two disciplines (architecture, structure, mechanical, plumbing, electrical, by IFC class) that run into each other. A roof resting on its walls is not counted.
- **LOD 350 interfaces**: every door and window sits in an opening of its wall, the opening fits inside the wall, two openings do not overlap, an opening wider than the limit has a lintel or header (an element over it, or a note on the door or window), and a pipe, duct or cable tray that crosses a wall or slab has an opening there. Findings are counted per pair of disciplines.
- **Recognized elements nobody has checked**: walls, doors, windows and rooms read from a PDF, a scan or a drawing that are still unverified. See [Mark elements as checked or field-verified](topic:verification).
- **Walls attached to a roof**: walls whose top is attached to a roof that does not cover them. See below.
- **Room area on a floor**: floor area that two rooms claim, or that no room claims. See below.

## Walls attached to a roof

The check looks along the center line of every wall whose top is attached to a roof. There is one finding per wall:

- **Attached to a roof, floor or ceiling that is no longer in the model**: what the wall's top follows was deleted. Attach the wall to another roof, or set its top back to its own height.
- **Only partly under its roof**: how long each uncovered stretch is, and how far along the wall it starts, measured from the end where the wall was started.
- **Not above it anywhere**: no part of the wall has the roof over it.
- **At or below the base**: the roof is so low there that the wall has no height.
- **Can no longer be worked out**: the walls the roof sits on no longer close round it.

Stretches under 50 mm are ignored. A curved wall is followed in steps of 250 mm or less. A top attached to a floor or ceiling is not checked. For how a wall gets attached, see [Shape a wall](topic:wall-shape).

## Room area on a floor

- **Two rooms claim the same floor**: both rooms and the area they share, level by level. Rooms that BimCraft makes from walls never overlap, so this finds rooms in a model opened from another program, or such rooms lying over yours.
- **Floor that belongs to no room**: for each floor made or drawn in BimCraft, each piece that no room on its level covers. Holes in the floor and shaft or vertical openings are not counted. The floor under walls drawn in BimCraft is left out, so the strip under each wall is not listed. Floors from another program are not checked, and the space under a curtain wall or another program's wall can be listed.
- **A room on two or more slabs**: a note. Each slab is checked on its own.

A click on a finding picks the rooms or the floor and zooms to the place. Areas up to {{ui:Smallest floor area to list}} are left out (0.5 m² to start with). The size you type is kept on this computer.

To see the counts, areas and open findings of the model on one page, with snapshots and targets, see [Model dashboard](topic:model-dashboard).

## The LOD each stage asks for

Open {{ui:The LOD each stage asks for}} to see or change the table.

:::note
The table and the lintel width are CadCraft's starting values. They are not taken from a standard: a project sets the LOD per stage in its BIM execution plan. Set them to yours. An office can set the table for everyone in Settings › Default Policies › Audit; a change in the Audit section is kept on this computer.
:::

## Good to know

- A lintel can be noted instead of modeled: pick the door or window and fill {{ui:Lintel or header note}} under {{ui:Verification}} in Properties.
- A pipe that passes through a real opening crosses no surface and is not reported. One that is modeled straight through the wall is.
- The clash check stops after a few seconds on a very large model and says so. For a full check of two chosen sets use [Find clashes between elements](topic:clash-check).
- Run the audit again after you change the model. Accepted findings stay accepted while their numbers do not change.
- It reads the model. It does not replace a coordination review by the people responsible.

## Next

- [Check a model for common problems](topic:model-checks)
- [Find clashes between elements](topic:clash-check)
- [Mark elements as checked or field-verified](topic:verification)
