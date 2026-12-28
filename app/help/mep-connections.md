---
title: Connect pipes and ducts to equipment
summary: Start or end a pipe or duct on a port so it takes the port's size and system and stays fixed to it, then check the connections — open ports, size and system mismatches, runs with no source.
section: tasks
order: 38
keywords: mep, connect, connection, connections, port, ports, open port, size mismatch, system mismatch, source, check connections, fixed, follow, move equipment, ifcrelconnectsports, coordination
---

## What you'll do

Join the runs to the equipment so the model is one connected system: a pump's outlet to the pipe that leaves it, a diffuser's neck to its branch duct. Then let BimCraft list what is not joined up.

## Draw from a port

1. Choose {{ui:Pipe}} or {{ui:Duct}}.
2. Move the pointer onto a port of a piece of equipment (the small circles; an open port is drawn in the warning color). The pointer snaps to it and says **on a port**.
3. Click: the run starts at the port's height and **takes its size and system** (a pipe also takes the system's usual material). The status line says what it took.
4. Draw on as usual. Ending a run on another port fixes that end too.

A port can also name the pipe: pick the equipment and choose a **Pipe material** for one of its pipe ports (a connector of a family has the same list in the family editor). A run started on that port takes that material, including one of your own pipe specs; with the choice left on **The system's usual pipe** it takes the system's usual material, as before. A run you have drawn keeps its own material.

A run's end on a port is **fixed** to it: move or turn the equipment (in Properties) and the run's end goes with it; edit the run and that end stays on the port. Where a duct network was routed from the equipment, the rest of it follows: the main's corners stay square, the pieces of the main move together, and the branches that stand on the main go with it, with a short jog put into a leg where a diffuser has to stay put. When stretching the legs cannot keep every branch joined (a sideways move bigger than a leg can take up, a leg left too short for its fittings, or a move past a tee), the duct network between the equipment and its diffusers is routed again with the same router as Route ducts automatically. Sizes, system, insulation and the other settings of each run are kept, the status line says that the network was re-routed, and one Undo puts the move and the new routes back together. If no route can be found, the move still happens and the ducts stay joined as far as they can; the status line names each branch left open and why, and Check connections lists the same open ends with the reason. If even that would leave a leg too short for its fittings, the move is refused and nothing changes. Ducts re-route only when the whole network has one source; pipes and hand-drawn runs with their own open ends follow as before.

A pump, fan or other in-line unit placed on a run cuts it and is connected on both sides: see [MEP equipment with ports](topic:mep-equipment).

## Ports one above the other

