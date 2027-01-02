---
title: Pipes and ducts
summary: Draw pipe and duct runs on the plan by their center lines; the elbows, tees, reducers and transitions are made for you, the runs belong to systems with connected ports in the IFC file, and they show in plans, schedules and the takeoff.
section: tasks
order: 36
keywords: pipe support, supports, hanger, bracket, floor support, clamp, support spacing, cable tray, cable trays, tray, 45 degrees, diagonal pipe, straight runs, turns, two 45 elbows, double tee, double wye, sanitary cross, cross, back to back, double sanitary tee, double fixture fitting, flexible duct length, radiator valve, trv, lockshield, flexible duct, flex duct, round duct, duct type, pipe, pipes, piping, plumbing, duct, ducts, ductwork, hvac, mep, mechanical, elbow, tee, reducer, transition, fitting, fittings, valve, valves, gate valve, ball valve, globe valve, check valve, riser, slope, drain, sanitary, storm, vent, cold water, hot water, chilled water, heating, gas, fire protection, supply air, return air, exhaust, system, systems, port, ports, connector, connectors, fixture, fixtures, plumbing fixture, basin, sink, toilet, water closet, lavatory, kitchen sink, shower, laundry tub, fixture units, uhc, dfu, size the drains, drain sizing, building drain, branch, ramal, coletor, airflow, cfm, friction, equal friction, sizing, schedule, takeoff, nbr, nbr 5648, nbr 5688, nbr 8160, pvc soldável, esgoto, dn
---

## What you'll do

Draw the pipes and ducts of a building the way you draw walls: click the corners of a run's center line at the height you set. BimCraft makes the fittings, puts each part in its system and connects them, so other programs read the run as one connected system.

## Draw a pipe

1. Turn on {{ui:Draw}}, open {{ui:Build}} and choose {{ui:Pipe}}.
2. In the bar, pick the **system** (cold water, hot water, sanitary drain, gas…). It sets a usual material: copper for water, PVC for drains and vents, steel for heating, chilled water, gas and fire protection. Change the **material**, **class** and **size** if you need to. Sizes and walls come from public standards: steel pipe ASME B36.10M, copper tube ASTM B88, PVC ASTM D1785 and PEX ASTM F876. Brazilian projects can use **PVC water pipe (NBR 5648)**, the solvent-weld PVC for cold water, and **PVC drain pipe (NBR 5688)**, série normal or reforçada, for drains and vents: their sizes are named by DN (DN 25, DN 100). Once you pick one of them, choosing another system keeps to the Brazilian pipes (PVC drain pipe for a sanitary drain after PVC water pipe).
3. Set **At**: the height of the pipe's center line above the level.
4. Click where the pipe starts, then each corner. Double-click, or press {{key:Enter}}, at the last point. {{key:Backspace}} takes back the last corner; {{key:Esc}} drops the run.

The pipe snaps like walls do, and to other runs: start on a pipe's end to carry on from it, or end on a pipe's line to branch off it. A new run takes the height of the pipe it snaps to.

A run started or ended on a piece of equipment's port takes its size and system and stays fixed to it: see [MEP equipment with ports](topic:mep-equipment) and [Connect pipes and ducts to equipment](topic:mep-connections).

**Flow and return.** A heating or chilled water pipe is the flow or the return pipe: set it in the run's {{ui:Properties}}, or leave it for the calculation to work out. A pipe set as the return is drawn dashed on the plan. See [Size heating and chilled water pipes](topic:mep-calculations#size-heating-and-chilled-water-pipes).

## Set the project's plumbing standard

The first list in the pipe bar is the model's **plumbing standard**: **US (IPC, inches)** or **Brazil (ABNT, DN)**. It is saved in the model, so everyone who opens the file starts runs the same way. Under **US**, a new run starts in copper (water) or PVC Schedule 40 (drains), in inches, with the International Plumbing Code slope. Under **Brazil**, cold water starts as PVC soldável DN 25, sanitary and storm drains and vents as PVC esgoto DN 100 with the slope of NBR 8160, and hot water in copper. It also applies to a run started on a fixture's connector or an equipment port. Pipes already drawn keep their material and their own tables; the material list stays open, so you can still draw one Brazilian run in a US model on purpose. A file with no choice behaves as before: a new run follows the material in use.

