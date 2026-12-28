---
title: Size pipes and ducts, check cable fill and lighting
summary: Check supply pipe and duct sizes with pressure drop, route cables through cable trays and conduits and see their fill, and compute illuminance in rooms from IES or EULUMDAT files. Defaults are labeled; type the values of the code in force.
section: tasks
order: 37
keywords: gas pipe sizing, fuel gas, gas meter, gas regulator, pressure zone, longest length, natural gas, propane, sizing, pipe sizing, duct sizing, pressure drop, fixture units, demand, hunter, hazen-williams, velocity, friction, equal friction, fan pressure, damper, volume damper, fire damper, pressure loss, loss coefficient, scheduled airflow, terminal box, air handler airflow, critical path, cable tray, conduit, fill, cable schedule, cable path, show path, cable bends, cable_path_get, ies, ldt, eulumdat, photometry, illuminance, lux, uniformity, lighting calculation, power density, mep, calculations, problems, cfm, gpm, ft/min, ft/s, in. w.g., psi, inch ducts, imperial, units, report, fan curve, fan working point, compare fans, system curve, specific fan power, balancing table, damper, duct heat loss, duct insulation, heat gain, missing inputs, what is missing, missing airflow, missing fixture units, results held back, equipment weights, operating weight, dry weight, fill weight, curb weight, base weight, rooftop equipment, unit weight, weight list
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

## Size heating and chilled water pipes

Open the MEP calculations, {{ui:Pipes}}, and unfold {{ui:Heating and chilled water}}. It works on the pipe runs of the systems {{ui:Heating water}} (`hhw`) and {{ui:Chilled water}} (`chw`).

1. Draw a flow and a return pipe from the boiler or chiller to every radiator, fan coil or unit, meeting their water connections. A pump or manifold in the line joins the two sides of it. Pipes drawn from a CadCraft drawing tagged HF and HR, or CHF and CHR, already know which is which.
2. Set the flow and return temperatures (70 and 50 °C for heating, 6 and 12 °C for chilled water to start with), the velocity limits (1.0 m/s up to DN50, 1.5 m/s above), the pressure drop limit (300 Pa/m) and the pump head margin (10 %).
3. Click {{ui:Calculate}}.

**Which pipe is flow and which return.** A run can be set in its {{ui:Properties}}. A run with nothing set is worked out: what is reached from the source's outlet or a unit's inlet is flow, from the source's inlet or a unit's outlet return. A run reached from both sides, or from neither, is listed with buttons to set it. A pipe set as Return (by hand, from a CadCraft drawing, or by {{ui:Apply sizes}}, which also writes the worked-out legs) is drawn dashed on the plan and in a lighter shade in 3D.

**Outputs.** Each radiator, convector, fan coil or air handler takes the output typed in its {{ui:Properties}}. With nothing typed it takes its room's design load from [Heating and cooling loads](topic:heating-and-cooling-loads), less what is typed on other units in that room, in equal parts. A unit in the ceiling over a room counts as in it. Underfloor loops take their room's load, and their manifold carries the sum. A boiler's output can be typed too; chillers and heat pumps have their capacity. A source that gives less than the units need is noted.

**The result.** Every pipe gets a flow (output ÷ specific heat × density × temperature difference, with water at the mean temperature) and the smallest size of its pipe table that keeps both limits. A run has one size, the largest any part of it needs. Each circuit's pressure drop is the flow pipes, the unit and its valve, the return pipes and the source. The largest is the **index run**; the pump duty is the total flow at that pressure plus the margin, and every other circuit shows the pressure to throttle at its valve. Click a circuit to pick its pipes in the model. {{ui:Apply sizes}} changes the pipes in one step that one Undo takes back; {{ui:Save as CSV}} keeps the tables. The pipe schedule shows each pipe's leg and flow, the equipment schedule the outputs.

