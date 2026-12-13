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

## Ports one above the other

Two ports of one piece at the same place on the plan but at different heights (a boiler's flow over its return, a radiator's two connections, a basin's tap over its drain) are drawn **fanned apart**: one mark above the other, the higher on top, each joined to its true point by a short tick. Nothing moves in the model: a run started on a mark still starts at the true point and height, and the 3D view still shows them one over the other. With {{ui:Pipe}} or {{ui:Duct}} on, the pointer reaches each mark; the tag at the pointer names the port (name, system, size and height above the level), on the plan and in 3D, for every port, and the mark you are on is ringed. When a run is started or ended on a port the status line says which.

## Only like joins like

A run you draw or drag does not join a port or run of a system that does not fit it. The same system always fits; a sanitary drain and its vent, hot water and its return, and a condensate drain into a drain are one network; a pipe never joins a duct. Starting on a port still takes that port's system. A port or run that does not fit is not snapped to: the tag says why ("Gas port: this run is cold water") and a click there does nothing, so nothing is drawn or joined. The same holds when you drag an end in the 3D view and in {{ui:Connect ports}}. {{ui:Settings}} › {{ui:BimCraft}} › {{ui:Join pipes of different systems}} turns this off. Runs already joined are not changed, and Check connections still lists a mismatch in a model.

## Check the connections

Open {{ui:Build}} and click {{ui:Check connections}}. The list under the bar shows:

| Line | What it means |
|---|---|
| A port is not connected | A piece of equipment has a connection nothing is drawn to |
| Nothing on its end | A run ends in the air |
| Joined ports of different sizes | A run of one size meets a port or run of another without a reducer (a pipe's nominal size, a duct's shape and sides) |
| Joined ports of different systems | For example a return duct on a supply diffuser |
| A pipe joined to a duct | Two connections of different kinds meet |
| No equipment in its network supplies it | Nothing that a run is joined to, however far along, has an outlet. Drains, storm and vents are not asked this: their water comes from fixtures |
| Fixed to a port of equipment that is not in the model any more | The equipment was deleted; draw the end again or delete the run |
| Loose fittings: n | Elbows, tees and reducers that nothing is joined to: none of their ports is connected and no run end, port or other fitting is within their size. They come with models from other programs, or are left when runs are deleted. Only fittings the file brings are listed, never those of runs drawn here (they are rebuilt with their run), and never valves, caps or manifolds. A model with no port connections at all is judged by what touches only. Click the line to pick and frame them |

Errors come first. Click a line to pick what it names. {{ui:Close}} hides the list. The check reads the model as drawn: it checks connections and sizes, never flows, pressures or balancing.

### Remove loose fittings

Click {{ui:Remove loose fittings…}} beside the loose-fittings line (or find it in the search). It shows how many and of which kinds; {{ui:OK}} deletes them all in one step, and one Undo brings them all back. A fitting without ports is judged at its placement point, and fittings nested in assemblies, cable carrier fittings and models with thousands of fittings are not tested yet.