Beside it, {{ui:Design fall for drains (%)}} takes the slope you want your drains to have; {{ui:Check connections}} lists flatter ones. See [Connect equipment, pipes and ducts](topic:mep-connections).

## Draw a duct

1. Choose {{ui:Duct}}. Pick the system (supply, return, exhaust or outside air) and the shape: round, rectangular or flat oval.
2. Type the width and height (a round duct's width is its diameter), and **At** for the center line's height.
3. To size it from the airflow, type the **Airflow** and the **Friction** rate and click {{ui:Size it}}. The duct is sized by equal friction, the method in the duct design chapter of the ASHRAE Handbook, and rounded up to a stocked size, so the friction comes out at or under the rate you typed. With no rate typed it uses 0.08 in. of water per 100 ft (0.8 Pa/m). A rectangular duct keeps the height you typed and gets a width; BimCraft says so when its sides are more than 4 to 1.
4. Click the corners as for a pipe.

## Flexible duct

In the Duct tool's bar, the Shape list now has **Flexible round** next to Round, Rectangular and Flat oval. Pick it, type the diameter and click the run as for any duct; a run that starts on a diffuser or grille neck takes the neck's size and stays flexible when the neck is round. The turns are smooth sweeps at one diameter of radius, not rigid elbows, and the body is drawn lighter than a rigid duct so you can tell them apart in 3D. Flexible duct has its own roughness (3 mm, fully extended) in the pressure-loss figures and in Size it, so it loses more pressure than the same size in sheet metal. It is listed as Flexible in the duct schedule with its length, and the duct cut list counts each run as one length instead of 1.5 m pieces. In the IFC file it is an IfcDuctSegment of type FLEXIBLESEGMENT.

A flexible duct longer than the model's limit is warned about: pick it and Properties says so, and {{ui:Check connections}} lists it. The limit is {{ui:Longest flexible duct (this model)}} in that run's Properties: 1.5 m (5 ft in a model in inches or feet) until you change it, saved in the model; 0 turns the warning off. The starting number is a limit many specifications use, not a code requirement BimCraft has checked: set the one your code or specification asks for.

## Plumbing fixtures

{{ui:Build}} › {{ui:Place family}} offers five fixtures to start from, each with a drain and a cold-water connector: a **Water closet**, a **Lavatory**, a **Kitchen sink**, a **Shower tray** and a **Laundry tub**. Their front faces you as you place them and their back goes against the wall. Their drains are at the smallest fixture drain of NBR 8160 (DN 100 for the water closet, DN 50 for the kitchen sink, DN 40 for the others); water is DN 20. Change their sizes, or edit them, as any family: see [Families and their sizes](topic:families).

A family says which fixture it is under {{ui:Plumbing fixture}} on the {{ui:Connectors}} tab of the family editor. Its drain is then counted in fixture units: 6 UHC for a water closet, 1 for a lavatory, 3 for a kitchen sink or a laundry tub, 2 for a shower (NBR 8160), or the drainage fixture units of IPC Table 709.1.

## From a fixture's connector

Elements placed from a family with connectors (a basin's drain and tap, an air terminal's neck: see [Edit a family](topic:family-editor)) show their free connectors as points while {{ui:Pipe}} or {{ui:Duct}} is on, and the pointer snaps to them.

- **Start on a connector**: the run takes its system and size (the pipe of the bar's material at or just above the connector's size; a round duct of its diameter). When the connector points down or up, as a drain under a basin does, the run first goes straight down or up to the height in **At**, then on along your clicks.
- **End on a connector**: the run goes down or up onto it and ends there.

The run is connected to the element in the IFC file, so other programs see the fixture as part of its system. An element placed later with a connector on the end of a run is connected to it too. A run moved away from a connector is no longer connected to it.

## The fittings, made for you

| Where | What BimCraft makes |
|---|---|
| A run turns | An elbow. Steel pipe at the long radius of ASME B16.9 (1.5 × the size), other pipe at one outside diameter, round duct at 1.5 diameters, rectangular duct at the side that lies in the turn: its width for a turn in plan, its height for a turn up or down, its width again when a riser turns across its wide side |
| A run ends on another run's line, or inside it | A tee; the other run is split there ({{ui:Join}} in the branch's Properties: Tee, Wye or Fixture fitting). A drain branch set to {{ui:Wye}} (by you or by the automatic routing) that comes in leaning with the flow, at 60 degrees or less to the drain, gets a longer wye body instead. An end that only comes near a run (beside or under it) is not joined to it |
| Two pipe branches end on a third pipe at one point, from opposite sides | One fitting with two arms: a **Double sanitary tee** (drain, waste and vent), a **Double tee** (other pipes), a **Double wye**, or a **Double fixture fitting** when you ask for it |
| A duct branch ends on a rectangular or oval duct from above or below | A **tap** on that face: the stub starts at the face and is sized from the duct's height, and the branch may end anywhere from the center line to the face. The Fittings and valves schedule lists "Tap, top" or "Tap, bottom" on its own line, and the plan draws the branch's outline on the duct with a thin cross for a branch below and a dot for one above (in the lab build, 0.16) |
| Two runs meet end to end at different sizes | A reducer (pipes) or a transition (ducts); the straight piece is shortened by its length. At a corner: an elbow of the first size, then the reducer on the run it turns into |
| Two runs of one size meet end to end at an angle | An elbow |

