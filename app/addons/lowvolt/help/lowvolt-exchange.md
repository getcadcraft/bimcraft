---
title: Low-voltage calculation: exchange with BimCraft and the Electrical add-on
summary: Read panels and circuits from a BimCraft model or from the Electrical add-on's drawing, see what differs, and send breaker ratings and cable sizes back. The same ids both ways, so nothing is doubled.
section: tasks
order: 2
keywords: exchange, panels, circuits, cables, loads, BimCraft, Electrical add-on, ids, differences, single-line diagram, elecx
---

## The idea

One file format carries panels, circuits, cables and loads. Every object keeps the id it got where it was first made, and things are matched by id only. A circuit you renamed in BimCraft shows here as one changed name, never as a second circuit.

## In BimCraft

1. Make the model's circuits in the {{ui:Calculations}} pane, **Circuits**.
2. In the **Low-voltage calculation** tab open **Exchange with other tools** and press **Read circuits from the model**.
3. A list shows every difference: new boards, circuits and loads, and each changed figure with its old and new value. Untick what you do not want and press **Take the ticked differences**.
4. Set the supply, the devices' curves and the cable details the model does not hold, and read the result.
5. Press **Write sizes to the model**. For circuits the model already has, the breaker rating, conductor size, material, typed length and voltage are written to the same circuits in one undo step. A circuit that exists only in the calculation is counted and left for you to add in BimCraft.

## In CadCraft

- **Read from the Electrical add-on** takes the boards and circuits of the open drawing's installation plan, the same way, as differences. The Electrical add-on must be switched on.
- **Send sizes to the Electrical add-on** puts breaker ratings and cable sizes back on the circuits' labels.
- **Draw the single-line diagram** draws the tree on LV- layers as ordinary lines and text in one undo step. It does not follow later changes: press **Remove the diagram** and draw again.

## As a file

**Save an exchange file** writes a `.elecx.json` file; **Open an exchange file** reads one from any of the three tools and shows the differences before anything changes.
