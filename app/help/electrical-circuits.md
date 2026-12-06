---
title: Circuits, the panel schedule and voltage drop
summary: Make circuits that belong to a panel, each with its breaker, its cable and the devices it feeds; read the panel schedule that comes from them; check the load against the breaker, the voltage drop and the wire size; and save them in the IFC file as real circuit objects.
section: tasks
order: 28
keywords: circuit, electrical circuit, breaker, circuit breaker, protective device, cable, wire size, conductor, voltage drop, ampacity, current-carrying capacity, panel schedule, distribution board, load, amps, phase, IfcDistributionCircuit, IfcProtectiveDevice, IfcCableSegment, copper, aluminium, AWG, mm2, aluminum
---

## What you'll do

Turn the circuit labels on your devices into circuits that can be checked. A circuit belongs to a panel, has a breaker and a cable, and feeds devices. From that, BimCraft works out each circuit's load and current, how long its cable is, and the voltage left at its last device, and it lists a panel's circuits as a schedule.

You need a panel in the model: place one with {{ui:Build}}, {{ui:Electrical}}, **Panel**. See [The electrical plan](topic:electrical-plan).

## Make the circuits

1. Open the {{ui:Calculations}} tab of the right panel and choose {{ui:Circuits}}.
2. Choose the **Panel**.
3. Click {{ui:Make circuits from the device labels}}. Every circuit label your devices already carry (the **Circuit** box of the Electrical tool) becomes a circuit on this panel, feeding the devices that carry it. That is one step: {{key:Mod+Z}} takes it back.
4. Or click {{ui:Add a circuit}} for an empty one, and tick its devices.

## Set a circuit up

Click a circuit in the table. Below the table you can change:

- its **name** and its **number** on the panel (the devices' own circuit label follows the number);
- the **breaker rating** in amperes, the **poles** (3 poles is a three-phase circuit) and the **phase** it is on;
- the **volts** (leave blank for the usual voltage of its devices);
- the **conductor**: copper or aluminum, and its **size** in mm², as an AWG gauge (12 AWG, 1/0) or in kcmil;
- the **cable length**. Leave it blank and BimCraft works it out from the plan: from the panel to the nearest device, on to the next nearest, and so on, measured square to the building and with the heights of the devices. Type a length to use yours.

Tick or untick the devices the circuit feeds. A device is on one circuit at a time: ticking it here takes it off the other.

## Read the panel schedule

The table is the panel's schedule: number, circuit, breaker, load in watts, current, wire, cable length, voltage drop and whether it passes. Under it is the load on each phase. {{ui:Save the schedule (CSV)}} saves every column, with poles, phase, volts and the number of devices as well.

The schedule is not typed: it is read from the circuits. Move a device to another circuit, change a load, or move a socket along its wall, and the schedule follows.

## Check the circuits

Click {{ui:Check}}. Each circuit is checked for:

- **Load.** The current of its devices against the breaker's rating.
- **Voltage drop.** The drop at the last device against the limit (3 % to start with).
- **Wire size against the breaker.** Only when you have entered a capacity table (below).

Problems are listed under the table and in the Problems panel. When a larger wire would pass, {{ui:Use the proposed size}} changes it in one step.

## How the numbers are worked out

Nothing here comes from a code book's tables.

- **Resistance** comes from the metal: copper 1.7241e-8 Ω·m and aluminum 2.8264e-8 Ω·m at 20 °C (the published standard values), corrected to the conductor temperature you set (75 °C to start with), over the conductor's nominal cross-section.
- **Current** is the load divided by the voltage on one phase, and by √3 times the line voltage on three phases.
- **Voltage drop** is 2 × current × length × resistance per meter on one phase (out and back), and √3 × current × length × resistance per meter on three. Each device takes its current where it stands along the cable, so a circuit with its load spread out drops less than one with everything at the far end. A typed cable length takes the whole load at its end.
- **AWG sizes** are worked out from the gauge's own definition, and metric sizes are the standard nominal cross-sections.

The resistance is that of a solid conductor of the nominal size. Stranded cable has a few percent more: set **Resistance factor** under {{ui:Limits and capacity table}} if you need it. You can also set the power factor and a cable reactance there.

## Your capacity table

How much current a cable may carry depends on its insulation, how it is installed, how many cables run together and the temperature around it. Your electrical code tabulates that, and BimCraft does not include any code's table.

Open {{ui:Limits and capacity table}}, say what your table is, and type or paste its lines, one size per line: the size, a comma, the amperes. For example a line for 2.5 mm² and a line for 4 mm², with the currents from your own table. Click {{ui:Save in the model}}. The table is kept in the model file, so everyone who opens it checks against the same one.

With a table, a wire that carries less than its breaker's rating is a problem, and a proposed size also carries the breaker's rating. Without one, BimCraft says so: sizes are judged on voltage drop only, and the capacity is not checked.

## What is in the IFC file

Save as IFC and the circuits are objects another program can read:

- each circuit is an IfcDistributionCircuit (in an IFC2X3 model: IfcElectricalCircuit) that groups its devices, its breaker and its cable;
- the breaker is an IfcProtectiveDevice, a circuit breaker, that is part of the panel, with its rated current, voltage and poles;
- the cable is an IfcCableSegment with its conductor's cross-section, its material and its length; a port joins it to the breaker;
- the panel has an electrical IfcDistributionSystem made of its circuits, serving the building.

Each device still carries its circuit number as text, so older files and other schedules read as before.

## Let your assistant do it

With an assistant connected (Settings, Assistants, with edits allowed) you can ask for it in words: "make circuits from the labels on panel P1, give the socket circuits 16 A breakers and 2.5 mm² copper, then check them". The tools are `circuits_list`, `circuits_check`, `panel_schedule_get`, `circuit_add`, `circuit_change`, `circuit_devices_set`, `circuits_delete`, `circuits_convert` and `circuit_settings_set`. Each edit is one undo step, and `circuits_check` says which checks it ran and how.

:::warning
This is a design aid, not an approval. Loads are the devices' planning figures until you type real ones, no diversity is applied, the cable's route is an estimate until you type its length, and the current-carrying capacity is only as good as the table you enter. The electrician or engineer sizes the installation and checks the code.
:::

:::note
The cable has no drawn route and no shape in the model: it is a record with a length. Cable trays and conduits are drawn and checked for fill in the **Cables** tab.
:::
