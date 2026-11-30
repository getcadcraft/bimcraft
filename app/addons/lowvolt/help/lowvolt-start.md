---
title: Low-voltage calculation: getting started
summary: Build a tree of a supply, boards and circuits and read cable sizes, voltage drop, fault currents, disconnection time, selectivity, vehicle charging demand and arc-flash energy. A calculation aid, not an approval.
section: start
order: 1
keywords: low voltage, cable size, cable sizing, voltage drop, short circuit, fault current, disconnection time, selectivity, discrimination, time-current curve, breaker, fuse, vehicle charging, EV, arc flash, incident energy, board, panel, circuit, transformer, add-on
---

## What you'll do

1. Switch the add-on on in {{ui:Settings}} › {{ui:Add-ons}}, then open the **Low-voltage calculation** tab. It opens on an example workshop you can change or clear.
2. Under **Supply**, say what feeds the installation: a transformer (rating, short-circuit voltage, load losses) or the fault currents at the origin, the voltage and the earthing system (TN or TT).
3. Under **Boards**, add each board and say what feeds it: the supply, or a circuit of another board.
4. Under **Circuits**, add the circuits of each board: device rating, cable size and length. Leave the size empty and the smallest size that passes is picked. Press the pencil for the device's curve, the cable's material, insulation and factors, and the loads.
5. Under **Cable capacity tables**, paste the table you work to (one line per size: `2.5, 27`) and say where it is from. No table is included, so until you add one the cable's capacity is not checked.
6. Read the **Result**: the single-line diagram, each board's demand and fault currents, each circuit's load current, capacity, voltage drop, lowest fault current and tripping time, the selectivity of each device with the one upstream, and the arc-flash energy at each board.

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
