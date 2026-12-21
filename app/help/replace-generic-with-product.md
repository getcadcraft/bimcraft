---
title: Replace a generic object with a real product and keep purchase data
summary: Swap a generic valve, pump or item for the product you will buy, see what differs before you do, and keep supplier, price and lead time in the purchase list.
section: tasks
order: 64
keywords: order number, ordered, due date, received, late, on order, replace, swap, generic, product, manufacturer, valve, pump, equipment, compare, size, connections, ports, bom, bill of materials, purchase list, price, lead time, delivery time, supplier, part number, quote
---

## What you'll do

Early in a design you place generic objects: a gate valve on a pipe, a generic pump, a placeholder from the Library. Later you pick the product you will buy. BimCraft puts that product in the generic's place, tells you first what differs (size, connections, ratings), keeps the runs connected, and carries the purchase data (supplier, part number, price, lead time, product page) into {{ui:Schedules}} › {{ui:Purchase list}}.

You choose the product. BimCraft compares what the two say about themselves; it does not look anything up in a shop.

## Replace a Library object

1. Pick the placed object in the model.
2. In {{ui:Properties}}, click {{ui:Swap item…}}. The {{ui:Library}} tab opens.
3. Find the product (in {{ui:My objects}}, the Library or {{ui:Files…}}) and click its card.
4. Read {{ui:Compared with …}} at the top of its details: a different class, a width, depth or height more than 5 mm (or 5 %) apart, a connection of another size, system or flow direction, a connection the product does not have, and electrical or plumbing values that differ. A connection that would be left open is shown in red.
5. Click {{ui:Swap … to this}}. Its place, item number, quantity and notes stay.

## Replace a generic MEP piece of equipment

1. Bring the product in as a family first: {{ui:Build}} › {{ui:Families}}, then {{ui:Import a model}}, give its connections, choose {{ui:Equipment}}. See [Use a manufacturer's valve or equipment model](topic:pipe-specs).
2. Pick the generic pump, fan or tank on the plan.
3. In {{ui:Properties}}, under {{ui:Replace with}}, choose the family. The comparison shows under it.
4. Click {{ui:Replace}}. Its place, turn, level and tag stay, its class becomes the class the family stands for, and runs fixed to a connection of the same name stay fixed to it.

## Replace a valve on a pipe

1. Pick the pipe or duct run.
2. In {{ui:Properties}}, beside the valve, open {{ui:Replace with…}} and choose another kind or a manufacturer's family.
3. It goes in at the same place on the run. If the family's connections are not the run's size, the status line says so.

## Purchase data

1. Pick the placed product (or several).
2. In {{ui:Properties}}, open {{ui:Purchase}} and fill in what you know: supplier, part number, unit price, currency (USD, EUR …), lead time (`14`, `3 weeks`), product page, quote date.
3. Tick {{ui:The same for every placement of this object}} to give every copy the same figures.
4. Click {{ui:Save purchase data}}. It is one undo step.

A valve family keeps its purchase data on the family: every one of it in the model has it.

When a product's own file already carries a price, part number, lead time or product page (an IFC with those properties), they are filled in when you place it. Swapping to another product takes its data, never the old one's; a newer version of the same object keeps what you typed.

## The purchase list

{{ui:Schedules}} › {{ui:Purchase list}} has one line per product: quantity from the model, unit price, line total, the longest lead time, supplier, part number and product page. Totals are given per currency, never added across currencies. Generic valves are listed too, with no price, so you can see what is still to be chosen. Click a line to pick its elements; download it as CSV like any schedule.

## Follow an order

*In the lab build (0.16).* Under {{ui:Properties}} › {{ui:Purchase}}, the group {{ui:Order}} keeps what happened to the pieces you picked: {{ui:Order number}}, {{ui:Ordered}}, {{ui:Due}} and {{ui:Received}} (dates are year-month-day). Type the order number and the order date, and the due date fills itself with the order date plus the lead time in calendar days; a due date you type is never replaced, and it cannot be before the order date. A received date without an order date is fine (bought over the counter). Click {{ui:Save purchase data}}; it is one undo step.

The order belongs to the placements you picked, not to the product: {{ui:The same for every placement of this object}} copies the supplier and price to the other placements but leaves their order data as it is, and an object kept in My objects never carries an order, so a placement made next month starts as not ordered.

In {{ui:Schedules}} › {{ui:Purchase list}} each line adds Order (the order numbers), Ordered (for example 12 of 12), Due (the earliest due date still waiting), Received (for example 8 of 12) and Status:

- **To order**: nothing is ordered.
- **Part ordered**: some of the quantity is ordered.
- **On order**: all ordered, none received.
- **Part received** and **Received**: some, or all, have come.
- **Late**: the due date is before today and not everything has come. The word is in the line, and the line is marked.

The choice {{ui:Show}} above the list keeps the lines of one state (All, To order, On order, Late, Received); the CSV follows what is shown. Under the list one line gives the money to order, on order and received per currency, which add up to the list's total, and the number of late lines.

A valve family keeps its purchase data on the family, so there is no single placement to order: it has no Order group, and its Status stays blank. Nothing is sent to a supplier: these are your own notes, kept in the file (CadCraft_Purchase).

## Common mistakes

- **"A connection would be left open".** The product has fewer connections than the generic, or none of the same kind. Replace anyway only if you will reconnect the runs.
- **A run comes loose after Replace.** Runs stay fixed to a connection with the same name. Name the family's connections like the generic's (`in`, `out`) when you set up its ports.
- **Totals that do not add up across suppliers.** Different currencies are totaled apart. Use one currency if you want one total.
