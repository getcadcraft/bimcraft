---
title: Estimate heating and cooling loads
summary: Each room's heat loss, its heating over a year by degree-days and its cooling peak, from what bounds it in the model and each element's U-value, with every input shown. A design aid, not a compliance calculation.
section: tasks
order: 49
keywords: energy, heating, cooling, heat loss, heat load, cooling load, u-value, thermal transmittance, degree-days, hdd, ventilation, air changes, internal gains, solar gain, lambda, conductivity, insulation, early design, analysis, rooms, spaces
---

In the {{ui:Daylight}} tab, open {{ui:Heating and cooling loads}} and click {{ui:Work out the loads}}. You do not need to run Daylight first: the loads read the rooms themselves. (In Room loads or the Envelope schedule, the {{ui:Go to Heating and cooling}} button takes you there.) Each room gets its **heat loss** on a cold design day, its **heating over a year** and its **cooling peak** on a hot one. Nothing is uploaded; nothing changes in the model unless you type a U-value.

:::warning
This is **a design aid, not a compliance calculation**: a steady-state estimate with every input on the screen. It is **not** the ISO 52016-1 method, not a simulation and not an energy certificate; it does not size boilers, heat pumps or chillers. Check results, and size equipment, with an engineer.
:::

## What bounds each room

BimCraft finds it in the model itself, so any program's IFC works (it does not need the space boundaries some programs export). From every bit of each room's own surface it looks straight out:

- the first wall, window, door, floor, roof, covering, curtain wall or beam it meets **bounds** that bit;
- just past that element, either **another room** (counted as next door, at the same temperature: no loss), **nothing** (outside), or, under a floor on the lowest level, **the ground**;
- an open doorway into another room counts as next door; a bit that meets nothing at all (within 1.5 m sideways or down, 8 m up) is listed under the room and left out.

Windows and doors take their own size from the IFC (overall width × height) from the wall they sit in. Click a room in the table to see every element that bounds it with its area, its U-value, its R-value and where the U-value came from.

## U-values

For each element BimCraft uses, in this order:

1. **The IFC's own U-value** — the `ThermalTransmittance` in the element's common property set (for example `Pset_WallCommon`) or its type's. Most design programs can write it.
2. **Its material layers** — 1 ÷ (inside surface resistance + each layer's thickness ÷ its conductivity λ + outside surface resistance), with the usual surface resistances (0.13 and 0.04 m²K/W for walls; 0.10 upward, 0.17 downward inside). Typical conductivities to start (mineral wool 0.035, brick 0.77, concrete 1.4…); under {{ui:Materials' conductivity}} type the maker's, and every U-value from those layers follows.
3. **A typical value** (walls 0.3, roofs 0.2, floors 0.25, windows 1.4, doors 1.6 W/m²K), marked as such — type yours.

A U-value or an R-value typed in a room's detail is written into the element's common property set as `ThermalTransmittance` (one step; {{key:Mod+Z}} undoes it). If several elements share that set (one wall type, say), they all change together, and the status line says how many.

## R beside U

Every element shows its thermal resistance **R** next to its U-value: R = 1 ÷ U, to three decimals. It is in m²K/W, or in h·ft²·°F/Btu (m²K/W × 5.678263) when the display unit is inches, feet or feet and inches; the column heading says which. U stays in W/m²K.

Where the U-value comes from material layers, {{ui:How this was worked out}} under the element lists the inside surface, each layer (thickness, conductivity λ in W/mK, resistance), the outside surface and the total, and names the heat-flow case. The case follows the kind of element, with the ISO 6946 surface resistances:

| Element | Heat-flow case | Inside surface (m²K/W) | Outside surface (m²K/W) |
|---|---|---|---|
| Walls, and anything that is not a roof or floor | sideways | 0.13 | 0.04 |
| Roofs | upward | 0.10 | 0.04 |
| Floors (slabs and coverings that are not roofs) | downward | 0.17 | 0.04 |

