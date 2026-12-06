---
title: Fluid power 3D: first steps
summary: Link a circuit, place its parts, make hoses between the ports and read the hose schedule.
section: tasks
order: 1
keywords: fluid power, hydraulic, hose, circuit, ports, schedule, cut length
---

## Before you start

Switch the add-on on in Settings, Add-ons, and open the **Fluid power 3D** tab. The add-on writes into an IFC4 model; if yours is not, the tab says so. It is a drafting aid, not an engineering approval: have the design reviewed by an engineer.

## Steps

1. Under **Circuit**, choose a circuit file or press **Try the example circuit**. The circuit is kept in the model.
2. Press **Place parts from the circuit**. Each part with fluid ports gets a generic body, laid out on a grid, with its ports. Move them with BimCraft's own Move.
3. Choose a hose type and size and the end fittings, then **Make hoses**. One hose is made for each connection of each net.
4. Read the table of hoses and the **Hoses schedule**. **Download CSV** gives a file with the units in the headers.

## When a hose does not fit

A hose that cannot keep its minimum bend radius is still drawn, with an error in Problems. Turn an end fitting (Turn A or Turn B), or move a part, then press **Update hoses**. A fixed length that is too short gives the shortest length that works.

The hose is a drawn shape of the chosen length, not a computed sag. The tables hold generic example values, not any maker's data.

## When the diagram changes after you sent it

If you change the diagram after sending it (for example the relief valve from 120 to 60 bar), CadCraft's Fluid power 3D panel says **The diagram changed after the circuit was sent to 3D** and offers **Send again**. BimCraft says the same above the link section and the schedules, because the parts, hoses and schedules there are still from the older circuit. Send the circuit again from CadCraft, press **Update from circuit**, then **Update hoses**.

## Parts that are not placed

When you send, CadCraft names any part that will not be placed in 3D and why. A part that has only a shaft port, such as a prime mover, has nothing for a hose to join, so it stays out. BimCraft lists the same reason in the Parts table and after **Place parts**.