Two ports of one piece at the same place on the plan but at different heights (a boiler's flow over its return, a radiator's two connections, a basin's tap over its drain) are drawn **fanned apart**: one mark above the other, the higher on top, each joined to its true point by a short tick. Nothing moves in the model: a run started on a mark still starts at the true point and height, and the 3D view still shows them one over the other. With {{ui:Pipe}} or {{ui:Duct}} on, the pointer reaches each mark; the tag at the pointer names the port (name, system, size and height above the level), on the plan and in 3D, for every port, and the mark you are on is ringed. When a run is started or ended on a port the status line says which.

## Only like joins like

A run you draw or drag does not join a port or run of a system that does not fit it. The same system always fits; a sanitary drain and its vent, hot water and its return, and a condensate drain into a drain are one network; a pipe never joins a duct. Starting on a port still takes that port's system. A port or run that does not fit is not snapped to: the tag says why ("Gas port: this run is cold water") and a click there does nothing, so nothing is drawn or joined. The same holds when you drag an end in the 3D view and in {{ui:Connect ports}}. {{ui:Settings}} › {{ui:BimCraft}} › {{ui:Join pipes of different systems}} turns this off. Runs already joined are not changed, and Check connections still lists a mismatch in a model.

## Check the connections

Open {{ui:Build}} and click {{ui:Check connections}}. The list under the bar shows:

| Line | What it means |
|---|---|
| A port is not connected | A piece of equipment has a connection nothing is drawn to |
| Nothing on its end | A run ends in the air. An end marked as an indirect discharge is not listed |
| Marked as an indirect discharge, but something is connected to it | A marked end has something joined to it. See **Mark an indirect discharge** below |
| Joined ports of different sizes | A run of one size meets a port or run of another without a reducer (a pipe's nominal size, a duct's shape and sides) |
| Joined ports of different systems | For example a return duct on a supply diffuser |
| A pipe joined to a duct | Two connections of different kinds meet |
| The material changes here and no change is declared | Two joined drain, vent or storm runs are of different materials and neither end at the joint is marked. See **Declare a change of material** below |
| A change of material is declared at an end where the material does not change | A marked end meets a run of the same material, or nothing |
| Falls less than the design fall | A sanitary or storm drain slopes less than your **Design fall for drains**. See **Check drains against a design fall** below |
| No equipment in its network supplies it | Nothing that a run is joined to, however far along, has an outlet. Drains, storm and vents are not asked this: their water comes from fixtures |
| Fixed to a port of equipment that is not in the model any more | The equipment was deleted; draw the end again or delete the run |
| Loose fittings: n | Elbows, tees and reducers that nothing is joined to: none of their ports is connected and no run end, port or other fitting is within their size. They come with models from other programs, or are left when runs are deleted. Only fittings the file brings are listed, never those of runs drawn here (they are rebuilt with their run), and never valves, caps or manifolds. A model with no port connections at all is judged by what touches only. Click the line to pick and frame them |

Errors come first. Click a line to pick what it names. {{ui:Close}} hides the list. The check reads the model as drawn: it checks connections and sizes, never flows, pressures or balancing.

### Mark an indirect discharge

Some drains are meant to stop short: the pipe ends above a floor drain or a sink and drains through an air gap (an indirect discharge), as a condensate or a relief drain often does. Pick the run: a drain, waste, storm or condensate pipe has {{ui:Indirect discharge}} in Properties, with {{ui:None}}, {{ui:First end}}, {{ui:Second end}} and {{ui:Both ends}} (the same ends {{ui:Slope from}} names). Mark the open end. {{ui:Check connections}} no longer lists it, and under the list you read **Indirect discharge ends** with their number. If something is later connected to a marked end, the list warns about it. The mark is saved in the model, and each change is one undo step. When you split a run, the mark stays with its end. Vents and supply pipes have no such field. Nothing is checked against a plumbing code, and the size of the air gap is not checked.

### Declare a change of material

A drain, waste, vent or storm run that carries on in another material usually needs a coupling made for both. Pick either run: Properties has {{ui:Material change}} with {{ui:None}}, {{ui:First end}}, {{ui:Second end}} and {{ui:Both ends}} (the same ends {{ui:Slope from}} names), and a {{ui:Coupling}} box for a note of up to 80 characters. Mark the end at the joint. The line goes, and under the list you read **Declared material changes** with their number. A change of class within one material (PVC Schedule 40 to Schedule 80) is not a change. Two pipe specs of your own count as two materials. Cast iron is not one of the built-in materials: to draw it, first make a pipe spec for it ({{ui:Pipe specs}}). Supply pipes have neither the field nor the line. The mark and the note are saved in the model. When you split a run, each mark stays with its end. Nothing is checked against a plumbing code.

### Check drains against a design fall

Set {{ui:Design fall for drains (%)}} in the pipe bar, beside the plumbing standard: a number from 0.1 to 20, saved in the model. It is empty until you type one. The check then lists each sanitary and storm drain that falls, but less than this. A drain flatter than the smallest slope for its size is already warned about in its Properties, so it is not listed a second time; level runs and vents are not listed. The Properties of a drain show the fall as drawn, the design fall and the smallest allowed on one line. Empty the box to stop the check.

### Parts with no connector

{{ui:Check connections}} reads the connectors that are there, so it cannot name a part that has none. The check at the top of the route panels does: see [Before you route](topic:route-systems-automatically#before-you-route).

### Remove loose fittings

Click {{ui:Remove loose fittings…}} beside the loose-fittings line (or find it in the search). It shows how many and of which kinds; {{ui:OK}} deletes them all in one step, and one Undo brings them all back. A fitting without ports is judged at its placement point, and fittings nested in assemblies, cable carrier fittings and models with thousands of fittings are not tested yet.
