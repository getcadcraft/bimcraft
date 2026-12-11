---
title: Size pipes and ducts, check cable fill and lighting
summary: Check supply pipe and duct sizes with pressure drop, route cables through cable trays and conduits and see their fill, and compute illuminance in rooms from IES or EULUMDAT files. Defaults are labeled; type the values of the code in force.
section: tasks
order: 37
keywords: gas pipe sizing, fuel gas, gas meter, gas regulator, pressure zone, longest length, natural gas, propane, sizing, pipe sizing, duct sizing, pressure drop, fixture units, demand, hunter, hazen-williams, velocity, friction, equal friction, fan pressure, damper, critical path, cable tray, conduit, fill, cable schedule, ies, ldt, eulumdat, photometry, illuminance, lux, uniformity, lighting calculation, power density, mep, calculations, problems, cfm, gpm, ft/min, ft/s, in. w.g., psi, inch ducts, imperial, units, report
---

## What you'll do

Draw the pipes, ducts, cable trays and conduits as usual, then open the **Calculations** pane. Each tab reads the model, shows a table, and lists what is wrong as Problems in the ⚠ panel. When a size would fix a Problem, **Apply sizes** changes the runs in one undo step.

These are drafting aids. Every default is labeled on screen, and none of them is a code table: type the numbers from the standard you design to, and have the result reviewed by the engineer who answers for it.

## Pipes

1. Pick the **system** key (cold water is `cw`, hot water `hw`).
2. Set the highest velocity and, if you want the pressure checked, the pressure at the source and the least pressure a fixture needs.
3. Pick the **demand curve** (fixture units to flow):
   - **Hunter 1940, curve 1 (flush valves)**: Roy B. Hunter's own published values, from the U.S. National Bureau of Standards report BMS65 (1940, Table 9), which is in the public domain. Where flush tanks predominate it gives a little more than his flush-tank curve: on the safe side.
   - **The table of your code**: type or paste the demand table of the plumbing code in force, one line of fixture units and flow at a time (for example `10, 14.6`), in US gallons per minute or liters per second. Code books' own tables are not built in, because their publishers do not allow them to be copied.
   - **Example curve**: a made-up curve for trying the tool. Do not size real pipes with it.
4. Click {{ui:Check}}.

Each pipe carries the demand of the fixture units below it, read from the curve you picked; the result names the curve it used. Friction is Hazen–Williams, fittings are loss coefficients, and a rise costs 9.8 kPa per meter. A fixture's units come from its kind, or from the number you set with the assistant tool `loads_set`.

## Ducts

Set the system, the friction rate (equal friction) or a velocity, and any coil, filter or silencer loss. Terminals take their airflow from the diffuser or grille: typed in {{ui:Route ducts}} (it is kept on each terminal) or set with `loads_set`. On a supply system the air starts at the fan's or air handler's outlet; on a **return, exhaust or outside-air** system it runs the other way, so the check starts at the fan's or air handler's inlet and the grilles are the terminals. It finds that port by itself and says which one it used. Notes under the result say, in words, anything it had to guess or leave out, such as a grille with no airflow. The table shows velocity and friction per piece, the **fan pressure** at the critical path, and the pressure each other terminal's damper has to take up. Fitting losses use rounded default coefficients, not a fitting database.

## Units in an inch project

In the lab. When the building's {{ui:Units}} are feet and inches (or inches, or decimal feet), the Calculations pane works in inch-project units:

| Quantity | Inch project | Metric project |
|---|---|---|
| Airflow | cfm | L/s |
| Water flow | gpm (US gallons) | L/s |
| Air speed | ft/min | m/s |
| Water speed | ft/s | m/s |
| Duct friction | in. w.g. per 100 ft | Pa/m |
| Coil and filter losses, fan pressure | in. w.g. | Pa |
| Pipe pressure | psi | kPa |
| Duct sizes | inches, such as 14×10 or Ø12 | mm |

You type in the same units: a highest air velocity of `1500` is 1,500 ft/min. Pipe sizes keep the size marks of their table. The Problems say the same units, and a duct size offered by **Apply sizes** steps in inches. Changing the {{ui:Units}} works the last check out again; the result underneath is the same.

Under a pipe or duct result, {{ui:Save the report (CSV)}} saves what you typed and the table, in the project's units.

In an inch project the lighting grid spacing, workplane height and site corners are lengths (`6'`, `1' 6"`; a bare number is in your length unit), the circuit tab's cable lengths are in feet, and the saved cable schedule gives lengths in feet. Lux, W/m², volts, amperes and wire sizes stay as they are, and the cable list's outside diameters and `x,y,z` points stay in millimeters.

## Size gas pipes

In the lab. In the {{ui:Gas}} tab, give the gas pipes of a house or a small commercial kitchen their sizes, and see the pressure left at every appliance, zone by zone.

