---
title: Low-voltage calculation: getting started
summary: Build a tree of a supply, boards and circuits and read cable sizes, voltage drop, fault currents, disconnection time, selectivity, vehicle charging demand and arc-flash energy. A calculation aid, not an approval.
section: start
order: 1
keywords: distribution system, voltage, split phase, wire type, building demand, demand factor, load calculation, low voltage, cable size, cable sizing, voltage drop, short circuit, fault current, disconnection time, selectivity, discrimination, time-current curve, breaker, fuse, vehicle charging, EV, arc flash, incident energy, board, panel, circuit, transformer, add-on
---

## What you'll do

1. Switch the add-on on in {{ui:Settings}} › {{ui:Add-ons}}, then open the **Low-voltage calculation** tab. It opens on an example workshop you can change or clear.
2. Under **Supply**, say what feeds the installation: a transformer (rating, short-circuit voltage, load losses) or the fault currents at the origin, the voltage and the earthing system (TN or TT).
3. Under **Boards**, add each board and say what feeds it: the supply, or a circuit of another board.
4. Under **Circuits**, add the circuits of each board: device rating, cable size and length. Leave the size empty and the smallest size that passes is picked. Press the pencil for the device's curve, the cable's material, insulation and factors, and the loads.
5. Under **Cable capacity tables**, paste the table you work to (one line per size: `2.5, 27`) and say where it is from. No table is included, so until you add one the cable's capacity is not checked.
6. Read the **Result**: the single-line diagram, each board's demand and fault currents, each circuit's load current, capacity, voltage drop, lowest fault current and tripping time, the selectivity of each device with the one upstream, and the arc-flash energy at each board.

## Distribution systems and wire types

**Electrical settings** holds the project's distribution systems (voltage, phases, earthing) and the wire types with their allowed sizes. Switch a rule pack add-on on ({{ui:Settings}} › {{ui:Add-ons}}), choose it there and press **Fill from this rule pack**: the United States pack brings 120/240 V single phase, 208Y/120 V and 480Y/277 V three phase; the United Kingdom pack brings 230 V and 400Y/230 V. Every system and wire type can be edited, and you can add your own.

**Fill from this rule pack changes more than the two lists:** it also sets the limits under **Limits and settings** and the demand factors used by Building demand (the message says how many limits changed, and **Electrical settings** lists the factors). Systems and wire types from an earlier pack are replaced; those in use and your own stay. A system or wire type you edit counts as your own from then on, and one in use cannot be removed.

1. Open **Electrical settings**, choose the pack and press **Fill from this rule pack**.
2. Under **Supply**, choose the distribution system of the supply.
3. Under **Boards**, choose the **System** of each board.
4. To limit a cable to the listed sizes, press the pencil of its circuit and choose the **Wire type**.

The supply takes a system (under **Supply**), and every board takes one (the **System** column under **Boards**). A circuit works at the voltage of its board's system. A cable may name a wire type: it then has that conductor and insulation, and only the listed sizes can be chosen or picked. A project made before this has one system, read from its supply voltage.

Fault currents, disconnection times and arc flash are worked out from the one supply. A board on a system of another voltage is reported: a transformer between the two is not calculated.

## Building demand

**Building demand** (in BimCraft also a command of that name) totals the connected load of each board and of the building by kind of load, applies the demand factors of the rule pack, and shows each line with its load, factor, clause and demand. Give each load a kind under **Circuits**; a load left as general is counted in full and listed.

1. Give every load its kind (press the pencil of its circuit).
2. Open **Building demand** and, with the United States pack, choose the **Type of building**.
3. Read the building's table, then each board's. Under **Your factor (%)** in the building's table you can put your own figure for a kind; it applies to the boards too, and clearing the box brings the pack's back.
4. Press **Save demand (CSV)**.

An example to check against, with the United States pack, type of building **All others**, power factor 1 and no other loads: lighting 8,000 W, receptacles 18,000 W, electric heating 12,000 W and air conditioning 9,000 W. Lighting counts 8,000 VA, receptacles 14,000 VA (the first 10,000 in full, the rest at half), heating 12,000 VA, air conditioning 9,000 VA, and a further 2,250 VA is added as 25 % of the largest motor load (the air conditioning): 45,250 VA of 47,000 VA connected. With the heating and cooling box ticked the demand is 34,000 VA.

- Connected load is power × quantity ÷ power factor, in VA. The per-load factor and the board's diversity used by the rest of the calculation are not used here.
- A board counts everything it feeds, including boards below it. The building applies the factors to its own totals, so it need not be the sum of the boards.
- The United States pack holds factors read in the 2017 edition of the National Electrical Code: lighting by type of building, receptacles, heating, cooling, motors with the largest at 125 %, commercial kitchen equipment, dwelling appliances and vehicle charging with load management. Tick the box if heating and cooling never run together. Cooking ranges and clothes dryers in dwellings are counted in full.
- The United Kingdom pack holds no demand factors. Every load is counted in full until you type your own factor beside a kind; the report then says it is your figure.
- One supply is taken. **Save demand (CSV)** saves the table.

This is an aid for an engineer to check, not an approval.

## What each figure is

- **Load (A)** is the circuit's own loads, or for a feeder the demand of the board it feeds times that board's diversity factor.
- **Capacity (A)** is your table's figure times the ambient temperature factor, your grouping factor, your other factor and the number of cables in parallel.
- **Drop from supply (%)** adds the drops of every cable on the way from the supply.
- **Highest fault at board** is the three-phase short circuit at the board the circuit starts from, with cold conductors. **Lowest fault at end** is a fault between a line and the protective conductor at the far end of the cable, with warm conductors.
- **Trips in (s)** is the latest the device may trip at the lowest fault current. It is compared with the disconnection limit under **Limits and settings**.
- **Selectivity** compares the device upstream at its earliest with this device at its latest, up to the highest fault current at the board.

## Vehicle charging points

In a circuit, press **Add vehicle charging points**, then type the power of one point and how many. They count at full power times your factor. A **Load-management limit** caps the group at that power.

## Limits

Under **Limits and settings** every limit shows the standard and clause it is named after and the words "not checked against the standard": none was read in its standard. Change any of them to the figure in force where you build.

## Save your work

**Save the circuit table (CSV)** and **Calculation page (.md)** save the result. The calculation itself is kept in this browser; **Save an exchange file** under **Exchange with other tools** saves it as a file you can open again.

## Your own data

Under **Cable tables** and **National rule packs**, the block **Your own data** opens a file you made from your own copy of a standard or a maker's data: a cable capacity table (one line per size, "size, amperes") or a rule pack file. Fill the source line (the title and edition of your document), press **Keep**, then **Use**: a table joins this project's tables with your source line as its source; a pack is applied as any pack is. The panel says where a set is kept: in your Library (only you can see it, and the same add-on in another app or on another computer can use it) or on this device only. **Save as a file** gives you the same text back. We do not hold these standards and ship none of their figures; what you keep is read again each time and is never marked as checked against the standard.
