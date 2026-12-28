---
title: Circuits, the panel schedule and voltage drop
summary: Make circuits that belong to a panel, each with its breaker, its cable and the devices it feeds; read the panel schedule that comes from them; check the load against the breaker, the voltage drop and the wire size; and save them in the IFC file as real circuit objects.
section: tasks
order: 28
keywords: outage, what goes dark, breaker off, emergency load, standby supply, rooms with no lighting, circuit, electrical circuit, breaker, circuit breaker, protective device, cable, wire size, conductor, voltage drop, ampacity, current-carrying capacity, panel schedule, distribution board, load, amps, phase, IfcDistributionCircuit, IfcProtectiveDevice, IfcCableSegment, copper, aluminium, AWG, mm2, aluminum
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
- the **cable makeup** (see below), or the **conductor** alone: copper or aluminum, and its **size** in mm², as an AWG gauge (12 AWG, 1/0) or in kcmil. Without a makeup the circuit has one conductor size for its phase wires, one set, and no neutral or earth of its own;
- the **cable length**. Leave it blank and BimCraft works it out from the plan: from the panel to the nearest device, on to the next nearest, and so on, measured square to the building and with the heights of the devices. Type a length to use yours.

Tick or untick the devices the circuit feeds. A device is on one circuit at a time: ticking it here takes it off the other.

## The cable makeup

A circuit's cable can be described conductor by conductor: the **phase conductors** (1, 2 or 3), a **neutral**, an **earth**, how many **sets** run in parallel, and the **kind** (a cable, or single wires in conduit). Each conductor has a size (mm², AWG or kcmil, kept as you typed it) and a metal.

1. Open {{ui:Makeups…}} under the schedule, choose {{ui:Add makeup}}, fill it in (for example three 4 mm² copper phase conductors, a 4 mm² neutral, a 4 mm² earth, in conduit) and choose {{ui:Save makeups}}. The list is kept in the project. A makeup that circuits use cannot be removed: BimCraft names the circuits. Renaming one keeps its circuits on it.
2. Click a circuit and pick the makeup in its {{ui:Cable makeup}} box, or choose {{ui:Own values}} to type the sets, kind, phase conductors, neutral and earth for this circuit alone.
3. To give one makeup to several circuits, tick them in the schedule, pick the makeup next to the Set makeup button and choose it: it is one undo step.

The wire column shows it in short form, for example `3 × 4 mm² + N + PE Cu` or `2 sets 3 × 4/0 AWG + N + G Al`, in the notation the sizes were typed in. A conductor that is not the size or metal of the phase says so. The CSV also has the sets, each conductor's size and the kind.

**How it counts.** The voltage drop and the capacity use the phase conductor. With several sets, the current is shared between them (the resistance is divided by the sets) and the capacity from your table is multiplied by the sets; a note says that a code may ask for a reduction for bundled sets. A neutral or earth smaller than the phase conductor is a note, not a failure. A makeup needs at least as many phase conductors as the circuit has poles: a three-pole circuit refuses a makeup with one, and says which. A circuit with no makeup reads as one set with the size and metal it had, so older files check the same as before.

## Read the panel schedule

The table is the panel's schedule: number, circuit, breaker, load in watts, current, wire, cable length, voltage drop and whether it passes. Under it is the load on each phase. {{ui:Save the schedule (CSV)}} saves every column, with poles, phase, volts and the number of devices as well.

The schedule is not typed: it is read from the circuits. Move a device to another circuit, change a load, or move a socket along its wall, and the schedule follows.

## Check the circuits