**The method and its limits.** Friction is Darcy–Weisbach with the Colebrook factor, with the roughness of the pipe specification, or 0.045 mm for steel and 0.0015 mm for copper when it gives none; fittings are loss coefficients. Water properties are published values for pure water from 0 to 100 °C (no glycol). Default pressure drops, which you can type over on each piece, are 2 kPa for a radiator plus 5 kPa for its valve, 20 kPa for a fan coil or coil and 20 kPa for the boiler or chiller. A ring (a ring main, or a loop in a leg) is reported with the pipes named and is not sized. The smallest sizes of a table can be very small; check them against what you can buy and join.

Designer is responsible for confirming values.

## Ducts

Set the system, the friction rate (equal friction) or a velocity, and any coil, filter or silencer loss. Terminals take their airflow from the diffuser or grille: typed in {{ui:Route ducts}} (it is kept on each terminal) or set with `loads_set`. On a supply system the air starts at the fan's or air handler's outlet; on a **return, exhaust or outside-air** system it runs the other way, so the check starts at the fan's or air handler's inlet and the grilles are the terminals. It finds that port by itself and says which one it used. Notes under the result say, in words, anything it had to guess or leave out, such as a grille with no airflow. The table shows velocity and friction per piece and the **fan pressure** at the critical path; the balancing table gives the pressure each other terminal's damper has to take up. Fitting losses use rounded default coefficients, not a fitting database.

### Dampers and other parts in a duct

In the lab. A {{ui:Volume damper}}, a {{ui:Fire damper}} or a manufacturer's family on a duct run adds its own pressure loss to every path through it, at the velocity of that run at its design airflow. The loss is a coefficient times the velocity pressure: a fully open volume damper counts 0.2 and a fully open fire damper 0.15, rounded typical values after published handbook figures (ASHRAE Handbook, Fundamentals, the Duct Design chapter). Pick the duct run and, under the part in {{ui:Properties}}, type a {{ui:Loss coefficient}} of your own, or {{ui:or pressure loss (Pa)}} (in. w.g. in an inch model); a typed pressure wins and is marked "typed". A manufacturer's family has no usual value: it counts nothing until you type one, and {{ui:Missing inputs}} lists it. When a part is on the critical path, a list under the table shows what makes up the fan pressure: duct friction, fittings, each part by name, your coil and filter loss, and the total.

A diffuser or grille can take its own {{ui:Pressure at the terminal (Pa)}} in its {{ui:Properties}}. It replaces the fan fold's one typed value for that terminal only; the others keep it. With any terminal's own pressure typed, the fan pressure includes the pressure of the terminal on the critical path.

### Units and their terminals

In the lab. Give an air handler, a fan or a terminal box its {{ui:Scheduled airflow (L/s)}} (cfm in an inch model) in its {{ui:Properties}}. The duct check then adds up the airflow of the diffusers and grilles joined to it along its supply runs, and on a second line those on its return or exhaust runs, and shows the total as a percent of the scheduled airflow. A difference beyond {{ui:Unit airflow: warn beyond (%)}} (5 to start, 1 to 25) is a warning, short or over; within it the two read as equal. A terminal box with diffusers of its own is compared the same way and counts as one consumer of its air handler. A unit with no scheduled airflow is listed once, here and in {{ui:Missing inputs}}. The comparison is only of the typed airflows: it says nothing about leakage, diversity or whether a system is balanced. The warn-beyond limit is kept for the session; the loss values, terminal pressures and scheduled airflows you type are kept in the file.

### The fan's working point

In the lab. After {{ui:Check}}, open the fold {{ui:Fan working point}} under the duct table. Type the fan's curve the way its maker prints it, one point a line: the airflow, then the total pressure (for example `400, 300`), in the units of your project. Either type three or more points, or one point and the shut-off pressure (the pressure at no airflow). Add the fan's total efficiency if you want its shaft power, then choose {{ui:Work out the working point}}.

You get the airflow and pressure where the fan meets the duct system, as a percent of the design airflow, the shaft power and the specific fan power (shaft power per unit of airflow), and a small chart of both curves with the point marked. The result says so when the fan cannot reach the system, when the system needs more air than your curve covers, and when the point lies left of the top of the curve, where many fans run unstably. A working point more than 10 percent over or under the design airflow is a Problem. The curve is kept in the file with the air handler or fan at the start of the system (with the project when there is none), as one undo step.