1. Draw the gas pipe (system Gas, steel) from a **gas meter** (Build, Equipment, Gas meter) to each appliance. An appliance is a piece of equipment with a gas connection, such as a boiler, a range or a heater, or a fixture with a gas connector.
2. Put a pressure regulator on the pipe where the pressure drops: {{ui:Valve}}, kind {{ui:Gas pressure regulator}}, click on the pipe. It starts at 1.75 kPa (7 in. w.c.), a usual low-pressure outlet.
3. Open the {{ui:Gas}} tab. Type each appliance's input (kW, or Btu/h in an inch project) and its least inlet pressure from the nameplate. The list {{ui:Typical values…}} puts a usual starting value on an appliance; it is only a start, and the nameplate replaces it. Type the meter's delivery pressure and each regulator's outlet pressure. These values are kept in the file with the equipment and the pipe.
4. Choose the gas (natural gas, propane, or your own relative density and heating value), the allowance for fittings, and the allowed drop, then choose {{ui:Size gas pipes}}.

A **zone** is everything downstream of the meter or of a regulator, up to the next regulator. For each zone the result lists its starting pressure, the longest run, and the allowed drop, then a table of its pipes (load, flow, length used, size, drop and the pressure at the far end) and a table of the pressure left at each appliance, with a warning when it is under the appliance's least pressure.

### The method

The load on a pipe is the sum of the inputs of the appliances downstream of it. One length is used for every pipe of a zone: the **longest run** from the zone's start to its farthest appliance (or to the next regulator), plus a percentage for fittings (20 % until you change it). Each pipe takes the smallest nominal size of its material, not smaller than NPS 1/2, whose pressure drop over that length is within the zone's allowed drop. The pressure at each appliance is then worked down its real path with the sizes chosen.

The equations are the empirical fuel-gas flow equations published in the open literature (US units: Q in cubic feet an hour, D the inside diameter in inches, L in feet):

- low pressure (the zone starts under 10 kPa, about 1.5 psi): Q = 2313 · D^2.623 · (ΔH / (Cr · L))^0.541, with ΔH in inches of water column;
- higher pressure (10 kPa and over): Q = 2237 · D^2.623 · ((P1² − P2²) / (Cr · L))^0.541, with P1 and P2 absolute pressures in psi.

Cr is 0.6094 for natural gas (relative density 0.60) and 1.2462 for propane (1.52); for another relative density it is interpolated between the two, and the result says so. The flow comes from the input and the heating value: natural gas 37.3 MJ/m³ (about 1,000 Btu/ft³) and propane 93.2 MJ/m³ (about 2,500 Btu/ft³), both editable. The allowed drop in a low-pressure zone is 0.125 kPa (0.5 in. w.c.) until you change it, never more than the zone's pressure less the highest least inlet pressure; in a higher-pressure zone it is a percentage of the zone's starting pressure (10 % until you change it).

The **Apply … sizes** button (the number is how many pipes change) writes the sizes to the pipes in one step: one Undo takes them all back. A pipe that runs through a regulator is one pipe with one size: the largest any of its pieces needs, so draw a separate pipe on each side of a regulator when they should be sized apart. {{ui:Save the report (CSV)}} saves the settings and both tables. {{ui:Color pipes by zone}} paints the pipes of each zone in its own color (the colors are listed with the zones) and {{ui:Clear colors}} takes them off. In the sheet editor the table **Gas pipe sizes** can be placed on a sheet; it follows the settings you last used in the Gas tab.

### Limits

- The sizes are an engineering aid. They come from the equations above, not from a code's printed table, and have not been checked against any code table. The code where you build decides.
- Looped networks are reported and not sized. A pipe not joined to the meter is reported.
- Corrugated stainless tubing, vents and combustion air are not sized. Copper tube is sized from its table of inside diameters; makers' own tubing needs makers' data.
- The gas settings (gas, fittings allowance, allowed drop) are kept for the session; the values typed on the equipment and the regulators are kept in the file.

## Cable trays and conduits

Draw them with the Duct tool: the systems **Cable tray** and **Conduit** are saved as cable carriers, so other programs read them as trays and conduits. In the Cables tab, paste the cable list (tag, outside diameter in mm, count, from, to). `from` and `to` are the tag of a piece of equipment or a point `x,y,z` in millimeters. Cables follow the shortest continuous route through the trays and conduits; each run shows its fill against the limits you type, and the schedule saves as CSV with a length that includes a slack percentage and the ends.

## Lighting

Give each luminaire its IES (LM-63) or EULUMDAT file with the assistant tool `photometry_set`. Type the targets, the grid spacing and workplane height. The result is **direct** illuminance only: no inter-reflection and no shadows, so it is a lower bound in a room.

## Fire sprinklers

The **Fire sprinklers** add-on has its own tab; see its help.