Click {{ui:Check}}. The list also shows what stands in the [space around a panel](topic:electrical-plan#space-around-a-panel). Each circuit is checked for:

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

## What goes dark

Before you switch off a breaker, or to see what a fault would cost, ask what loses its supply. Nothing in the model changes: it only reads.

**First say what matters.** Both are your own ticks; BimCraft guesses neither.

- Select a device. In {{ui:Properties}} tick {{ui:Emergency load}} for an exit sign, a fire alarm panel or whatever else must keep working.
- Click a circuit in the schedule and tick {{ui:Standby supply}} if a battery or generator feeds it, and say which. To cover every circuit of a panel, select the panel and tick {{ui:Standby supply}} in {{ui:Properties}}.

**Then look.** Under the Circuits tab open {{ui:Outage}}. Tick breakers, or {{ui:Whole panel}}. You get:

- the devices that are cut, by room, with their watts, highlighted in the model;
- **Rooms with no lighting**: a room is listed when it has luminaires and every one of them is cut. A luminaire on a standby supply still counts as lit, and an exit sign is not room lighting;
- the total load cut;
- the emergency loads without a standby supply, and those on one;
- the devices that are on no circuit (they are never counted as cut).

Below the result is the list of **emergency loads on circuits without standby supply**, whether or not anything is ticked. The same entries appear in the Problems panel as notes once the Circuits tab has been opened, each pointing at its device. {{ui:Save CSV}} writes both lists.

**What is not counted.** A panel fed from another panel is not followed: switching off the upstream one does not darken it here. A standby supply is taken at your word: its size, how long it lasts and whether it starts are not checked. Devices and circuits of linked models are not included. Nothing here says that an installation complies with a rule.

Your assistant and Python scripts can ask the same with `electrical_outage`, for example `cc.electrical_outage(circuits=[guid])` or `cc.electrical_outage(panel=guid)`.

## What is in the IFC file

Save as IFC and the circuits are objects another program can read:

- each circuit is an IfcDistributionCircuit (in an IFC2X3 model: IfcElectricalCircuit) that groups its devices, its breaker and its cable;
- the breaker is an IfcProtectiveDevice, a circuit breaker, that is part of the panel, with its rated current, voltage and poles;
- the cable is an IfcCableSegment with its conductor's cross-section, its material and its length; a port joins it to the breaker. With a makeup, its number of cores is the conductors of one set times the sets, and there is one record for the phase, neutral and earth conductors, with the kind and the makeup's name;
- the panel has an electrical IfcDistributionSystem made of its circuits, serving the building.

Your two ticks are saved too: `Emergency` on a device, `Standby` and `StandbyKind` on a circuit or a panel, in the CadCraft property sets. Nothing is written until you tick.

Each device still carries its circuit number as text, so older files and other schedules read as before.

## Let your assistant do it

With an assistant connected (Settings, Assistants, with edits allowed) you can ask for it in words: "make circuits from the labels on panel P1, give the socket circuits 16 A breakers and 2.5 mm² copper, then check them". The tools are `circuits_list`, `circuits_check`, `panel_schedule_get`, `circuit_add`, `circuit_change`, `circuit_devices_set`, `circuits_delete`, `circuits_convert`, `circuit_settings_set` and `electrical_outage` (which only reads). Each edit is one undo step, and `circuits_check` says which checks it ran and how.

:::warning
This is a design aid, not an approval. Loads are the devices' planning figures until you type real ones, no diversity is applied, the cable's route is an estimate until you type its length, and the current-carrying capacity is only as good as the table you enter. The electrician or engineer sizes the installation and checks the code.
:::

:::note
The cable has no drawn route and no shape in the model: it is a record with a length. Cable trays and conduits are drawn and checked for fill in the **Cables** tab.
:::

## Distribution systems and building demand

The **Low-voltage calculation** add-on keeps the project's distribution systems and wire types and works out the building's demand. It has its own boards and circuits: to start from the circuits above, use **Exchange with other tools** in its tab, then **Read circuits from the model**. Its help, **Low-voltage calculation: getting started**, has the details.

1. Switch on **Low-voltage calculation** and a rule pack (United States or United Kingdom) in {{ui:Settings}} › {{ui:Add-ons}}, and open the add-on's tab.
2. Under **Electrical settings**, choose the pack and press **Fill from this rule pack**. This fills the distribution systems (voltage, phases, earthing) and wire types, and also sets the add-on's limits and demand factors. Edit them or add your own.
3. Choose a system for the supply and for each board.
4. Give each load a kind, then open **Building demand** (there is also a command of that name). It shows connected load, factor, clause and demand for each kind, for each board and for the building, and saves them as a CSV.

The United States demand factors are from the 2017 edition of the National Electrical Code. For a house, choose the type of building Dwelling unit, optional method, type the floor area and the number of small-appliance and laundry circuits, and the loads are pooled: the first 10 000 VA in full, the rest at 40 %, and only the larger of heating and cooling counts. The United Kingdom pack holds none: every load counts in full unless you type your own factor. One supply is taken, and a transformer between two systems is not calculated. This is an aid for an engineer to check, not an approval. In the lab.

Each panel and its circuits also show as a tree in the Systems browser: see [Systems browser](topic:systems-browser).
