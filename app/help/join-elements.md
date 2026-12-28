---
title: Join walls, floors, columns and beams
summary: Join two elements so one is drawn and counted whole and the other gives way to it, in plans, sections, 3D and quantities.
section: tasks
order: 39
keywords: join, unjoin, switch join order, join geometry, cut geometry, column in a wall, floor into a wall, beam pocket, clean up junctions, overlap counted twice, net volume, Joined with
---

## What you'll do

Where a column stands in a wall, or a floor or beam runs into one, the overlap is counted twice and both outlines are drawn. Join the two and one of them gives way: it is cut by the other in the 3D view, in plans, sections and elevations, and in its net quantities.

You can join walls, floors and structural slabs, columns and beams, in any pairing except two walls (walls join each other on their own) and a beam with a column (the beam already stops at the column).

## Join elements

1. Open the {{ui:Walls}} menu in the Draw bar and choose {{ui:Join}}.
2. Click the first element, then each element to join to it. Two elements can be joined when they overlap or touch.

To join many at once, select the elements first, choose {{ui:Join}}, then {{ui:Join everything that touches the selection}}.

## Which one gives way

The order follows the cut priorities used in sections: column, then beam, then structural floor, then wall (see [Place an elevation and open its view](topic:place-an-elevation) for the numbers and how to change them). The higher one stays whole.

To reverse a join, choose {{ui:Switch join order}} and click a joined element, or use {{ui:Switch}} in Properties. A join's order counts for that pair even where the section priorities say otherwise, also with cut priority switched off for a section.

## Unjoin

Choose {{ui:Unjoin}} and click the element, or use {{ui:Unjoin}} in Properties under {{ui:Joined with}}. Where an element has several joins, click it and then the other element. Each action is one Undo step.

## What changes

- Drawings: where both are of one material, their outline is drawn as one shape with no line between. Of different materials, the outline of the one that stays whole shows and the other stops at it.
- Quantities of the element that gives way: its net volume goes down by the overlap, and its net area where the overlap goes right through. In the layer quantities each layer loses its own part. Gross quantities do not change.
- The walls and floors schedules gain the columns {{ui:Cut away}} and {{ui:Net volume}}.
- Moving or resizing either element updates the join. If they are moved apart the join waits and works again when they meet. Deleting one removes its joins.

## In the IFC file

The element that gives way carries an opening with the shape of the overlap, so other programs read its net body. The join itself is kept in a property set of the project and comes back when you open the file again.
