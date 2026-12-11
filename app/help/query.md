---
title: Ask the model a question with Query
summary: Type one line such as "select level, count, sum area from walls group by level" and get a table you can sort, group, add up, keep as a report in the file and save as CSV.
section: tasks
order: 23
keywords: query, question, ask the model, table, report, group by, sum, count, join, where, order by, csv, area per level, doors per wall, fire rating, saved report, typed line
---

## What you'll do

Ask the model something in one typed line, for example "how much wall area is on each level", and get the answer as a table. Keep the question as a report in the model file; it is run again whenever you open it.

## Steps

1. Open an IFC model.
2. Open {{ui:Query}} in the left panel.
3. Type a line, for example `select level, count, sum area from walls group by level`. While you type, the box offers kinds, fields and property names from this model.
4. Click {{ui:Run}}, or press {{key:Enter}}.
5. Click a heading to sort the table. Click a row to pick its elements in the 3D view; a grouped row picks the whole group.
6. To keep the question, click {{ui:Save as report}}, type a name and click it again. Click the report's name later to run it. {{ui:Refresh}} runs the table again on the model as it is now; the table says when the model has changed since.
7. {{ui:CSV}} saves the table as a spreadsheet file with the same rows.

## The line

`select` columns `from` a kind, then any of these in this order:

- `join` another kind `on` host, contains, level, type or room: a door joined to its wall on host, a wall to the doors it holds on contains, elements on the same level or of the same type, or the rooms that bound an element.
- `where` conditions: `=` `!=` `<` `<=` `>` `>=` `contains` `starts`, `has` a property, joined by `and`, `or`, `not` and brackets. A number may carry a unit: `> 10 m2`, `< 2.4 m`, `>= 90 cm`.
- `group by` columns.
- `order by` one of the selected columns, with `desc` for largest first.
- `limit` a whole number.

**Kinds** are walls, doors, windows, slabs, columns, beams, roofs, stairs, railings and so on (singular or plural), `elements` for everything, or an IFC class name such as `IfcWall`.

**Columns** are name, type, level, material, class, id, and the quantities length, width, height, depth, area, volume and weight where the model has them. Any other property is `Set.Property` (`Pset_WallCommon.FireRating`) or just its name when only one set has it. If two sets have it, the error lists them. After a join, put the kind in front: `wall.name`.

**Totals** are `count`, `sum x`, `avg x`, `min x` and `max x`. With a total in the line, every other column must be in `group by`. Words are not case sensitive; put a name with spaces in quotes.

## Ten examples

1. `select name, level from doors where width > 0.9 m order by level`
2. `select level, count, sum area from walls group by level`
3. `select wall.name, count from doors join walls on host group by wall.name`
4. `select name, Pset_WallCommon.FireRating from walls where has FireRating`
5. `select type, count, sum length from walls group by type order by count desc`
6. `select name, area from slabs where area > 20 m2 order by area desc limit 10`
7. `select class, count from elements group by class order by count desc`
8. `select level, avg height, max height from columns group by level`
9. `select material, sum volume from beams group by material`
10. `select name from walls where name starts "W-1" and not type contains brick`

## What you should see

- A table with a row count and how long it took. Lengths, areas and volumes of quantities are in metres, square metres and cubic metres; other properties are as the file stores them.
- A mistake is named by place and word: "Line 1, column 13: 'fom' not understood, expected from".
- A kept report lives in the file (as a property set on the project), so it is there when the file is saved and opened again.
- A question only reads the model. It never changes anything.

## Common mistakes

- **A property is in two sets.** Write it as `Set.Property`.
- **A plain column next to a total.** Add it to `group by`.
- **Order by a column that is not selected.** Select it first.
- **A join says the model has no links.** The file has no host or room relations for those elements.

## Next

- [Find elements by class, name or property](topic:find)
- [Tags and schedules](topic:tags-and-schedules)