When you change, move or delete a run, every fitting on that level is made again. If a leg is too short for the fittings at its ends, BimCraft says so and changes nothing. The message names the leg, the fittings (tees, elbows, reducers, valves) and how much room they need, and the plan marks the leg and each of those fittings in red: move a corner or a tee further away.

To get one, draw the through pipe (a drain stack, for example), then draw a branch from each side that ends on it at the same height; the fitting appears by itself and {{ui:Fittings and valves}} in the {{ui:Schedules}} panel counts it on its own line.

A double fitting is made when two pipe branches meet the pipe within 5 mm of one point along it, from opposite sides: two sinks back to back on a wall, for example. It is one element in the model, the schedules, the spool sheet, the IFC file and the piping file (a CROSS), and the size reads pipe × branch × branch. It is a **Double wye** only when both branches are set to {{ui:Wye}} (by you or by the drain routing) and both lean with the flow; with one square branch it is a square double tee. There is no size table for double fittings: each arm takes the single tee's size for its branch. Whether a double fitting is allowed where you put it is not checked. For two separate tees instead, move one branch further along the pipe by more than the fitting's length. Two branches on the same side, or three at one point, do not make a double fitting. Ducts have none.

### Double fixture fitting

A **Double fixture fitting** is a part of its own for two fixtures back to back on one stack: each inlet leaves the branch square and turns down into the barrel on a sweep, and the barrel is longer below the inlets than above (in the lab build, 0.17).

1. Draw the stack, then a branch from each side that ends on it at the same height. You get a double sanitary tee.
2. Select a pipe of the first branch. In {{ui:Properties}}, set {{ui:Join}} to {{ui:Fixture fitting}}. The list is shown on a pipe run that ends on another pipe.
3. Do the same on the second branch. The double sanitary tee becomes a **Double fixture fitting** in 3D, on the plan, in Properties, in the {{ui:Fittings and valves}} schedule and the takeoff, and in the spool list.

It is made only when **both** branches ask for it, on a drain, waste or vent system, on a pipe within 20 degrees of vertical. Otherwise the fitting stays a double sanitary tee (or double tee) and Properties says why. To go back, set {{ui:Join}} on either branch to {{ui:Tee}}. The automatic drain routing never chooses it for you.

