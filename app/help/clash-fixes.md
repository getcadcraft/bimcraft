---
title: Settle clashes with each discipline's fixes
summary: From the clash results, Propose fixes lists for every clash what each discipline could do about it — a duct detoured under a beam, a pipe moved aside, a column moved, an opening in a beam — each tried on a copy of the model with its trade-offs, for you to accept or reject. Accepted fixes go in as one undo step.
section: tasks
order: 31
keywords: clash, clash fix, resolve clashes, settle clashes, coordination, propose fixes, reroute, detour, offset, duct, pipe, tray, beam, column, opening, sleeve, trade-off, discipline, structure, mechanical, plumbing, electrical, architecture, assistant, fix all, fix all like this, batch, order of services, priority, ceiling void, jog, crossover, system and size, valve
---

## What you'll do

Turn a list of clashes into decisions. Each discipline (structure, mechanical, plumbing, electrical, architecture) proposes fixes for its own elements only, every proposal is checked on a copy of the model, and you choose.

## Steps

1. Run the clash check first. See [Check for clashes](topic:clash-check) and [Check pipes and ducts against the structure](topic:mep-against-structure).
2. Under the results, click {{ui:Propose fixes}}. The **Proposed fixes** panel opens beside the model.
3. For each clash you see each discipline's proposals, the best first. Each line says what it does and its trade-offs: whether it settles the clash, how many new clashes it makes, which rules it breaks, how much run it adds or how far it moves, how many fittings and a cost score.
4. Click {{ui:Show}} to see the elements in 3D. Click {{ui:Accept}} on the fix you want (one per clash), or {{ui:Reject}}.
5. To settle many alike at once, click {{ui:Fix all like this}} on a fix (on a run it reads {{ui:Fix all of this system and size}}, see below). It takes the same fix for every other clash like that one and applies them, with any fixes you had already accepted, as one undo step. The number on {{ui:Fix all like this}} is how many others it found. A line then says how many were fixed, and how many were skipped and why.
6. The line at the bottom says what all your accepted fixes do together: how many clashes are settled, how many are left and whether anything new clashes.
7. Click {{ui:Apply accepted fixes (one undo step)}}. The clash check runs again. {{ui:Undo}} takes all of them back at once.

## Which run gives way (in the lab build)

Where two runs clash, only one of them is offered a jog (a detour over or under): the lower one in the **Order of services** shown in the panel. Highest first, it starts as drains and any run with a slope, ducts, pipes under pressure (heating, cooling, water, gas, sprinkler), cable trays, conduits. A system that is none of these sits last.

- Change the order with the up and down buttons beside each line, or choose {{ui:Reset to default}}. The fixes are worked out again at once. The order is kept in the project, so changing it is one undo step.
- Two runs of the same kind: the smaller section jogs (insulation counted), then the newer run.
- A run with a slope never moves, and neither does a run fixed at both ends right beside the clash. The other run is offered instead, and the line under the clash says why.
- The run that does not jog can still be offered the other moves, such as raising or lowering the whole run.

## Jogs inside the ceiling void (in the lab build)

Where a room has a ceiling, a jog has to fit between the top of the ceiling and the underside of the slab above, with its insulation, a 25 mm gap and its bends. Over is offered when it fits, else under. When neither fits, no jog is offered and the line under the clash gives the two heights. Where no ceiling void is found (no room, or no ceiling), the headroom rule applies and the line says so.

Between two runs, raising or lowering a whole run is also offered only where it stays in the void. The void limit does not apply to moving a run sideways, resizing a duct, or a whole-run move that clears a wall, floor or other solid: check the height of those yourself. Under a sloped ceiling the check is not exact: check the jog on a section.

## Fix all of a system and size (in the lab build)

On a fix that moves a run, {{ui:Fix all of this system and size}} takes the same fix for every clash with a run of that system and size. The number on the button is how many fixes that is; one {{ui:Undo}} takes them all back.

- One run can take several jogs in one pass. Two that nearly touch become one longer jog. No more than two detours are made within 3 m of a run.
- A valve stays at its place in the plan. No jog is offered where a valve would sit inside it.
- A branch that joins inside a jog follows it where its last piece is long enough; otherwise no jog is offered.

## What each discipline may do

- **Mechanical** (ducts, heating and cooling pipes): detour over or under on the leg that hits, raise or lower the whole run, move it to the side, make a rectangular duct flatter with the same area.
- **Plumbing** (water, drains, gas, fire): the same moves, except that a gravity drain is never given a detour; it can only move as a whole, keeping its fall.
- **Electrical** (trays and conduit): the same moves; a tray must keep 150 mm clear above it to lay cable.
- **Structure**: move a column (up to 300 mm), or an opening in a beam's web or a slab for the run that passes. Every structural fix says the structural engineer signs it off.
- **Architecture**: a sleeve in a wall for the run that passes, or move a wall that is known not to carry load.

## What you should see

- Fixes that break a rule are marked: closer than the 25 mm gap to something else, under the 2,100 mm headroom line, a web opening bigger than 40% of the beam's depth or too near its ends, a beam that would change span.
- Fixes BimCraft can make are applied to the model: runs you drew with the Pipe and Duct tools and columns you drew. The others say **Advice only**: accepting them adds an issue in the Issues tab instead.

## Good to know

- **Like** is narrow: the other clash is between the same two kinds of element (a pipe and a beam, say), and the same discipline offers the same kind of fix there (a detour under, for a detour under) that does no worse. A clash is skipped if the fix would change an element another accepted fix already changes, if you already decided on it, or if it has no such fix; it stays listed with its proposals. Where BimCraft cannot make the change (an opening, a wall), the button reads {{ui:Accept all like this}}: nothing changes until you apply, which adds the issues.
- The fixes come from built-in rules in the app; no AI is used for them.
- If you connect an assistant (see [Let an AI assistant work with your model](topic:assistants)), it can read the clashes and add its own proposals for one discipline to the open panel. They are checked the same way, marked with the assistant's name, and nothing is changed until you accept and apply.
- The copy is checked with boxes round each element and each leg of a run, so a slanted run may show a clash the clash check would not. Run the clash check again after applying: it is the final word.
- The limits (how far a run may move, how high a detour may climb, the gap) are the defaults written in the panel.

## Next

- [Issues and BCF files](topic:issues-bcf)
- [Draw pipe and duct runs](topic:pipes-and-ducts)
