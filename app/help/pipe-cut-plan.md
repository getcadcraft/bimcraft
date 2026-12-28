---
title: Pipe cut plan and purchasing list
summary: Split the drawn pipes into the stock lengths you can buy, with couplings or welds where they are split, cut them from your workshop offcuts first and then from new pipe, and download a purchasing list and a cut list as CSV.
section: tasks
order: 41
keywords: stock length, commercial length, cut list, cutting plan, cutting optimization, nesting, offcut, kerf, coupling, weld, purchasing list, buy pipe, workshop, fabrication, waste
---

## What you'll do

Find out how much pipe to buy for the model and how to cut it: which piece comes out of which stock length, what is joined, and what is left over.

## Make the plan

1. Draw your pipes.
2. Open {{ui:Build}} and click {{ui:Pipe cut plan}}. The same button is on the Pipe tool's bar.
3. For each material and size, enter the **stock lengths** your supplier sells (several are allowed, separated by semicolons), how split pipe is **joined**, and the **offcuts** you already have, one length each.
4. Set the saw kerf, the trim taken off each stock length, an allowance added to each end of each piece (negative shortens), the shortest leftover worth keeping and the shortest piece a split may leave.

The lists follow what you type. {{ui:Save settings to the model}} keeps the settings in the model file as one change.

:::note
The stock lengths the plan starts with are only starting values, not any manufacturer's figures. Enter your own.
:::

## What you get

- The **purchasing list**: stock lengths to buy, couplings for the splits (welds are not listed as parts; pipe with its own socket adds no coupling), and the elbows, tees, reducers and valves in the model.
- The **cutting plan**: each stock length drawn with its pieces, reusable offcuts and waste. Offcuts from your workshop are used first.
- {{ui:Export purchasing list (CSV)}} and {{ui:Export cut list (CSV)}}. The cut list names each piece, its cut length, the stock piece it comes from, its place in the order of cuts, its system, level, run and element, and the leftover.

## What it does not do

- The pipes in the model are not changed: joints from splitting are not drawn in 3D or written to IFC.
- Straight pipe is planned as drawn between fittings. Set the end allowance for insertion or thread depth; fitting dimensions are the model's generic ones unless your pipe spec gives them.
- No prices, article numbers, nipples or unions, tool clearances or installation order.
- Ducts have their own {{ui:Duct cut list}}.
