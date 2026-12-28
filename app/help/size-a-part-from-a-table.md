---
title: Size a part from a table
summary: Make a pipe bend family whose outside diameter is read from a size table, make a type per row and place three sizes.
section: tasks
order: 39
keywords: size table, size tables, lookup table, from a table, tables tab, pipe sizes, catalog sizes, types from a table, nominal size, outside diameter, next lower, next higher, between, interpolate, family editor, type catalog, make parameters, lookup, lookup formula
---

In this walkthrough you make a small pipe bend whose outside diameter comes from a table of sizes, as a maker's catalog lists them. You then make one type per row of the table and place three of them. This is in the lab. The steps name the ribbon tabs of the PRO-cad1 Ribbon layout; in the other layouts {{ui:Families…}} is under {{ui:Build}}.

Start with a model open, or a new building, in millimeters.

## Make the family

1. Choose {{ui:Insert}} › {{ui:Load Family}} (in other layouts, {{ui:Build}} › {{ui:Families…}}). The list of families opens.
2. Click {{ui:New family}}. Type the name `Pipe bend`, keep the category {{ui:Other}} and click {{ui:Make it}}. The family editor opens.
3. On the {{ui:Parameters}} tab, choose the kind {{ui:Number}}, click {{ui:Add a parameter}} and name it `Nominal`. Give it the default `50`.
4. Choose the kind {{ui:Length}}, click {{ui:Add a parameter}} and name it `Outside`. Give it the default `60`.
5. On the {{ui:Solids}} tab, click {{ui:Sweep}}. In {{ui:Radius}}, type `Outside / 2`.
6. Click the box the family started with, then click {{ui:Remove the solid}}. The bend is left.

## Paste the table

Type these four rows in a spreadsheet and copy them:

| DN | OD | Wall |
|---|---|---|
| 40 | 48.3 | 3.2 |
| 50 | 60.3 | 3.6 |
| 80 | 88.9 | 4.0 |

1. On the {{ui:Tables}} tab, click {{ui:New table}} and give it the name `Pipe`.
2. Click {{ui:Paste cells}}. If a box opens, paste into it and click {{ui:Put into the table}}. `DN` is read as a number column, `OD` and `Wall` as lengths.

## Read the outside diameter from the table

1. On the {{ui:Parameters}} tab, click the table button ({{ui:From a table}}) beside the formula box of `Outside`.
2. Check the choices under the parameter: the table `Pipe`, the read column `OD`, and the key column `DN` equal to the parameter `Nominal`. `Outside` now reads `60.3`.
3. Set the default of `Nominal` to `65`. With {{ui:Match}} on {{ui:Exact}}, no row fits, so `Outside` keeps its own default and a line says why.
4. Choose {{ui:Between}}. `Outside` reads `74.6`, half way between the rows for 50 and 80. {{ui:Next lower}} gives `60.3` and {{ui:Next higher}} gives `88.9`.
5. Choose {{ui:Exact}} again and set `Nominal` back to `50`.

## Make a type per row

1. On the {{ui:Tables}} tab, click {{ui:Make types from this table}}.
2. Open the {{ui:Types}} tab. There is a type for each row, named `40`, `50` and `80`, with `Nominal` filled in from the table.
3. Click {{ui:Save the family}}.

## Place the sizes

1. Open the families again, open `Pipe bend` and click {{ui:Place}}. A bar above the plan shows the family and its size.
2. Choose the size `40` and click on the plan. Choose `50` and click beside it, then `80`. Press {{key:Esc}} to stop.
3. Look at them in 3D. Each bend is as thick as its row of the table says.

## Let the table make the parameters

You can also start from the table and have the parameters made from its columns. This is in the lab.

1. Make another new family, named `Pipe sizes`. On the {{ui:Tables}} tab click {{ui:New table}}, give it the name `Pipe`, then paste these seven rows (the first names the columns):

| DN | OD | Wall | Class |
|---|---|---|---|
| 40 | 48.3 | 3.2 | A |
| 50 | 60.3 | 3.6 | A |
| 80 | 88.9 | 4.0 | A |
| 40 | 48.3 | 5 | B |
| 50 | 63 | 5 | B |
| 80 | 95 | 6 | B |

2. Click {{ui:Make parameters}}. `DN` is ticked; tick `Class` too. The line under the boxes reads "Rows are picked by: Class, DN." Click {{ui:Make them}}. Four parameters are made: `Class` and `DN` you type, `OD` and `Wall` are read from the table.
3. Click {{ui:Make types from this table}}. There are six types, from `A 40` to `B 80`.
4. On the {{ui:Parameters}} tab, add a {{ui:Length}} parameter named `Inner` and type this formula for it:

`lookup("Pipe", "OD", Class, DN) - 2 * lookup("Pipe", "Wall", Class, DN)`

5. On the {{ui:Types}} tab click a cell in the row `A 50`, then go back to {{ui:Parameters}}: `Inner` reads `53.1`. For `B 80` it reads `83`.

## Good to know

- With more than one key, {{ui:Match}} applies to the last key only. The keys before it match exactly, and words always do.
- BimCraft never works out a value beyond the ends of a table.
- A table can also be read from a file with {{ui:Open CSV}}. The limits and the rest of the choices are in [Size tables](topic:family-editor#size-tables).
