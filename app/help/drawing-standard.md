---
title: Drawing standard
summary: One choice sets the pen weights, the line types and the dimension ends of a project, and can be offered for the country of the site.
section: tasks
order: 29
keywords: drawing standard, pen weights, line weights, line types, dash, hidden line, dimension ends, arrows, ticks, dots, terminator, country, metric, feet and inches, own standard, DIMBLK
---

## What it sets

A drawing standard is three choices kept together: a pen set (see [Trace, pens, stairs and OBJ](topic:trace-pens-stairs-obj)), the dash lengths of the dashed lines, and the end of a dimension with its size on paper. Choose {{ui:Pens}} on the plan and pick one in {{ui:Drawing standard}}. It is one undo step, and the line under it says what was set. It applies to plan views, sheets, the PDF, DWG and DXF, and angle dimensions.

## The four built in

- {{ui:Metric, ticks}}: the drawing as it is with nothing chosen (ticks of 1 mm, the usual dashes, no pen set).
- {{ui:Metric, arrows}}: filled arrows 2.5 mm long; pens follow the view's scale.
- {{ui:Metric, dots}}: dots 1.2 mm across; pens follow the view's scale.
- {{ui:Feet and inches, ticks}}: ticks, the usual dashes, no pen set.

Built-in standards are starting sets. Check them against the rules of your office and country.

## Change one of the three

Change the pen set in the Pens row, the {{ui:Dimension ends}} and their size, or {{ui:Line types…}} (dash and gap lengths in mm on paper, for example 3, 1.5). The list then shows the standard's name with "(changed)". An empty box in Line types keeps the usual dash. A line type takes two, four, six or eight lengths, each from 0.1 to 50 mm.

On the plan screen your dashes show on hidden, above-the-cut, grid, demolition and membrane lines. Match, flood, level, property, site and eaves lines are drawn on sheets and take them there and in exported files.

Views that have their own pen choice or line pens keep them, and the row says how many.

## Your own standards

{{ui:Save as own…}} saves the three choices as they stand under a name, with the countries it is for (none, one or more). {{ui:Name and countries…}} changes them and {{ui:Delete}} removes it. They are kept in the project and in the [standards file](topic:share-project-standards), with their pen set.

## Country

Type the country in {{ui:File}}, {{ui:Project information}}, under the site address. When it is empty and a ticked regulation pack is for one country, that country is offered for the field; nothing is worked out from the site's coordinates. When the country is set or changed, or a standards file brings in a standard tied to it, a card asks whether to use a standard: your own tied to that country, else the built-in that fits the project's units. Nothing changes until you choose {{ui:Use}}.

## In other programs

In DWG and DXF, arrows and dots are written as the dimension style's end block with its size; ticks keep the tick size. Your line types become linetypes of their own (their names begin with CC_DASH_) or the usual names where the lengths match. An [export setup](topic:save-dwg-dxf) that names a layer's linetype still decides that layer. An older BimCraft opens the file and draws it as before.
