---
title: Systems cabling: open a cabinet, down to the terminal and the controller input
summary: Pick a cabinet or rack in the model, see its panel layout with every terminal shown as landed, wired or free, click a terminal to follow its cable to the field device and on to the controller input or switch port, change the landing and the wire, and save the layout and the lists.
section: start
order: 3
keywords: cabinet, panel layout, terminal, terminal strip, controller input, I/O list, switch port, land cable, wire, unwire, control panel, low voltage, systems cabling, SVG, DXF, CSV
---

## What you'll do

Start at the cabinet in the building model and follow one cable all the way down: the terminal it lands on, the device in the field it comes from, and the controller input, switch port or power supply the wire inside the cabinet goes to. Then go back up to the device in the model.

## Open a cabinet

1. Open the **Systems cabling** tab beside the model, then **Cabinet**.
2. Choose the cabinet or rack in the list. Or select a cabinet, a device in it, a device with a cable to it, or a cable in the model, and press {{ui:Use the selected element}}: its cabinet opens.
3. {{ui:Select … in the model}} selects the cabinet itself in the model, so the plan and the 3-D view show it.

A line under the list counts the terminals: how many have a cable landed, how many are wired inside, how many are spare, how many cables end here and how many controller points are wired. If the one you picked is a rack, the tab says so and {{ui:Open the Rack tab}} takes you to its elevation: see [Systems cabling: racks, patch panels and switch ports](topic:syscabling-rack).

## The panel layout

{{ui:Panel layout}} draws the front of the cabinet at its size, with the devices on rails and the terminals colored by what is connected: cable landed and wired inside, cable landed with nothing wired inside, wired inside with no cable, or free. A legend sits under it. The drawing is made again from the model each time and is not stored in the file.

- Click a terminal to follow it.
- Click a device to select it in the model.
- Anything that does not fit, collides, overhangs or runs past a rail is listed under the drawing in words. A device that does not fit is left out of the drawing and named.
- {{ui:Save as SVG}} and {{ui:Save as DXF}} save the drawing; {{ui:Save the list as CSV}} saves the terminals.

## Follow a terminal

{{ui:Terminals}} lists every terminal and jack as a button; the color shows its state. Pick one to see:

- the cable landed on it, with its length, size and cores, and the field device and port at its far end ({{ui:Select … in the model}} goes back up to that device);
- where the wire inside goes: a controller point, a switch port, a jack, a power supply output or another device port, with its name and port.

From there you can jump on: {{ui:Show the controller point}} opens the controller input or output in the I/O list below, and {{ui:Show the switch port}} opens the switch port on the Rack tab.

To add spare terminals, give a number and press {{ui:Add}} next to {{ui:Add terminals}}.

## Change a landing or a wire

Each change below is one undo step.

- **Wire it:** with a terminal that has no wire, choose a port of a device in this cabinet under {{ui:Wire this terminal to}} and press {{ui:Wire it}}.
- **Remove the wire inside:** press {{ui:Remove the wire inside}}.
- **Move the cable:** under {{ui:Land the cable on}} choose another terminal and press {{ui:Move the cable}}. The wire inside goes with the cable, so the controller point or switch port keeps its cable.

{{ui:Cables that end here}} lists every cable that ends in the cabinet and where it lands. A cable that ends on a device port is not on a terminal; press {{ui:Land}} with a terminal chosen and the terminal is wired to that port.

## Controller points and the I/O list

{{ui:Controller points}} lists, for the controller you choose, each input, output and relay with its address, the terminal and the field device. Addresses count up in the order of the controller's points: inputs, outputs and relays, then analog inputs, as IEC 61131-3 direct addresses. They are a first list: your program's own addresses win. {{ui:Save the I/O list as CSV}} saves it.

## Findings

{{ui:Findings}} lists what is open: a cable landed with nothing wired inside, a wire with no cable, a cable that lands straight on a device, a cable that does not reach a device at its far end, and a controller point with nothing wired to it. A cabinet with none says every terminal that has a cable is wired and every controller point is wired.

## Common mistakes

- **"No cabinet or rack in the model yet."** Place one on the **Devices** tab first.
- **A device is missing from the drawing.** It does not fit in the cabinet. The note under the drawing names it.
- **{{ui:Use the selected element}} says there is no cabinet.** The element is not in a cabinet and has no cable to one.

## Next

- [Systems cabling: racks, patch panels and switch ports](topic:syscabling-rack)
- [Systems cabling: schedules, riser diagram and Library items](topic:syscabling-schedules)