How it is read, and from what:

- **One point and the shut-off pressure:** pressure falls with the square of the airflow, through your point and the shut-off pressure, ending where the pressure reaches zero. The square-law shape is the usual first model of a fan's working range (ASHRAE Handbook, HVAC Systems and Equipment, the Fans chapter).
- **Three points:** the parabola through them.
- **Four or more points:** a smooth curve through your points that never overshoots them (the shape-preserving cubic of Fritsch and Carlson, SIAM Journal on Numerical Analysis, 1980), so a dip you type stays a dip. Nothing is drawn beyond your last point.
- **The duct system's curve:** pressure grows with the square of the airflow, through the one point the calculation gives: the design airflow and the fan pressure the critical path needs, with your coil and filter losses (ASHRAE Handbook, Fundamentals, the Duct Design chapter; the Fans chapter for the system curve). Friction in real ducts grows a little slower than the square, so this is the usual simplification.
- **Power:** shaft power is airflow times total pressure divided by the total efficiency you type. Specific fan power is that power over the airflow, the quantity European ventilation standards (EN 16798-3) call SFP.

Not modeled: fan speed changes and the fan laws, parallel or series fans, leakage, stack effect, and a fan's curve changing with air density. Nothing is chosen from makers' catalogs: you type the curve.

### Compare fans

In the lab. Under {{ui:Fan working point}} is the fold {{ui:Compare fans}}: type up to six fans from their makers' sheets (a name, the curve one point a line, the shut-off pressure and the efficiency, the same boxes as the fan above) and read them side by side. Choose {{ui:Add a fan}}, or {{ui:Copy the system's fan here}} to start from the fan you typed above, then {{ui:Compare}}.

