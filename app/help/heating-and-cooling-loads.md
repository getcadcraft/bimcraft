---
title: Estimate heating and cooling loads
summary: Each room's heat loss, its heating over a year by degree-days and its cooling peak, from what bounds it in the model and each element's U-value, with every input shown. A design aid, not a compliance calculation.
section: tasks
order: 49
keywords: energy, heating, cooling, heat loss, heat load, cooling load, u-value, thermal transmittance, degree-days, hdd, ventilation, air changes, internal gains, solar gain, lambda, conductivity, insulation, early design, analysis, rooms, spaces
---

In the {{ui:Daylight}} tab, after {{ui:Calculate}}, open {{ui:Heating and cooling loads}} and click {{ui:Work out the loads}}. Each room gets its **heat loss** on a cold design day, its **heating over a year** and its **cooling peak** on a hot one. Nothing is uploaded; nothing changes in the model unless you type a U-value.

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
- **A row with no U-value anywhere** is marked, and the line above the table counts them. The loads do not leave these out: they use a typical value (wall 0.3, roof 0.2, floor 0.25, window 1.4, door 1.6 W/m²K) until you type one.
- **Filters** by level, kind, facing and room narrow the rows and the totals. {{ui:Download CSV}} and a sheet or layout take the same rows as the table.
- Not listed: the zone of a room, frame share and solar factor of glazing, and neighbouring rooms that are unheated, because the loads do not model them. Curved walls and linked models are untested; thermal bridges are not rows.

## Heating

- **Heat loss** = Σ U × A × (inside − outside) for everything to outside + Σ U × A × (inside − ground) for floors on the ground + 0.335 × air changes an hour × the room's volume × (inside − outside). 0.335 Wh per m³ per kelvin is air's density (1.2 kg/m³) times its heat capacity (1005 J/kgK).
- **Heating a year** = (the room's loss per degree to outside, through the fabric and the air, plus its ground loss scaled to the same difference) × the **degree-days** × 24 ÷ 1000, in kWh. Type the degree-days for the place, or {{ui:Read degree-days from a CSV…}} (one row per day or month; the last number in each row is added up). Use degree-days to the base temperature your source uses: that base already allows for the free heat of people, lights and the sun.

## Cooling

The **cooling peak** = the heat through the fabric and the air at the summer design temperature + people (floor per person × heat per person) + lighting and equipment per m² of floor + **the sun**: the peak of {{ui:Sun through the windows on a date}} for that room. Work out the sun first, on a hot day; until then the sun counts 0 and the section says so. The peak of each part is added together even if they fall at different hours, which overstates a little.

## What it leaves out

- The ISO 52016-1 monthly and hourly methods (a paid standard), heat stored in the building's mass, thermal bridges, how heating and cooling systems perform, and climate files.
- Rooms next to each other are taken at the same temperature; unheated spaces are not modeled.

See also [Estimate the daylight in each room](topic:daylight-factor).