Its sizes are our rule, not a maker's table: the inlet sweep radius is 1 × the branch diameter (never more than the arm's own length), the length above the inlets and along the arms is the double tee's (from your pipe spec's fittings table when it has the row), and below the inlets the barrel is longer by the sweep radius. So the pipe below is cut shorter by that much. The choice is the designer's: BimCraft does not check what your plumbing code asks for. It is kept in the IFC file and the piping file. A piping file does not record the system, so when you read one back, the pipes joined by a fixture fitting come in as sanitary drain.

:::note
The fittings and valves are generic: drawn from the pipe or duct size, not from a maker's catalog. Socket, press and grooved fittings, valve bodies and equipment have makers' own sizes; check them with your supplier before you order.
:::

## Risers

While drawing, type a new height in **At** and press {{key:Enter}}: the run goes straight up or down at the last corner, with an elbow at each end. A riser can go up into the level above. Each level shows the parts of a run its view range reaches, with **UP** or **DN** at the riser.

A duct branch that rises or falls to meet a rectangular or oval duct is a tap on its top or bottom face, not a tee: draw the branch to the duct, type the height in **At** so its last leg is vertical, and end it on the duct. Round ducts and pipes keep their tees, and there are no shaped taps (in the lab build, 0.16).

For a typical floor, pick the runs on one level and use [Copy to levels](topic:copy-paste#copy-to-levels): the runs, their fittings and valves are made again on each level you tick (in the lab build, 0.16).

To put a copy of one run somewhere else, click the run's name in the {{ui:Model tree}} and use [Copy and Paste](topic:edit-elements). The copy is a run of its own with the same name, size, fittings and valves. Its ends are free, and it has no instruments and no line number; a run you cut keeps them when you paste it. Pieces picked in the plan or in 3D paste as loose pieces.

## Slopes

Sanitary and storm drains start at the smallest slope the International Plumbing Code allows for their size: 1/4 in. per foot up to 2-1/2 in., 1/8 in. per foot from 3 to 6 in., 1/16 in. per foot from 8 in. Brazilian PVC drain pipe starts at the slope of NBR 8160: 2 % up to DN 75, 1 % from DN 100. Type another slope in the bar or in Properties: `1/4"/ft`, `2 %` or `1:50`. The run falls from its first point, so draw drains in the direction they flow. The plan shows the fall and an arrow. Properties warns when a drain is flatter than the code's minimum.

Any run can fall, not only drains: a pipe, a duct or a cable tray. A run falls from its first end along its horizontal length, and the plan shows the fall and an arrow on every sloped run. In Properties:

- **Slope**: type a ratio (1:50), a percent (2 %) or a fall per length (1/4"/ft). A new run is level unless it is a drain.
- **Height of the first end** and **Height of the second end**: type the two heights and the slope is worked out from them. The second end cannot be higher than the first.
- **Slope from**: the end that keeps its height when you change the slope: the first end, the second end or the middle.

Schedules and takeoff measure a sloped run along its slope. A rectangular duct stays upright.

### Joined runs follow a change of slope

When you change the **Slope** or an end height of a run, the runs joined at the end that moves go with it, up or down as a whole, and each keeps its own slope. A branch that ends on the run's middle (a tee) follows the run's new height there, and the runs joined to those go too. The fittings are made again. It is one undo step.

A run end that is fixed to a connector of equipment cannot move. When the change would have to move it, BimCraft says which equipment and which connector, and nothing changes. Let the fall start at that end (**Slope from** the first or second end) or move the equipment first.

An assistant can do the same: it sets the slope or the end heights of a run and runs **Slope again from the outlet** with the same refusals. In the IFC file the axis of a sloped duct or tray runs along its slope, and their lengths are the lengths along it.

### Slope again from the outlet

After a drainage layout has been edited, **Slope again from the outlet** in a sanitary drain's Properties puts every sanitary drain back on a fall, working from the outlet upward. The outlet keeps its height; each run falls at its present slope or the minimum for its size, whichever is larger, and each branch joins the main at the main's height there. Tick **Use the minimum everywhere** to set exactly the minimum. When the system has more than one outlet, BimCraft asks for the outlet. It is worked out on a copy first: if a run would end above the fixture it serves, nothing changes and each run is listed with the height it needs and the height there is. It is one undo step. Nothing here claims that a design meets a code.

## Size the drains by fixture units

Pick a sanitary drain: **Fixture units** in Properties says how many it carries and the smallest size they need. Every plumbing fixture whose drain connector is on the run counts, and so does every drain that flows into it: draw drains in the direction they flow, each ending on the drain it flows into.

- Drains in Brazilian PVC drain pipe count **UHC** and follow NBR 8160; the others count **DFU** and follow the International Plumbing Code.
- **Drain**: a **Branch** is sized from the code's table for fixture branches; a **Building drain** from its table by slope, so its **Slope** matters.
- A drain is never smaller than the fixture drains it serves (a water closet needs DN 100, or 3 in.), nor than a drain flowing into it. Under NBR 8160 a building drain is DN 100 at least.

{{ui:Size the drains}} makes every sanitary drain of the model that is too small for its fixture units the size it needs, as one step you can undo. A drain drawn bigger than it needs is left as it is. When a drain carries more than the largest size of its pipe can at its slope, BimCraft says so: give it a steeper slope or another pipe.

:::note
The tables are those of horizontal drains. Stacks, vents and storm drains are not sized here: check them, and the whole design, against the code that applies to the project.
:::

## Valves

1. Choose {{ui:Valve}} and the kind: gate, ball, globe or check, or for a radiator the thermostatic radiator valve (TRV) or the lockshield valve.
2. Click on a pipe where it goes. The pipe is cut round it and the valve is connected to both sides.

Properties of the run lists its valves, each with {{ui:Remove}}.

**Slide a valve along its pipe** (in the lab build). Pick the run, then type {{ui:Distance from first end}} in Properties, or in the 3D view drag the small square under the valve (beside it on a riser). The pipe on one side gets shorter and on the other longer, and both stay connected; one {{ui:Undo}} puts it back. A place with no room for it (an elbow, a tee, another part) is refused. Dampers and other parts on a run move the same way. Assistants and scripts do it with `mep_inline_list`, `mep_inline_add` and `mep_inline_change`.

A pump, a fan or another unit with two connections in line also cuts a run: see [MEP equipment with ports](topic:mep-equipment).

A gas pipe can carry a **gas pressure regulator** (kind {{ui:Gas pressure regulator}}); its outlet pressure is typed in the Gas tab of the Calculations pane. Equipment with a gas connection (a boiler, a range, a heater, or the {{ui:Gas meter}}) takes its gas input, least inlet pressure or delivery pressure there too. See [Size pipes and ducts, check cable fill and lighting](topic:mep-calculations).

More valve kinds, a strainer, dampers on ducts, your own pipe specs and manufacturers' families: see [Pipe specs, valves, dampers and manufacturers' families](topic:pipe-specs).

## Draw and edit in the 3D view

You do not need the plan. Open the 3D view (or {{ui:Split}}), choose {{ui:Pipe}} or {{ui:Duct}} and draw on the model itself. The run you make is the same run the plan tool makes: the same fittings, system, connected ports, schedules and file.

**Draw**

1. Free ports and connectors show as small marks. Move the pointer near one: it snaps to it (a tag at the pointer says **Port** and the height), whatever its height.
2. Click a port: the run starts there with the port's size and system, and stays fixed to it.
3. Click again for each corner. A corner lies on a horizontal plane at the run's height: a dashed square on that plane and a dashed line down to the floor show where it is, and the tag reads the height.
4. To go up or down press {{key:V}} (or the {{ui:Vertical}} button): the next leg is vertical and the pointer sets its height. The height snaps to a port, a level or another run; click to set it, or type a height in the **At** box and press {{key:Enter}}.
5. Click a port that is higher or lower than the run: the run ends on it and the vertical leg is added for you. The pointer also snaps to the end of another run (the run carries on) and to its center line (a branch with a tee).
6. {{key:Backspace}} takes back the last corner, {{key:Enter}} or a double click ends the run, {{key:Esc}} drops it.

**Edit**

Pick a run in the 3D view. Grips appear:

- a **square at each corner and end**: drag it in the horizontal plane. Hold {{key:V}} while you drag to move it up or down instead. It snaps as above;
- a **small square above each corner**: drag it up or down (the height only);
- a **grip in the middle of each leg**: slide the leg sideways. The legs on either side only get longer or shorter, so they stay square to it.

The fittings are made again as you let go, and a whole drag is one {{ui:Undo}}. An end that is fixed to a port stays fixed; drag it off the port and the status line says it was let go. Drag it onto a port and it is fixed there.

**Connect two ports**

Press {{key:C}} (or {{ui:Connect ports}}), click a free port, then the port to join it to. BimCraft proposes a square route between them: out along each port's direction, around the equipment and the walls, with vertical legs where it has to climb. It is drawn dashed: {{key:Enter}} draws it, {{key:Esc}} refuses it. Once drawn, edit it with the grips. If no route is found the status line says why. A pipe system set to run [also at 45 degrees](topic:pipes-and-ducts#straight-runs-and-turns-of-a-pipe-system) gets diagonal corners where there is room (in the lab build, 0.16).

When more than one valid route exists, BimCraft draws every one as a faint transparent tube, the one {{key:Enter}} will draw in green, and lists them in a small panel: the shortest, the one with the fewest elbows, the lowest pressure loss, the one that keeps clear of the other pipes and ducts, and the one easiest to reach (inside 300 to 2,500 mm above the floor). Each row says its length, elbows, pressure loss (water at 1 L/s, friction and elbows), clashes with other runs and the share inside reach. Click a row, or press {{key:1}} to {{key:5}} or {{key:Tab}}, to switch; {{key:Enter}} draws the green one in one undo step, {{key:Esc}} refuses all of them. The pressure loss is a drafting aid for comparing routes, not a pump selection.

### Fittings and parallel runs

{{ui:Fittings}} (pipe tool) opens a panel with the fittings that fit the pipe in the tool bar and the joint you choose: long and short radius 90 degree elbows, 45 degree elbows, tees, reducers and flanges, only the combinations that exist (a short radius elbow is for butt-welded steel from 1-1/2 in; threaded and socket-welded steel stop at 2 in; a branch is never larger than its run), each with its center-to-end length, and the least straight piece between two fittings. The dimensions are typed from ASME B16.9 and B16.5 class 150 and are marked not yet checked against a copy of the standard. With a steel run picked, **Draw the picked run's elbows, tees and reducers at these lengths** redraws that run's tees at the B16.9 center to end and its reducers at the B16.9 length (elbows are long radius already); {{ui:Fittings and valves}} then says they are catalogue lengths. A run whose pipe spec has its own fittings table keeps the table's lengths, and where a leg is too short for the catalogue's the run is sized from the pipe again.

With a wall or beam picked, **Follow a wall or beam** draws a run along it at a clear gap, on the side and height you choose.

Under **Drag onto a pipe**, drag a valve onto a pipe in 3D or on the plan: it goes in there and the pipe is split. Drag **Branch (tee)** onto a pipe to start a run from that point; click where it ends and press Enter, and the tee is made.

With a pipe run picked, the same panel draws a parallel run beside it: type the center-to-center spacing (the default is half of both outside sizes, the insulation and 50 mm), choose the side and, if you like, a height difference. One undo step takes it away.

## Cable trays

A cable tray is the open support that carries electrical cables. Draw it with {{ui:Cable tray}}, next to {{ui:Duct}} under {{ui:Build}} (typed: `TRAY`). It is the Duct tool set to the system **Cable tray** with a tray's size, so everything a run does here works for a tray: corners with their fittings, risers, slopes, grips and schedules.

**Draw in the plan.** Turn on {{ui:Draw}}, choose {{ui:Cable tray}}, click the corners of the center line, then double-click or press {{key:Enter}}.

**Draw in the 3D view.** Choose {{ui:Cable tray}} and click on the model itself. Each click is a corner at the run's height; press {{key:V}} to make the next leg go up or down. Pick a finished tray in the 3D view to drag its grips, as in [Draw and edit in the 3D view](topic:pipes-and-ducts#draw-and-edit-in-the-3d-view).

**Size.** A tray starts 300 mm wide and 60 mm high. Change **Width** and **Height** in the tool options; {{ui:Cable tray}} keeps your size until you reload the page. The height above the level is the same setting as for ducts. Press {{ui:Duct}} to go back to the air system and size you had.

**Slopes.** A new tray is level. In Properties, type a **Slope** or the heights of the two ends (see [Slopes](topic:pipes-and-ducts#slopes)).

**In the IFC file** a straight piece is a cable carrier segment of type cable tray (`IfcCableCarrierSegment`, CABLETRAYSEGMENT) and a corner is a cable carrier fitting. An IFC2X3 file has no such classes, so the pieces are flow segments and flow fittings.

A tray is drawn as a closed rectangular section; an open-top or ladder shape is not drawn. To see how full each tray is, use the **Cables** tab of [the calculations](topic:mep-calculations). The cable trays of structured cabling (the Systems cabling add-on) are another kind: they belong to that add-on and are not drawn with this button.

## Change a run

Pick any part of a run, in the plan or the 3D view (a drain pipe whose end stops above a floor drain can be marked there with {{ui:Indirect discharge}}: see [Check the connections](topic:mep-connections)). In Properties:

- **System**, **Material**, **Class** and **Size** (pipes), or **Shape**, **Width**, **Height** (ducts).
- **Height above the level** moves the whole run up or down.
- **Insulation**: its thickness, kept for the clearance check and the openings list (nothing is drawn for it): see [Check pipes and ducts against the structure](topic:mep-against-structure).
- Steel, copper and PVC pipe: **Cut into spools**: see [Pipe spools and spool sheets](topic:pipe-spools).
- **Slope** (pipes).
- **Material change** and **Coupling** (drain, vent and storm pipes): where a change to another pipe material is meant.
- **Flow** with {{ui:Size it}}: for water, the smallest size that keeps the water at 8 ft/s (2.4 m/s), or 5 ft/s (1.5 m/s) for hot water; at 3 m/s for the Brazilian PVC water pipe (NBR 5626). For ducts, the velocity and friction rate of the duct as drawn. Sanitary drains are sized by their fixture units instead: see **Size the drains by fixture units** below.

Each change is one step of {{ui:Undo}}. {{key:Delete}} removes the whole run.

## Supports along a pipe run

Pick a pipe run. Under **Supports** in Properties, type:

- **Support spacing**: the furthest one support may be from the next, along the pipe. It starts empty: take it from the code or the pipe maker's data you work to.
- **From ends and bends**: how far in from each end of a straight leg a support goes, so there is one near each end of the run and on each side of a bend. It starts empty too.
- **Reach to a surface**: the furthest a support may stretch, measured from the outside of the pipe or its insulation. Change it if 1 m (3 ft) is not right for you.

Then click {{ui:Place supports}}. Each support goes to the nearest surface within reach: a **pipe bracket** square off a wall, a **pipe hanger** up to a ceiling, slab or roof, or a **floor support** down to a slab or roof. A riser takes brackets only. No support is put on a valve or a fitting, so the pipe on each side of one may be further apart than your spacing where there is no straight pipe between. Where nothing is within reach, or the pipe is inside a wall or floor or cuts into one, no support is made and Properties lists the distances along the run.

**After a change.** Supports do not follow the run or the building by themselves. When the run has changed, Properties says so; when only the building has, it does not. Click {{ui:Work out again}}, or the button below it to do every run that has supports. Supports that are still needed keep their element, number and any properties you added, and take their new place. One you moved by hand goes back to its worked-out place, one you deleted is made again, and those no longer needed are deleted. A [pinned](topic:move-align-distribute#pin-and-unpin) support stops a change that would move or delete it.

Each of these is one step of {{ui:Undo}}, and so is {{ui:Remove supports}}. Deleting a run takes its supports with it. When a run is split, or a pump or a reducer is put in it, each part keeps the supports along it. A run copied to another level does not take them along, and one moved there leaves them where they were until you click {{ui:Work out again}}.

**Schedule, takeoff and IFC.** The {{ui:Schedules}} panel counts them under **Pipe supports** (by system, kind and pipe size) and the takeoff counts the same ones. The IFC file holds each as an IfcDiscreteAccessory with its own property set, CadCraft_BimRunSupport.

BimCraft only reads, changes and deletes the supports it placed itself. Supports from an add-on or another program, and copies you paste, are ordinary elements: they are not counted here and stay as they are.

:::note
The supports are schematic: a clamp, a rod or arm and a plate. No load or span is worked out and no standard's or maker's table is used. Whether a wall or ceiling can carry the pipe is for you to check. Only the walls, floors, roofs and ceilings of the open model are used (not those of a linked model), also those marked to be demolished; one in a [design option](topic:design-options) that is not in force is left out. Beams, columns and other services in the way of a rod are not checked.
:::

## Straight runs and turns of a pipe system

In the lab build, 0.16. Open the Systems browser ({{ui:Systems}}). A pipe system's row has two lists:

- **Straight runs:** Along the grid only, or Also at 45 degrees.
- **Turns:** One 90 degree elbow, or Two 45 degree elbows.

A change moves no pipe by itself. The next [automatic route](topic:route-systems-automatically#runs-at-45-degrees-and-how-turns-are-made), {{ui:Connect ports}} or route alternative uses it. The choices are saved in the model, each change is one {{ui:Undo}} step, and an IFC file carries them on the system (properties AllowedDirections and Turn). Ducts have no such choices.

A pipe you draw by hand may run at any angle. When a level leg is more than 1 degree off its system's directions, the **Fittings** panel of the pipe tool lists it under **Fittings check** as "direction not allowed for this system". Nothing is refused. A rising or sloped leg is judged as seen in plan, and the leaning arm of a drain wye is not listed.

## Plans

- Pipes smaller than 150 mm (about 6 in.) are drawn as one line on their center line, larger pipes and all ducts as two lines at their width.
- Each system has its own color; the plan PDF prints them in black.
- Each run is labeled with its size and system (for example `2" CW` or `16×10 SA`).
- Put a mark on a run with {{ui:Tag door, window or wall}}, or mark every run and air terminal at once with {{ui:Tag all untagged}}: see [Tag elements and schedule by tag](topic:tags-and-schedules).
- A plan's view range decides which runs it shows, and {{ui:Shown in this plan}} can leave out **Pipes** or **Ducts**: see [Views, view ranges and your own sheets](topic:views-and-sheets).

## Schedules and the takeoff

The {{ui:Schedules}} panel adds **Pipes** (by system, material and size, with their lengths), **Ducts** (by system, shape and size, with lengths and the outside surface area), **Fittings and valves** (by kind and size, counted) and **Pipe supports**. Click a row to pick what it lists; {{ui:Download CSV}} downloads it.

{{ui:Takeoff}} takes the runs along to TakeoffCraft: pipe and duct by size as runs drawn on the plan (sloped drains measured along their slope), fittings and valves counted where they are: see [Send the model's quantities to TakeoffCraft](topic:takeoff). Risers are left out of that sheet, because a plan cannot measure them; the Pipes schedule has their length.

## In the IFC file

Each run is an assembly holding its parts: pipe and duct segments, fittings and valves, each with its type, material, a color for its system and its ports. Touching ports are connected, and every part belongs to its distribution system (IFC2X3 files get the same as flow segments, fittings and controllers in a system). Other programs that read IFC systems see one connected run per system. The run's own definition is kept with it, so BimCraft makes it again the same way when you change it.

To list every system with its source, runs and what it serves, and to select, isolate, rename or recolor one, use the Systems browser: see [Systems browser](topic:systems-browser).

## Fresh air for each room

To see what each room needs against what its air terminals supply, and the air speed in every duct, use the Ventilation tab: see [Ventilation need for each room](topic:ventilation-need).
