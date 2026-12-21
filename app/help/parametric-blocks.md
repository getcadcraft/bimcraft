---
title: Place a parametric block at the size you need
summary: Some library items are parametric blocks: one item, any size. Set its sizes in the Library tab, see the plan follow, then place it. To change a size later, swap it.
section: tasks
order: 154
keywords: connector, connectors, join, row, magnetic, pull, reach, parametric block, parametric, sizes, width, depth, size table, stretch, dynamic block, library, librarycraft, place, swap, variant
---

## What you'll do

Place a library item that has no fixed size: a table of any width, a parking row of any number of stalls, a steel section chosen from a size table. You set the sizes before you place it.

## Set the sizes and place it

1. Open the {{ui:Library}} tab, search for the item and click its card. Searching `parametric` lists the starter set.
2. Under the name, {{ui:Sizes}} lists what you can set. Under each field is what it takes, for example `600 to 3000, steps of 50`.
3. Type a size, or choose from a list. A value between steps moves to the nearest step. The plan, the width and the depth follow.
4. Click {{ui:Place in plan}} (or {{ui:Place in model}} in the 3D view) and place it as any item: see [Place equipment and furniture from the library](topic:place-from-library). In the lab build a block can also go [on any face](topic:place-from-library#on-any-face), and its connectors pull it onto a neighbor on the same face.

Some blocks have a size table at the top of {{ui:Sizes}}: choosing a row sets several sizes at once. Change one of them by hand and the table shows {{ui:Custom}}. A value marked "worked out from the others" follows the sizes you set.

{{ui:Back to the sizes it came with}} clears what you typed.

## What is placed

The placed element is named after the item and the sizes you changed, for example *Parametric table, rectangular — Width 2400, Depth 900*. In {{ui:Properties}}, the **Library item** box has a **Variant** line with those sizes, and the IFC keeps every value in `CadCraft_LibraryItem` (`VariantValues`), so a schedule or another program can read them.

## Change a size later

A placed block is an ordinary element. To change a size:

1. Pick it and click {{ui:Swap item…}} in the **Library item** box. The {{ui:Library}} tab opens.
2. Open the same block, set the new sizes, and click {{ui:Swap … to this}}.

:::note
In CadCraft a parametric block stays live after it is placed: you drag its grips or type sizes in Properties. In BimCraft you set the sizes first. Both draw the same block from the same values.
:::

## Connectors: place the next piece and it clicks into place

Some blocks have **connectors**: a named point on the item, the way it faces and a kind, a short word. The starter tables, the L-shaped desk, the conference table and the cabinet run have one at each end. Two connectors match when their kinds are equal, or one of them is `any`, and when they meet the same way: *end to end* (the two face each other) or *side by side* (they run along the same edge, so the second item takes the first one's turn).

1. Place a table, then bring a second one near the end of the first. When a connector of the second is within the **reach** of a free, matching connector, the item jumps onto it, turned to fit, and a ring marks the pair. The readout says which item it joins.
2. Hold {{key:Alt}} while you place or drag to go free: the item stays where the pointer is. A position you type always wins. The pull also beats the object snaps.
3. A third item placed at an angle near the other end turns to fit.
4. Pick one joined item: {{ui:Properties}} lists its connectors and what each is joined to. {{ui:Select row}} picks every item joined to it, directly or through others; move, turn or copy them with the Move tools and they keep their joins. {{ui:Release}} takes the picked item out of its row; its neighbors' connectors are free again. Deleting an item frees its neighbors' connectors too. An item you move away on its own is no longer joined.

In the lab build the pull also works while you drag a selected item in the 3D view, and for items [on a face](topic:place-from-library): two panels on the side of a column pull together on that face. See [Place equipment and furniture from the library](topic:place-from-library).

The height of a joined connector is taken when both connectors have one.

**Reach.** {{ui:Settings}}, {{ui:BimCraft}}, {{ui:Snapping}}, {{ui:Connector reach}}: 350 mm to start with; 0 switches the pull off. It changes only items you place or move after setting it; items already joined stay joined.

**Add a connector to a block.** Open the block in the {{ui:Library}} tab. Under {{ui:Connectors}}, click {{ui:Add connector}}, click the point on the plan, click the way it faces (15 degree steps; Shift for any angle), choose or type the kind and how it meets, then {{ui:Add}}. Each row lists a connector: rename it in the name field, change X, Y, the direction, the kind or the way it meets, or delete it. X and Y may be a formula over the block's sizes (`Width / 2`), so the connector follows the size; a point you click is a fixed number. Place two copies and they join. The connectors you edit belong to the copy of the block in this panel; they go with the item into the model when you place it.

**In the file.** A placed item keeps its connectors in the property set `CadCraft_LibraryItem` (`Connectors`) and its joins in `CadCraft_BlockJoins` (`Joins`, on both items). A join is alive only while both items still exist and the two points still meet. A file from an earlier version has neither and reads as no connectors.

## Not there yet

- Joins that keep a distance or an angle, and saving the connectors you added back into the Library item itself (they are kept in the model you place the item in).
- Grips on the placed element. Sizes are set in the Library tab.
- A 3D body that follows the sizes, for a block whose body is a mesh. A block with no body, or a box body, follows.
