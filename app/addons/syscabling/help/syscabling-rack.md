---
title: Systems cabling: racks, patch panels and switch ports
summary: Draw each rack as an elevation in rack units, put switches, patch panels, recorders and power in their units, save the elevation as SVG or DXF, and read the patch-panel schedule and the switch-port schedule with what each port feeds, the length and the PoE.
section: start
order: 4
keywords: rack, rack elevation, rack unit, patch panel, patch panel schedule, switch port schedule, PoE, jack, SVG, DXF, CSV, network, low voltage, systems cabling
---

## What you'll do

See a rack as it will be built, put each device in its unit, and take out the patch-panel schedule and the switch-port schedule. Everything is read from the same connections as the cable list, so it always matches the model.

## Open a rack

1. Open the **Systems cabling** tab, then **Rack**. A rack is a rack or cabinet type with rack units, placed on the **Devices** tab.
2. Choose the rack, or select it (or a device in it) in the model and press {{ui:Use the selected element}}. {{ui:Select … in the model}} selects the rack in the model.

## The elevation

{{ui:Rack elevation}} draws the front of the rack, with unit 1 at the bottom. One unit is 44.45 mm, and a device is as many units tall as its height comes to, at least one. Click a device in the drawing to select it in the model. A line says how many units are used and free, how many devices are placed, and the power draw typed on them.

Under the drawing, words list what is wrong: two devices that share a unit, a device that runs past the top, and a device in the rack that has no unit yet.

{{ui:Save as SVG}} and {{ui:Save as DXF}} save the elevation.

## Put devices in their units

Under {{ui:Units}}:

- Choose a device (one of this rack, or one in no cabinet) and the lowest unit it takes, and press {{ui:Place in the rack}}. A device that already has a unit moves. A unit that would overlap another is refused.
- {{ui:Fill the units}} gives each device without a unit the first free spot from the bottom: power supplies, then recorders, then switches, then patch panels. It is a starting order, not a rule; it says how many were placed and how many did not fit.
- {{ui:Take out of its unit}} on a row frees the device's unit.

Each is one undo step, and the units are saved in the model.

## Patch panels

{{ui:Patch panels}} lists, for each jack, the rear cable (its source and length) and the patch cord on the front and the port it goes to, and says how many jacks are connected and how many are spare. {{ui:Save the list as CSV}} saves it.

## Switch ports

{{ui:Switch ports}} is the schedule of one switch: the switch is any device that is not passive and has four or more RJ45 or SFP ports. Choose the switch to see, for each port, what it feeds (the device at the far end, and the patch panels the cable goes through), the cable length and the PoE type and watts. A line gives the ports connected, the spare ports, the ports that power a device, and the PoE allocated against the switch's budget. {{ui:Save the list as CSV}} saves it.

From the Cabinet tab, {{ui:Show the switch port}} on a terminal opens that port here.

## Common mistakes

- **"No rack in the model yet."** Place a rack type on the **Devices** tab.
- **A device does not take a unit.** Its height needs more units than are free above the unit you chose, or it overlaps another device.
- **"No switch in the model."** A switch needs four or more RJ45 or SFP ports.

## Next

- [Systems cabling: open a cabinet, down to the terminal and the controller input](topic:syscabling-cabinet)
- [Systems cabling: schedules, riser diagram and Library items](topic:syscabling-schedules)