Typing in the R box writes U = 1 ÷ R into the model, the same way as the U box. R can be from 0.05 to 100 m²K/W (the same limits in the other unit); an empty box removes the value from the model.

An air layer is worked out like any other layer, from the conductivity you type for it. Layers bridged by studs, joists or rafters are not worked out.

{{ui:Download elements (CSV)}} saves every room's elements with area, U, R, where the U came from and the heat-flow case.

## Envelope schedule

{{ui:Envelope schedule}} (under {{ui:Work out the loads}}, or {{ui:Show in schedule}} on one room's result) opens the **Envelope** schedule in the Schedules list (turn on Draw if it is off). It lists every wall, roof, floor, window and door that bounds a room to the outside or the ground: its room and level, what it bounds, gross area, net area (the openings taken out), the way it faces (N to NW, from the element's outward direction and the site's north), tilt, U-value, and where the U-value came from. Totals sit under the table, by facing (with the **window share**, windows as a part of wall plus window area) and by room.

- **It is the same rows the loads use.** The heat loss shown for a room is the sum of these rows' UA (U × net area, shown with {{ui:Show UA}}). A wall between two rooms at the same temperature does not appear: it carries no loss.
- **Type a U-value in a cell** to write it into the element, as in the room's element list; the source then reads "typed", the load estimate changes, and one {{ui:Undo}} takes it back. Clearing the cell removes the typed value and the element falls back to its layers, its type, or the typical value. Elements that share one set of properties change together, and the status line says so.
- **Paste a column of U-values** from a spreadsheet into a U-value cell: they go down from that row, one per line, and the whole paste is one {{ui:Undo}} step. One bad value (outside 0 to 20) refuses the whole paste.
- **A row with no U-value anywhere** is marked, and the line above the table counts them. The loads do not leave these out: they use a typical value (wall 0.3, roof 0.2, floor 0.25, window 1.4, door 1.6 W/m²K) until you type one.
- **Filters** by level, kind, facing and room narrow the rows and the totals. {{ui:Download CSV}} and a sheet or layout take the same rows as the table.
- Not listed: the zone of a room, frame share and solar factor of glazing, and neighbouring rooms that are unheated, because the loads do not model them. Curved walls are untested, and rooms of linked models have no envelope rows; thermal bridges are not rows.

## Room loads schedule

{{ui:Room loads schedule}} (next to {{ui:Envelope schedule}}) opens the **Room loads** schedule in the Schedules list. It lists every room with the inputs its loads are worked out from: the inside temperature for heating and for cooling, air changes an hour, the floor area per person, and lighting and equipment in W/m². Next to them the **heat loss** and the **cooling peak** of the room are shown, read only.

- **Type a value** in a box to give that room its own. A room with no value of its own uses the project inputs above, shown grayed; clear the box to go back to them. The temperatures at the project level are the same boxes as in the section.
- **Paste a block of cells** from a spreadsheet: it goes down and across from the box you paste on, and the whole paste is one {{ui:Undo}} step. A value outside what an input can be (heating 5 to 35 °C, cooling 15 to 35 °C, air changes 0 to 20, area per person 0 to 500 m², lighting 0 to 50 W/m², equipment 0 to 200 W/m²) refuses the whole paste and says so.
- **The values are kept in the file**, in a property set named CadCraft_RoomLoads on each room (IfcSpace), so they travel with the IFC and are there the next time you work out the loads. The heating temperature, cooling temperature and air changes are also written into the standard set Pset_SpaceThermalRequirements (SpaceTemperatureWinterMin, SpaceTemperatureSummerMax, MechanicalVentilationRate), so other programs read them; a file that has only the standard set is read too, and CadCraft_RoomLoads wins where a room has both. Clearing a box takes both out.
- **Fahrenheit.** With feet and inches (or inches) as the project unit, the two temperature columns are in degrees Fahrenheit, with their limits (heating 41 to 95 °F, cooling 59 to 95 °F); the file keeps degrees Celsius.
- **CSV.** {{ui:CSV}} in the Schedules panel saves the Room loads schedule like any other, with the headings in the units shown.
- **Rooms of a linked model** are listed after your own, with the link's name in brackets, with their heat loss and cooling peak. See [Rooms of linked models](topic:heating-and-cooling-loads#rooms-of-linked-models).

**Room loads in detail, sheets and scripts.** The Schedules list also has {{ui:Room loads in detail}}: what each room's load is made of, in watts. For heating: the loss through the fabric, to the ground, by ventilation, and the total. For cooling: the gain through the fabric, by ventilation, from people, lighting, equipment and the sun, the peak, and the hour of the sun's peak (blank until the sun is worked out), with a total line. {{ui:CSV}} saves it. Both tables can be placed on a sheet from the sheet's list of drawings, under schedules. A sheet shows the loads as last worked out: after changing the model, work them out again. When they have not been worked out since the model was opened, the tables are not offered and a placed one is not drawn. A script or an assistant reads the same figures, the project inputs and the totals:

```python
import cadcraft as cc
r = cc.room_loads_get()          # storey="Level 1" for one level
if r["worked_out"]:
    for room in r["rooms"]:
        print(room["name"], room["heat"]["total"], room["cool"]["total"])
else:
    print(r["message"])
```

## Mark a result as checked

A person who has looked through a result can put their name to it: {{ui:Mark as checked}}, then type the name (the one used last is filled in) and, if wanted, a note. The line then reads who checked it and on which day (the day in your own time zone), and the report starts with that line. The name is what was typed here: a record, not a proof of identity and not a professional seal.

The mark stays while the figures stay the same. They are compared to six significant digits, so working the same model out again keeps the mark, and a figure that changes makes the line read that it was checked before the result changed, with the old name and date. Putting the change back (or one {{ui:Undo}}) brings the mark back. After opening a file, the line says it cannot be compared until the result has been worked out in this session. {{ui:Remove the mark}} takes it off. Marking and removing are each one {{ui:Undo}} step, and the mark is saved inside the IFC file, so it goes wherever the file goes.

For the room loads, the line and the button are under the Room loads schedule and in the Heating and cooling section. The figures marked are each room's heat loss and cooling peak and the totals of this model; rooms of linked models are left out. The line is at the top of the room loads on a sheet and in the CSV. The record is in the set CadCraft_RoomLoadsCheck on the project. Some inputs are kept in this browser and not in the file (the project temperatures, air changes and gains, and typed conductivities), and the sun used for the cooling peak is worked out in the session: on another computer, or with other inputs, the loads can differ, and the mark then reads that the result changed. The loads also follow the model only when they are worked out again, so work them out again after changing walls or windows.

## Heating

- **Heat loss** = Σ U × A × (inside − outside) for everything to outside + Σ U × A × (inside − ground) for floors on the ground + 0.335 × air changes an hour × the room's volume × (inside − outside). 0.335 Wh per m³ per kelvin is air's density (1.2 kg/m³) times its heat capacity (1005 J/kgK).
- **Heating a year** = (the room's loss per degree to outside, through the fabric and the air, plus its ground loss scaled to the same difference) × the **degree-days** × 24 ÷ 1000, in kWh. Type the degree-days for the place, or {{ui:Read degree-days from a CSV…}} (one row per day or month; the last number in each row is added up). Use degree-days to the base temperature your source uses: that base already allows for the free heat of people, lights and the sun.

## Outdoor air at units

When a unit states [outdoor air](topic:mep-equipment), the section adds a line {{ui:Outdoor air at units}} under the total of all rooms, and a {{ui:Heating plant total}}: the rooms' heat loss plus that line. The rooms' own figures do not change. The heating value of a unit is used where it states one. The Room loads schedules and their CSV say the same two lines; there the plant total is that sheet's heat total plus the units.

**Count fresh air once.** A room's air changes and a unit's outdoor air are not linked to each other, so the same air can be counted twice. When units state outdoor air and a room has more than 0.3 air changes an hour, the section says so: set the rooms' air changes to leakage only.

It is sensible heat only: no heat recovery and no humidity. Units in linked models are not counted, and the figure is not written to the EnergyPlus file. The load figures of a unit and of the building follow the project's design temperatures as they are typed. Designer is responsible for confirming values.

## Cooling

The **cooling peak** = the heat through the fabric and the air at the summer design temperature + people (floor per person × heat per person) + lighting and equipment per m² of floor + **the sun**: the peak of {{ui:Sun through the windows on a date}} for that room. Work out the sun first, on a hot day; until then the sun counts 0 and the section says so. The peak of each part is added together even if they fall at different hours, which overstates a little.

## See the loads on the model

Under the table, **Show on the model** colors every room by one load: **Heat loss**, **Heating over a year** or **Cooling peak**. Choose **Total** or **Per m² of floor** (the room's value divided by its floor area). The **Color** tab shows the scale: the lowest and highest value, the unit (W, W/m², kWh/a or kWh/(m²·a)) and five bands with the number of rooms in each. Rooms with no result are grey and counted as **No result**.

- On the plan the rooms are filled with their color. In 3D the room volumes are tinted (Spaces is switched on while the scale shows) and the walls and floors are drawn see-through. Point at a room, on the plan or in 3D, to see its three values.
- {{ui:Colors}} chooses the palette: one color from light to dark, or two colors around a pale middle. Both are picked to read with the common kinds of color blindness.
- When the European heating and cooling loads add-on is on and has results, its **Design heat load** is one more entry in the list. With the add-on off, a line under the list says so.
- A plan placed on a sheet keeps the colors and carries the scale (its ends, the unit and the rooms in each band) under it, on screen and in the PDF.
- Click a band in the legend to show only its rooms; **Shift+H** shows every room again, with the walls and floors still see-through until you choose **Off**.
- Choose **Off** (or **Off** in the Color tab) to return to the model's own colors. Showing the scale does not change the model.

Like the rest of this topic it is a design aid, not a compliance calculation.

## HVAC workflow: zones, Modelica, air side

Under the loads, **HVAC workflow** makes zones from the rooms, the heating system from the model's boiler, pump and heating pipes, and a Modelica model of it (Buildings, IBPSA or AixLib), with a quick check by BimCraft's own solver.

**Air side and cooling** sizes an air handler with a cooling coil, a fan, the supply duct and one branch with a damper per zone from the cooling loads. Type the supply air and room temperatures, the summer outside air, the fresh air per m² and the chiller COP. It gives each zone's supply air and duct size, the coil's total and sensible power and the water it condenses, the fan and chiller power, its own Modelica text, a 24 hour cooling check and **Supply air** under **Show on the model**. A design aid: an engineer checks it. The Modelica text is not run here.

## Rooms of linked models

(In the lab.) The rooms (IfcSpace) of a loaded linked model are worked out from that file's own walls, windows, roofs and floors, with the project inputs above, and listed under the link's name in this section and in the Room loads schedule. Their cooling peaks include the sun where your model is, turned as the link is placed. The linked file is only read. See [Loads of linked rooms](topic:linked-models-for-services#loads-of-linked-rooms).

## Show the shell

Tick {{ui:Show the shell}} under the rooms' table to draw over the 3D view the surfaces the loads use: walls, windows, doors, floors and roofs on the room side, colored by kind and by what lies beyond. Point at one to read it; click it or a room's row to see that room only. See [Show the shell](topic:linked-models-for-services#show-the-shell).

## What it leaves out

- The ISO 52016-1 monthly and hourly methods (a paid standard), heat stored in the building's mass, thermal bridges, how heating and cooling systems perform, and climate files.
- Rooms next to each other are taken at the same temperature; unheated spaces are not modeled.

See also [Estimate the daylight in each room](topic:daylight-factor).

The fresh air a room needs, set by its own rates, is a separate check from the air changes used here: see [Ventilation need for each room](topic:ventilation-need).
