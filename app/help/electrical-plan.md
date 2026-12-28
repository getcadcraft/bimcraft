---
title: The electrical plan
summary: Place outlets, switches, lights, sensors, junction boxes and panels on the plan with the same symbols as CadCraft's Electrical add-on, link switches to the lights they turn on, and list devices and circuits in the schedules.
section: tasks
order: 27
keywords: electrical, electrical plan, outlet, receptacle, duplex, switch, three-way, dimmer, light, ceiling light, recessed light, downlight, motion sensor, junction box, panel, distribution board, circuit, load, watts, amps, switch leg, device schedule, panel schedule, working space, working clearance, dedicated space, panel clearance, clear space, panelboard, bottom of panel
---

## What you'll do

Draw the house's electrical plan in the model: outlets, switches and panels on the walls, lights and sensors on the ceiling. Each device is a real electrical element in the IFC file, with its tag, circuit and load, and switches remember the lights they turn on.

## Place devices

1. On a level, open {{ui:Build}} and choose {{ui:Electrical}}.
2. Choose the device: outlets (power, data, phone, audio-video), switches and sensors (a thermostat and a timer too), lights, detectors and alarms, a junction box, a panel or a sub-panel.
3. Type a **Circuit** if you know it (any name: 1, 2, A-3). Leave **Mounting height** blank for the usual height of that device.
4. Click on the plan. Outlets, switches and panels go on the face of the nearest wall, facing into the room; lights, sensors and junction boxes go on the ceiling where you click.

Devices are tagged as you place them: **R** for outlets, **S** for switches, **L** for lights, **M** for motion sensors, **J** for junction boxes, **P** for panels. Devices on a wall move with it when you move the wall.

Prefer to browse by picture? Open the **Symbol palette** from {{ui:Build}} to find a device by name, star the ones you use and place it with one click: see [The symbol palette](topic:symbol-palette).

## Link switches to lights

1. Pick a switch (or a motion sensor) and click **Link lights** in **Properties**.
2. Click each light it turns on. Click a linked light again to unlink it.
3. Press {{key:Enter}} or click **Done**.

The plan draws a dashed curve from the switch to each of its lights. A light's **Properties** shows which switches turn it on. In [Walk](topic:walk) the switch works: click it or press {{key:F}} facing it and its fittings go off and on for your visit.

## The room a device stands in

Every device knows the room it stands in. A device on a wall is in the room it faces; a ceiling device is in the room it is over. Properties shows **Room**, and the **Electrical devices** schedule has a **Room** column (number and name, such as 101 Kitchen).

It is kept up to date: rename or renumber the room, move the device, or move a wall, and the room follows in the same step. A device on the outside face of a building, or in a space that is not a room, says it is not in a room.

The room is also written into the file, in the device's property set `CadCraft_Location` (Room, RoomNumber, RoomName), so Find, Color by property and a tag schedule can use it, and so can another program. Plan symbols and elements linked to a symbol get the same set; see [Symbol palette](topic:symbol-palette).

## Space around a panel

A panel needs room around it. BimCraft draws two spaces for every panel and checks what is in them:

- The **working space**, in front of the panel, where a person stands to work on it: by default 914 mm (3'-0") deep, as wide as the panel but at least 762 mm (2'-6"), from the floor to 1981 mm (6'-6") or to the top of the panel if that is higher.
- The **dedicated space**, the panel's own width and depth from the floor to 1829 mm (6'-0") above the top of the panel, or up to the first floor or ceiling over the panel if that is lower.

On the plan both are dashed outlines; the working space also has a diagonal. They are notes on the drawing: you cannot pick them, they are not counted in schedules, and they are not written to the IFC file as elements. With the plan's Electrical tool in your hand, the 3D view shows the two as faint boxes.

**What is listed.** In the **Circuits** tab of the calculations pane, and in Problems after you click {{ui:Check}} there, each thing that is in a space is listed with the panel's tag: walls and columns, pipes, ducts and their fittings, plumbing fixtures, equipment, furniture, other built objects with a shape, and other electrical devices. Click a line to pick the panel and the thing and look at them. A crossing of 5 mm or less is not listed.

**What is not listed.** The panel's own wall; floors, ceilings and roofs; a second panel beside it on the same wall (the two share the working space); in the dedicated space, electrical things such as cable trays, conduits and other panels. Doors and windows are not checked, so look yourself at a door that swings into the working space. Things in linked models are not looked at. A wall counts as solid along its whole length, also where it has a door or other opening.

**Your own figures.** Pick a panel and, in **Properties**, type **Bottom edge above floor** to move it, or a **Working space depth** of its own (leave it empty for the project's). A deeper working space, for a higher voltage or for live parts on the other side, is for you to type: BimCraft does not know which applies. To have no spaces for one panel, type the reason in **No spaces for this panel**; the panel is then listed once as skipped, with your reason. The project's figures, and the switch **Panel spaces** that turns the outlines and findings off, are in **Limits and capacity table** in the Circuits tab; they are saved in the model.

:::note
The starting figures are commonly published dimensions of the usual rules for space around panelboards. Drawing and checking them is an aid to the design, not a code check: the authority having jurisdiction decides what applies to your installation.
:::

## Let your assistant place them

With an assistant connected (Settings › Assistants, with edits allowed), you can ask for devices in words: "put a double socket every 2 m along the living room walls, 300 mm up, on circuit 3", or "add a ceiling light with its switch by the door". The assistant uses five tools: `devices_add`, `device_change`, `lights_set`, `devices_delete` and `devices_list`. They make the same devices the Electrical tool makes, on the same walls and with the same tags, circuits, loads and heights, and each call is one undo step.

A device never gets a kind the Electrical tool does not have: an unknown kind is refused and the assistant is given the list. A socket or switch must sit within 600 mm of a wall face, like a click, or the call is refused and nothing is placed. Default heights are millimeters: 300 for sockets, 1100 for switches; a ceiling device hangs from the ceiling.

## Change and list them

Pick a device to change its tag, circuit, load (watts) and mounting height. Pick several to put them all on one circuit at once. Press {{key:Delete}} to remove one; a deleted light is taken off its switches.

A circuit can be more than a label: it can belong to a panel, with a breaker and a cable, and be checked for load and voltage drop. See [Circuits, the panel schedule and voltage drop](topic:electrical-circuits). If your walls are in a linked model, see [Use the rooms and walls of a linked model](topic:linked-models-for-services).

Lightning protection (rods, conductors and earthing) is drawn with an add-on: see [Lightning protection drawn on the roof](topic:lightning-protection).

In {{ui:Schedules}} choose **Electrical devices** for every device with its level, circuit, load, height and the lights each switch turns on, or **Circuits** for each circuit's devices, total load and current. Both are on the drawing set's schedule sheet too: see [Elevations, sections and sheets](topic:sheets).

:::note
Mounting heights and loads are planning defaults (an outlet 16" up and 200 W, a switch at 48", a ceiling light 60 W), not a design: the electrician or engineer sizes the circuits and checks the code.
:::

:::tip
The symbols are the ones CadCraft's Electrical add-on draws on installation plans, so a plan from either app reads the same.
:::

To see how far a Wi-Fi signal reaches from the access points you plan, switch on the RF and high-speed add-on (in the lab) and read its topic "Wi-Fi coverage in BimCraft".
