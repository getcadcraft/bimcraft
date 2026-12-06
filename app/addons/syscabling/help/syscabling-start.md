---
title: Systems cabling: getting started
summary: Put cameras, door readers, switches, speakers and controllers in the model with their ports, route each cable to its cabinet through conduit and tray, and check PoE, voltage drop, battery standby and spare ports. All of it is written into the IFC model. An aid, not an approval.
section: start
order: 1
keywords: low voltage, security cameras, access control, networking, sound, automation, PoE, power over Ethernet, voltage drop, battery standby, cable route, conduit, tray, fill, patch panel, switch, terminals, cabinet, rack, ports, IFC, IfcDistributionPort, connection list, add-on
---

## What you'll do

1. Switch the add-on on in {{ui:Settings}} › {{ui:Add-ons}}, then open the **Systems cabling** tab beside the model.
2. Under **Devices**, place a **cabinet or rack** first, then devices: pick a type, a level and where it goes (X, Y and the height above the level, or **Use the selected element's position**). A device in a cabinet takes the cabinet's place. Each device comes with its ports.
3. Under **Cables**, add **conduit and tray** as points, then **Route cable**: pick the device, the cabinet (or a device in it) and a cable type. The cable follows the carriers by the shortest way and gets its length, with the slack you set added.
4. Under **Checks**, read the PoE budget of each switch, the voltage drop of each run, the battery each power supply needs, and the spare ports of each panel.

## What is written into the model

Every device, cabinet, carrier and cable is an IFC element in its own class (cameras and speakers are audio-visual appliances, switches communications appliances, readers and detectors sensors, door locks actuators, controllers and alarm panels control elements, power supplies transformers, cabinets electric distribution boards, carriers cable carrier segments, cables cable segments). Each port is an `IfcDistributionPort` nested on its element, and each wired connection is an `IfcRelConnectsPorts`. A distribution system (security, data, sound and so on) groups what belongs to it. Our own facts are in the `CadCraft_Syscabling` property sets. Save the model and open it again: the same devices, ports, cables and connections come back.

## Wiring inside a cabinet

A cable lands on a terminal or a jack of the cabinet. Under **Wire inside a cabinet**, join that terminal to a port of a device in the cabinet (a switch port, a controller input, a supply output). The checks follow the wire from the device to the switch or the supply, so the PoE budget and the battery see the whole run.

To open a cabinet from the model and follow a terminal to the controller input or switch port, see [Systems cabling: open a cabinet, down to the terminal and the controller input](topic:syscabling-cabinet). For rack elevations, patch panels and switch ports, see [Systems cabling: racks, patch panels and switch ports](topic:syscabling-rack).

## Your own figures

Every figure on a type is a starting figure. Open a device in the list and type its real draw, supply volts or battery: what you type wins. The figures behind the checks (the drop you allow, battery hours, spare ports to keep) are on the **Checks** tab, each marked as a starting figure until you change it, and are saved on the project. They are not code requirements: rules differ by country and by system.