Every fan is read against the same duct system curve, through the design airflow and the pressure the duct system needs, so the airflow, pressure, percent of design, shaft power and specific fan power in a row are what that fan would give on its own in the Fan working point fold. A row says when the fan is short of the design airflow, is left of the top of its curve, does not meet the duct system (its curve lies under the system's), or when its curve cannot be read. The best fan is the one that meets the system, is not left of its peak and reaches the design airflow with the least to spare; it is marked in the table. When no fan reaches the design airflow, the fold says so. The column headings sort the table. The chart draws every curve, each with its own dash pattern and its name in the legend, and the duct system's curve.

{{ui:Use this fan}} on a row copies that fan into the system's fan and saves it (one undo step brings the old one back); the fan stays in your list. {{ui:Save these fans}} keeps the list with the system, in the file, so it is there when you open the model again; a model saved before has an empty list. Nothing is built in: every curve is typed. What is not modeled above is not modeled here either.

### The balancing table

In the lab. The fold {{ui:Balancing table}} lists every terminal from the **index run** outward. The index run is the terminal that needs the most pressure; its damper stays open. For the others the table gives the design airflow, the pressure lost from the fan to the terminal, the pressure its damper has to take up (the index run's loss minus its own), and, to show how far an unbalanced system is off, the airflow it would get with every damper open and the percent of its design airflow. When volume dampers are on the runs, one more column shows what the open dampers on each path lose by themselves; that loss is already in the path, so it is not part of what the damper has to take up.

The open-damper airflows treat every piece as a square-law resistance fitted at its design point. Parallel branches share the pressure at their junction and series pieces add (ASHRAE Handbook, Fundamentals, the Duct Design chapter, duct system analysis). When you have typed a fan curve, the whole system settles where that curve meets the open system and the table says so; without one, the fan is taken to deliver the design total airflow, and the table says that too. Terminals are free outlets unless you type the pressure a terminal takes at its design airflow in the fan fold. {{ui:Save the report (CSV)}} saves this table, the working point and the heat results with the duct table.

Not modeled: a damper's curve against its position (a part counts as fully open, or with the value you type), terminals whose flow changes with room pressure, and return or exhaust fans in series with the supply fan.

### Heat lost or gained along the ducts

In the lab. The fold {{ui:Heat along the ducts}} takes the air temperature entering the system and the temperature around the ducts (both typed, never assumed), the insulation (thickness and conductivity; 0 thickness is a bare sheet-metal duct) and, for any single run, its own insulation, conductivity or surroundings. Choose {{ui:Work out the heat}}. It shows, for each run, the heat lost (+) or gained (-) and the temperature the air leaves at, the total, and the air temperature at each terminal with its difference from the entering air. A terminal whose air arrives further off than your limit (3 K unless you type another) is a Problem. On a return or exhaust system the air enters at the grilles, mixes where the branches meet, and the fold reports the temperature at the fan.

The method is the steady-state one for a duct in still surroundings. The resistance of a metre of duct is the inside film, the insulation and the outside film in series: `1/(hi π Di) + ln(Do/Di)/(2 π k) + 1/(ho π Do)` (ASHRAE Handbook, Fundamentals, the Heat Transfer chapter; the same derivation is in F. P. Incropera and others, Fundamentals of Heat and Mass Transfer, the composite cylinder). The air then follows an exponential law along a run of length L: `T = Ta + (T0 − Ta) · exp(−L / (R′ · m · cp))`, where m is the mass flow and cp the specific heat of the air (1006 J per kg per K). A rectangular or oval duct is treated as a round one of the same perimeter. The sheet-metal wall is neglected.

Labeled defaults, all replaceable on screen:

- **Film outside the duct:** 8.3 W per m² per K, the usual combined film of still indoor air (ASHRAE Handbook, Fundamentals, Thermal and Water Vapor Transmission Data).
- **Insulation conductivity:** 0.04 W per m per K, a typical figure for glass-fiber and mineral-wool duct insulation; type your product's value.
- **Film inside the duct:** worked out from the airflow with the Dittus-Boelter equation for turbulent flow (exponent 0.4 when the air is heated, 0.3 when cooled) and the laminar value 3.66 below a Reynolds number of 2300 (Incropera, the internal flow chapters). The range between laminar and fully turbulent flow is the rough part of the method.
- **Limit for the Problem:** 3 K.

Not modeled: condensation, solar and radiant gains, leakage, ducts in moving air or outdoors (type a surrounding temperature for those if you accept the still-air film), and a surrounding temperature that changes along a run.

## Find what is missing

In the lab. The tab {{ui:Missing inputs}} gathers what the checks had to guess or leave out, so you can see which value to type first. Click {{ui:Find missing inputs}}. It runs the supply pipe, duct, gas pipe and ventilation checks once for every system in the model, with the values typed on their own tabs, and lists one line per missing input, the one holding back the most results first:

| What is missing | Meaning |
|---|---|
| Airflow | An air terminal has no airflow, so the duct check left it out. |
| Fixture units | A plumbing fixture has no fixture units and no flow. |
| Gas input | A gas appliance has no input. |
| Outlet pressure | A gas regulator has no outlet pressure. |
| Not on a run | A terminal or fixture that has its value is not connected to a pipe or duct run. |
| Source equipment | No equipment feeds the system, so the check started from the first end of a run. |
| Room volume, People | A room lacks the number its ventilation rate needs. |

**How the count is made.** For pipes, ducts and gas, {{ui:Results held back}} is the number of run pieces between the element and the source, plus one for the element itself. A missing source holds back every result row of its system, and its line comes before the other lines of that system, because their counts are measured from a guessed start. A room holds back two results: its own row and the totals. The total above the list adds the lines up, so a piece that lacks two inputs is counted under both.

Click a line to select the element in the model (for a source line, the run the check started on). Under the line of an air terminal or a fixture a box takes the airflow or the fixture units, in the project's units: type the number and press Enter. That is one undo step, and the list is worked out again. After an Undo, click {{ui:Find missing inputs}} again. {{ui:Save the list (CSV)}} saves the table.

{{ui:Notes, not counted}} folds away things that are not missing values: the example demand curve, in-line parts with no loss value, an interpolated gas factor. When a check has nothing to read (no ducts, no gas pipes, no rooms), the tab says so. Finding does not change the Problems in the ⚠ panel.

Not in the list: circuits, lighting, room heating and cooling loads, cable fill, solar panels and carbon figures. Elements in linked models are not read.

## Equipment weights

In the lab. The tab {{ui:Equipment weights}} lists what the placed equipment weighs, from the figures you type, for whoever has to check the structure under it. It adds up; it does not say whether a roof or a floor can carry the load.

**Type the weights.** Pick a piece of equipment (in a file you have just opened, switch the drawing tools on first). In {{ui:Properties}} are {{ui:Dry weight}} (empty, from the data sheet), {{ui:Fill weight}} (the water or other liquid in it) and {{ui:Curb or base weight}} (the roof curb or base it stands on), in kg, or in lb in an inch project. Type 0 where there is nothing to add (a fan holds no water): 0 counts as typed, an empty field does not. Under the fields, {{ui:Operating weight}} is the sum of the three, or says which are not typed yet. Each entry is one {{ui:Undo}} step.

**Read the list.** In {{ui:Calculations}}, {{ui:Equipment weights}} has one row per piece: tag, kind, level, dry, fill, curb and operating weight, with a note where a weight is not typed (when the dry weight is missing the note names only that). Below it is a total for each level and one for the top level of the model, each with how many pieces are complete; a total adds up only the complete pieces, so a level with pieces still missing weighs more than it says. Air terminals, pipe fittings, valves and meters with no weight typed at all are only counted, in one {{ui:Not weighed}} line. Click a row to select the piece. {{ui:Save as CSV}} writes the rows and the totals.

**In the IFC file.** The weights are kept in kilograms in the property set `CadCraft_MepEquipment` (`DryWeightKg`, `FillWeightKg`, `CurbWeightKg`). When all three are typed, their sum is also written as `GrossWeight` in the class's base quantity set. Weights stay with a piece when you move or resize it, and also when you {{ui:Replace}} it with a manufacturer's family: check them against the new data sheet.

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

Draw a tray with {{ui:Cable tray}} (see [Cable trays](topic:pipes-and-ducts#cable-trays)) and a conduit with the Duct tool set to the system **Conduit**: both are saved as cable carriers, so other programs read them as trays and conduits. In the Cables tab, paste the cable list (tag, outside diameter in mm, count, from, to). `from` and `to` are the tag of a piece of equipment or a point `x,y,z` in millimeters. Cables follow the shortest continuous route through the trays and conduits; each run shows its fill against the limits you type, and the schedule saves as CSV with a length that includes a slack percentage and the ends.

**See where a cable goes.** After {{ui:Check}}, choose a cable under the table (or click a line of the table) and press {{ui:Show path}}. The path is drawn over the model in the 3D view, with a mark at each end and each bend, and a line says the length along the trays and conduits and the number of bends. The short hop from a cable's end to its carrier is drawn but is not part of that length and is not a bend. The path goes when you press Escape, change tabs, check again or edit the model. A cable with no route says why.

A script reads the same path, in millimeters (with the Python add-on; give `cablesCsv` to use a list other than the one typed in the tab):

```python
import cadcraft as cc
p = cc.cable_path_get(tag='C1')
print(p['found'], p.get('length_mm'), len(p.get('bends', [])))
```

The answer holds `carriers` and `runs` in order with a length each, `points` from the first end to the second (the hops marked `hop`), `bends` with their angle in degrees, `length_mm` along the carriers and `schedule_length_m` with the usual slack of 10 % and 1 m at each end. A cable with no route has `found` false, `why` and `reason`. `all=True` gives up to 200 cables.

## Lighting

Give each luminaire its IES (LM-63) or EULUMDAT file with the assistant tool `photometry_set`. Type the targets, the grid spacing and workplane height. The result is **direct** illuminance only: no inter-reflection and no shadows, so it is a lower bound in a room.

## Fire sprinklers

The **Fire sprinklers** add-on has its own tab; see its help.
