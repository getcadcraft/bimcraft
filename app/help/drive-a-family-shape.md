---
title: Make a family's shape follow its sizes
summary: Draw a panel, label its dimensions with parameters, lock one edge and space three lines equally, then change the width and watch the shape follow.
section: tasks
order: 39
keywords: dimension, dimensions, label, parameter, constraint, relation, align, padlock, lock, equal spacing, eq, guide line, reference plane, family editor, sketch, parametric, flex a family
---

In this walkthrough you make a flat panel whose width and height are parameters. The left edge stays where it is, and three lines keep equal gaps at any width. This is in the lab. It uses [relations and dimensions on the sketch](topic:family-editor#relations-and-dimensions-on-the-sketch). The steps name the ribbon tabs of the PRO-cad1 Ribbon layout; in the other layouts {{ui:Families…}} is under {{ui:Build}}.

Start with a model open, or a new building, in millimeters.

## Make the family

1. Choose {{ui:Insert}} › {{ui:Load Family}} (in other layouts, {{ui:Build}} › {{ui:Families…}}).
2. Click {{ui:New family}}. Type the name `Panel`, keep the category {{ui:Other}} and click {{ui:Make it}}. The family editor opens.
3. On the {{ui:Parameters}} tab, choose the kind {{ui:Length}} and click {{ui:Add a parameter}}. Name it `W` with the default `600`. Add a second one, `H`, with the default `400`.
4. On the {{ui:Reference planes}} tab, choose `x` in the axis list and click {{ui:Add a plane}}. Name it `Left` and leave its offset at `0`.
5. On the {{ui:Solids}} tab, click {{ui:Extrusion}}. Click the solid the family started with, then {{ui:Remove the solid}}, and click the extrusion again.
6. In the table of points, set the four points to (0, 0), (600, 0), (600, 400) and (0, 400).

## Label the width and height

1. Above the sketch, click {{ui:Dimension}}. Click the bottom edge, then click empty paper.
2. In the new dimension's box in the list under the sketch, type `W` and press {{key:Enter}}.
3. Click {{ui:Dimension}} again, click the right edge, then empty paper, and type `H` in its box.

The sketch now reads W = 600 and H = 400. With the first relation, the level and upright edges are also kept level and upright; each of those has its own row in the list.

## Hold the left edge

1. Click {{ui:Align}}. Click the left edge, then the dashed line of the plane `Left` above or below that edge.
2. Click the open padlock of the alignment, on the sketch or in the list. It closes.

## Change the width

On the {{ui:Parameters}} tab set `W` to `900`, then go back to {{ui:Solids}}. The right edge has moved and the left edge is still on the plane.

## Space lines equally

A guide line can be used by relations and is not part of the solid.

1. Click {{ui:Guide line}}, then click a point on the bottom edge and a point straight above it on the top edge. Draw three such lines anywhere between the left and right edges.
2. Click {{ui:Equal spacing}}. Click the left edge, the three guide lines from left to right, and the right edge, then click {{ui:Done}}.

At a width of 900 the lines stand 225, 450 and 675 mm from the left edge. Set `W` to `1200` and they move to 300, 600 and 900.

## Save and place

Click {{ui:Save the family}}. Open the family from the list and click {{ui:Place}} to set panels in the plan. When you later change a type's width or a parameter and save, the placed panels are rebuilt, and one Undo takes the change back.

## Good to know

- A second width dimension is refused, naming the relations that already set it. {{ui:Add as shows only}} adds it as a measurement.
- A point held by a locked dimension does not drag; the line under the editor says what holds it.
- If a parameter value cannot be followed, the sketch keeps its last good shape and says which relation failed.
- Designer is responsible for confirming values.
