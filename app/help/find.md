---
title: Find elements by class, name or property
summary: Find every element that matches one or more rules — its class, name, type, storey, material or any property value — pick them all, and keep the rules as a named search set.
section: tasks
order: 22
keywords: find, search, filter, query, rule, search set, selection set, saved search, property, value, class, material, pick all
---

## What you'll do

Pick every element of one kind or with one value in a single step: every door, every wall on Level 2, every element whose fire rating is EI60, every wall that costs more than a set amount.

## Steps

1. Open an IFC model.
2. Open {{ui:Find}} in the left panel.
3. In the first rule, choose a property (the element's own ones first, such as {{ui:Class}} and {{ui:Storey}}, then the model's property sets), how to compare, and a value. The value box suggests the values the model has.
4. To narrow it down, click {{ui:Add a rule}}. Choose {{ui:Every rule}} to need all of them, or {{ui:Any rule}} for one of them.
5. Click {{ui:Find}}, or press {{key:Enter}} in a value box. What matches is picked.
6. To keep the rules, click {{ui:Save as a set}}, type a name and click it again. Click a set's name later to find with it.

## What you should see

- The matches picked in the 3D view and the model tree, and {{ui:Properties}} saying how many by class. Press {{key:I}} to show only them, {{key:H}} to hide them.
- Words match without caring about capitals. Numbers compare as numbers: "is more than 1000" means the value, not the text.
- {{ui:has a value}} and {{ui:has no value}} need no value; they find what is filled in, or missing.
- Saved sets stay in this browser for every model you open.

## Work on what you found as a table

Click {{ui:Table}} next to {{ui:Find}} (or the table button beside a saved set) to see what was found, one row each, in a table you can type in. You do not need a schedule or a spreadsheet first.

1. The first columns are {{ui:Name}}, {{ui:Type}}, {{ui:Level}} and {{ui:Mark}}. Click {{ui:Columns}} to add or remove any other: {{ui:Class}}, {{ui:Material}} (the name of the element's material, or the materials of its layers), {{ui:Height}}, {{ui:Thickness}}, {{ui:Width}}, {{ui:Depth}} and every property the found elements have. Type in the search box to narrow the list. The columns you choose are remembered for each saved set.
2. Double-click a cell, or press {{key:F2}} or {{key:Enter}}, and type. {{key:Enter}} saves, {{key:Esc}} leaves, {{key:Tab}} goes to the next cell that can be typed in. Paste a block copied from a spreadsheet into a cell to fill the cells below and to the right.
3. To fill a value down, click the cell that holds it, press {{key:Shift}}+{{key:Down}} to pick the cells below, and press {{key:Ctrl}}+{{key:D}}.
4. Click a column heading to sort. Type in the box under a heading to filter: words match anywhere, {{key:=}} means exactly, {{key:<}} and {{key:>}} (also `<=` and `>=`) compare numbers, `!` excludes.
5. Click a row: the element is picked and shown. The element picked in the view marks its row.
6. {{ui:Excel}} and {{ui:CSV}} save exactly the columns and rows shown. The file can be changed and read back with {{ui:Properties from spreadsheet}}. {{ui:Parquet}} saves the same columns and rows as a Parquet file for data tools; it cannot be read back.

Every edit goes in through the same writer as {{ui:Properties from spreadsheet}}: the elements keep their ids, and a value an element takes from its type is written to the element only. Each typed cell, each paste and each fill down is one step for {{ui:Undo}}. The line under the table counts what changed and what was not written, and why.

Gray cells cannot be typed in: the class, level and type of an element, computed quantities and read-only values, and a material or size that is set somewhere else. Point at one, or click it, to see why. A pinned element's row shows a pin; it cannot be moved or deleted, but its properties are typed in as usual. Found elements of a linked model, or of another open model, are listed with every cell gray and the model's name as the reason: they are shown for reference and never changed here. Search again and the table follows; a deleted element's row goes.

To have every element in the table, click {{ui:Everything in the model}} above the saved sets. It lists every element {{ui:Find}} searches (rooms are not elements). The table holds up to 20,000 elements and draws the first 1,000 rows.

### Replace

{{ui:Replace}} in the table's bar finds and replaces text in the cells. For example, list every door, type `D-` in {{ui:Find}} and `DR-` in {{ui:Replace with}}, and choose {{ui:Mark}}: the line reads "14 cells in 14 elements will change". {{ui:Replace all}} writes them as one step, so one {{ui:Undo}} puts all of them back.

- {{ui:In}} is {{ui:Every text column shown}} or one of them: {{ui:Name}}, {{ui:Mark}}, {{ui:Material}} and properties that hold text. Numbers, yes/no values, the sizes, {{ui:Type}}, {{ui:Level}} and {{ui:Class}} are left out.
- The text is plain text: characters such as `.`, `*`, `(` or `$` stand for themselves. Every match in a cell is replaced. Spaces at the ends of the result are dropped, as when you type a value.
- {{ui:Match case}} tells capital and small letters apart. {{ui:Whole cell}} changes only cells that are exactly the text.
- Every row that passes the filters is replaced in, also rows past the first 1,000 drawn. Filter first to narrow it.
- Cells that cannot be changed are left as they are and counted with the reason: a pinned element, an element of a linked or another model, a read-only value, a material set in a type's layers, or a result too long for the cell.
- {{key:Enter}} in a box does not replace; only the button does. {{key:Esc}} closes the row.
- More than 2,000 cells at once asks you first.

## Type materials and sizes

The schedules take the same typing: see [Lay out, save and export a schedule](topic:schedule-layouts#materials-and-sizes).

Add {{ui:Material}}, {{ui:Height}}, {{ui:Thickness}}, {{ui:Width}} and {{ui:Depth}} with {{ui:Columns}}. Lengths are shown and read in the unit picked in the toolbar; you can also type the unit, such as `3.2 m`. Each size is written the same way as in {{ui:Properties}}, so joined walls, doors and windows follow. A typed cell, a paste or a fill down is one step for {{ui:Undo}}.

- **Material.** The value box suggests the project's materials. A name that exists is used; a new name makes a material. Only an element with one material can be typed in: for one made of layers, change the layers in its type.
- **Walls.** {{ui:Height}} and {{ui:Thickness}}. A wall that follows a level above keeps following it, with its top offset changed.
- **Floor slabs.** {{ui:Thickness}}, unless the floor has a type that sets it.
- **Columns and beams.** {{ui:Width}} and {{ui:Depth}} of a rectangle section; a round column takes its diameter in {{ui:Width}}. A steel section or drawn profile is changed in {{ui:Properties}}.
- **Doors and windows.** {{ui:Width}} and {{ui:Height}}.
- **Placed furniture and fixtures.** {{ui:Width}}, {{ui:Depth}} and {{ui:Height}}, where the family has that size and does not work it out from others.

**A value that belongs to a type.** When the material, a wall's thickness or a furniture size comes from a type that other elements share, you are asked: change all elements of the type, or only the ones you edited. A paste or fill down asks once. If you choose the whole type, give its elements one value: two different values for one type are not written. A wall or floor type you did not make yourself is not changed: a copy with the new material is made and used.

A value an element cannot take (zero, a word where a length belongs, a wall thinner than its other layers) is not written, and the line under the table says why. The rest of a paste still goes in.

## Common mistakes

- **Nothing is found.** A rule needs a value it can match: look at the suggestions in the value box.
- **A property is missing from the list.** No element with a shape in this model has it.

## Next

- [Color elements by a property](topic:color-by-property)
- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [Ask the model a question with Query](topic:query)
- [Tags and schedules](topic:tags-and-schedules)
