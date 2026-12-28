---
title: See the building services (Services view)
summary: One button shows pipes, ducts, cables and their devices in their system colors over a pale building, all at once or one storey at a time. Only the picture changes; the model stays as it is.
section: tasks
order: 27
keywords: services view, services, MEP, pipes, ducts, cables, trays, radiators, lights, outlets, dampers, system colors, pale building, ghost, one storey, legend, heating, water, ventilation, electrical, saved view
---

## What you'll do

See where the pipes, ducts and cables run, and what they serve, without hiding anything by hand.

## Steps

1. Open an IFC model that has building services.
2. Click {{ui:Services view}} in the toolbar (also in the {{ui:Show}} menu, or type SERVICES). The building turns pale and every service is drawn in the color of its system.
3. Use the small panel at the bottom left. The down arrow shows one storey, starting with the lowest; the arrows then step down and up. With the panel focused, {{key:PageDown}} and {{key:PageUp}} do the same. {{ui:All storeys}} brings every storey back.
4. The legend lists the systems with the number of parts on show. Click a system to hide it, and click it again to show it.
5. Click {{ui:Services view}} again. What you had hidden or isolated, the storeys you had ticked, Color by and the Structure choice are back as they were.

## What counts as a service

Pipes, ducts, cables, trays and conduits with their fittings; valves, pumps, fans, boilers, chillers, tanks, sensors, controllers and distribution boards; dampers, filters, unitary equipment, air terminals and boxes, space heaters and radiators, sanitary and waste terminals, light fixtures, outlets and switches; and anything else that belongs to a building services system or has connection ports.

## Where a color comes from

- A system has the color you gave it in the Systems browser, else the standard color of its kind.
- Equipment and devices take the system of what their ports are connected to, else the system they are assigned to. A device on two systems, such as a heat exchanger, takes the first in this order: pipe systems (cold water, hot water, drains, chilled water, heating and so on), then duct and cable systems.
- A part with no system is gray, and the panel says how many there are.

## Good to know

- A riser shows on the storey it belongs to in the file, not on every storey it passes.
- While the view is on, Color by and Structure wait, and view filter colors are not applied to services. A phase view still applies.
- With the [exploded view](topic:exploded-view) open, Services view takes the place of {{ui:Show services}}.
- With several models open, the arrows go by height over all of them.
- A saved view keeps the Services view, its storey and the hidden systems. A 3D view on a sheet shows it too. An older BimCraft opens such a view without it, and may drop it if it saves the views again.
- Changes you make with Hide or Isolate while the view is on are undone when you turn it off.

## Next

- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [Show and hide storeys, spaces and edges](topic:storeys-and-spaces)
