---
title: Type naming rules: getting started
summary: Name wall, floor, roof, ceiling, door, window and other types, model groups, views, section lines, elevation markers and sheets from rules, check every old and new name, then rename in one undo step. Rule sets are JSON files a team can share.
section: start
order: 1
keywords: sheet numbers, sheet names, view names, section names, group names, running number, type names, naming rules, rename types, wall types, layers, thickness, merge layers, duplicates, colour names, rule set, json, admin lock, run on open, type-naming, add-on, color names
---

## What you'll do

1. Add **Type naming rules** from the Library, then switch it on in {{ui:Settings}} › {{ui:Add-ons}}.
2. Open the **Type names** tab. Press **Metric starter** or **Imperial starter** for a first set of rules.
3. Press **Preview names**. The table lists every type a rule touches: the old name, the new name and a note. Types that already have the right name are dimmed.
4. Tick the rows you want, or use **Select all** and **Select none**, then press **Apply**. Every tick is renamed in one undo step: {{ui:Edit}} › {{ui:Undo}} gives the old names back.

## How a rule is built

There is one rule per kind of thing: walls, floors and slabs, roofs, ceilings, doors, windows and other family types, then model groups, views, section lines, elevation markers and sheets. A rule is an ordered list of parts, with an optional prefix and suffix:

- **Text**: words you type.
- **Family name** and **Current name**.
- **Property**: any value the type carries (a size, a width, a property set value). Tick **A length** to write it in the set's units and rounding.
- **Total thickness**: the sum of the layers.
- **Layers**: each layer's material and thickness, outside to inside (or the other way round), with the separator and the layout you choose. Fields: material, thickness, count, color name, function. **Merge identical neighbors** turns two plain gypsum layers of 12.5 into "2x12.5 Gypsum".

Each part has **Before** and **After** text that is written only when the part has a value, so an empty property leaves no stray dash.

- **Value from the model**: a word the model knows about the thing. A group has its level, number of members, kinds of member and member type names. A view, section line or elevation marker has its kind, level, level elevation, scale and the direction it looks. A sheet has the name and kind of its main view (the first view on it), that view's level, the sheet size, the number of views and its current number.
- **Running number**: counts the things of that kind in the order the preview lists them, from a start number, with a number of digits and a step.

## Groups, views and sheets

- **Model groups**: a group and all its placed copies share one name in BimCraft, so one row renames them all. Family groups (the families of the project browser) are not model groups and are not renamed here.
- **Views**: callouts and view copies. A plan view has no name of its own (it is called after its level), so renaming a level is not done here, and 3D views and schedules are not named views.
- **Section lines and elevation markers**: BimCraft keeps their label to 8 characters (the view is then called Section Q or Elevation 1), so the rule's result is cut at 8.
- **Sheets**: a sheet rule has two lists of parts, one for the title and one for the number. A sheet with no title parts keeps its title, and one with no number parts keeps its number. Sheet numbers must be unique: two sheets that would get one number are both flagged, and a number another sheet already has blocks the rename.

## Units, words and colors

Choose metric (mm) or imperial (inches) and the number of decimals. **Replace words** takes one pair per line, find -> replace, and is applied to the family name, property values and materials. Turn on color names to change RGB values such as #ff0000 or 255, 0, 0 into the nearest name in a small table (Red).

## Duplicates

When two types would get the same name, both rows are flagged **Duplicate**, and so is a new name that another type already has. The same goes for groups, views, section lines and elevation markers of one kind, and for sheet numbers. A flagged row starts unticked. Tick only one of a pair and it is renamed; tick both and neither is, until you change a rule.

## Share a rule set

**Export .json** saves the rules to a file and **Import .json** reads one, so a team shares one set. You can also save sets under a name in this browser.

## Admin lock

A PIN stops edits to the rules until it is typed in. It is a convenience lock, not security: the PIN is kept hashed, but the rule set is a plain text file that anyone can edit. Preview and Apply still work while the rules are locked.

## Run when a model opens

Off by default. Choose **Check the rules and keep a preview ready** or **Check the rules and rename silently**. Nothing happens for a model with nothing to change, and a silent rename is one undo step.

## What it does not do

Plan views (named after their level), 3D views and schedules have no name of their own to rename. Starter door and window kinds that are not yet types in the file are not listed until they are used. Only the name is changed (and a sheet's number): layers, sizes, members and the views on a sheet stay as they are.
