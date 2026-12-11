---
title: Trees and planting
summary: Set a light tree from a height, a crown shape and a trunk, or spread a natural group of trees and shrubs over an area or along a line, count them in the plant list, and keep the ones you move.
section: tasks
order: 153
keywords: tree, trees, planting, plant, shrub, landscape, species, crown, umbrella, canopy, site, plant list, seed, spacing, mix, pinned, release, vegetation
---

## What you'll do

Put believable trees on a site in a minute. {{ui:Tree}} sets one tree from a few numbers. {{ui:Planting}} spreads a loose group of trees and shrubs over an area, or along a line, and keeps count of them.

Both tools stand the plants on the ground of your terrain (see [Place plants from the Library](topic:plant-list) for plants from the Library, and the Terrain tool for the ground). With no terrain, they stand on the ground level.

## Set one tree

1. Open {{ui:Tools}} and choose {{ui:Tree}}.
2. Pick a species, or set the {{ui:Crown shape}} (round, oval, cone, column, umbrella or weeping), the {{ui:Height}}, the {{ui:Crown width}}, the {{ui:Clear trunk}} height and the {{ui:Trunk diameter}}. Tick {{ui:In leaf}} for a crown, or clear it for bare branches (the {{ui:Seed}} then shapes the branches).
3. Click on the ground.

A species from the plant list fills the mature height and width of that plant, and the tree is counted in the plant list under that species.

The tree is a light shape: a faceted crown of at most about 150 triangles and a low-polygon trunk. Trees with the same numbers share one shape in the file, so many trees stay quick to orbit. The plan shows the crown as a circle at its full width with the trunk at its center, and a section or an elevation shows its outline.

## Spread a planting

1. Open {{ui:Tools}} and choose {{ui:Planting}}.
2. Choose {{ui:An area}} or {{ui:A line}}.
3. In the mix table, set what to plant: a plain tree or shrub, or a species from the plant list, its {{ui:Share %}} and its smallest and largest width. Use {{ui:Add a species}} for more rows.
4. Set the {{ui:Spacing}} (or a {{ui:Count}}), the {{ui:Regularity}} (0 is loose, 1 is on a grid), the {{ui:Size variation}}, the {{ui:Seed}} and the {{ui:Margin from buildings and paving}}.
5. Click the corners of the area, then click the first corner again, double-click or press Enter. For a line, click two points or more, then double-click or press Enter.

No plant is closer to another than the sum of their crown radii at mature size, so crowns never overlap. Plants keep out of the outlines of buildings (closed loops of walls) and of paving, with the margin you set, and stand on the terrain. The same seed always gives the same layout.

## Change a planting

Select the planting (click its dashed outline in the plan) and change any number in {{ui:Properties}}: the plants are laid out again. The row shows how many plants it holds and how many are pinned.

- **Move or change one tree.** Select a tree, then drag it with {{ui:Move}} or type its X and Y or its size in {{ui:Properties}}. A tree of a planting that you move or change is **pinned**: it stays where you put it when the planting is laid out again, and the other plants keep clear of it.
- **Release.** {{ui:Release into single trees}} keeps every tree where it is and removes the planting, so its numbers no longer change them.
- **Delete.** Deleting a planting deletes its trees. Deleting a tree on its own leaves the planting with one fewer.

## The plant list

The tool rows show the {{ui:Plant list}}: the model's trees and shrubs counted by species, how many are in plantings and how many are single. {{ui:Plant list as a table (CSV)}} saves it as a file for a spreadsheet.

## What to know

- Each tree is saved in the IFC file as an IfcGeographicElement (ObjectType Tree) with a shared type, and a planting as one element with the numbers that made it, so a saved and reopened model gives the same layout.
- Laying out is deterministic but not a growth model: sizes are the mature sizes you set.
- A very large planting is slower to lay out and to save; thousands of plants are fine, many thousands are untested.
- The shadow study does not yet treat a tree in leaf as a shade-casting crown.

## Next

- [Place plants from the Library](topic:plant-list)
- [Place equipment and furniture from the library](topic:place-from-library)
