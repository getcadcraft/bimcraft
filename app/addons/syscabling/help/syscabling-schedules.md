---
title: Systems cabling: schedules, riser diagram and Library items
summary: Read the connection list, the cable schedule, a termination sheet per cabinet and a riser diagram straight from the IFC model, save them as CSV, SVG or DXF, print them, and turn generic Library items for cameras, readers and switches into devices with their ports.
section: start
order: 2
keywords: cable schedule, connection list, termination sheet, riser diagram, CSV, SVG, DXF, print, schedule, Library, generic items, camera, reader, switch, patch panel, ports, low voltage, systems cabling
---

## What the Schedules tab shows

Open the **Systems cabling** tab beside the model, then **Schedules**. Everything on it is read from the IFC model each time it is drawn, so it always matches the model: route a cable, wire a terminal inside a cabinet or undo a step and the lists change with it. Nothing is kept anywhere else.

- **Connection list**: one row per cable with the device and its port, where the cable lands (a terminal or jack in a cabinet), the active port at the far end, its length and what it runs in. The far end is followed through terminals, jacks and patch panels, so a camera shows the switch port it ends on. A cable that is landed but not wired inside yet says **Not wired inside yet**.
- **Cable schedule**: one row per cable with its type, from, to, length and cabinet, and the totals by cable type.
- **Termination sheet**: one per cabinet or rack. Each terminal or jack with the cable landed on it, the device at the other end of that cable and what the wire inside joins. A cable landed straight on a device in the cabinet is listed too. Spare points are counted, not listed.
- **Riser diagram**: each level is a band, the highest at the top. Cabinets and racks show how many devices sit in them, devices outside a cabinet are boxes, and a line is the cables of one system between two boxes (the number says how many).

## Taking them out

Each block has **Save as CSV** (the riser has **Save as SVG** and **Save as DXF**). The CSV holds every column, not only the six the panel can show. A cell that would begin like a formula gets a leading quote, so a spreadsheet never runs it. **Print view** opens one page with all of it set for paper.

## Library items that come with ports

The Library has generic items for cameras, card readers, door hardware (electric strike, door contact, exit button), a door controller, an intercom station, a ceiling speaker, an amplifier, a network video recorder, network switches, a patch panel, a programmable controller and a relay module. They are named "Generic cabled …". Each carries the device type it stands for. Place one in the model like any Library item. With the add-on on, the **Library items placed in the model** block on the Schedules tab lists the ones that are not devices yet; **Give … placed items their ports** makes each a device with exactly the ports of its type, in one undo step. The element you placed stays as it is.

The sizes and port counts are typical, generic figures, not a maker's data. Type the real draw, supply volts and port counts on the device.
