---
title: Place a parametric block at the size you need
summary: Some library items are parametric blocks: one item, any size. Set its sizes in the Library tab, see the plan follow, then place it. To change a size later, swap it.
section: tasks
order: 154
keywords: parametric block, parametric, sizes, width, depth, size table, stretch, dynamic block, library, librarycraft, place, swap, variant
---

## What you'll do

Place a library item that has no fixed size: a table of any width, a parking row of any number of stalls, a steel section chosen from a size table. You set the sizes before you place it.

## Set the sizes and place it

1. Open the {{ui:Library}} tab, search for the item and click its card. Searching `parametric` lists the starter set.
2. Under the name, {{ui:Sizes}} lists what you can set. Under each field is what it takes, for example `600 to 3000, steps of 50`.
3. Type a size, or choose from a list. A value between steps moves to the nearest step. The plan, the width and the depth follow.
4. Click {{ui:Place in plan}} (or {{ui:Place in model}} in the 3D view) and place it as any item: see [Place equipment and furniture from the library](topic:place-from-library).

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

## Not there yet

- Grips on the placed element. Sizes are set in the Library tab.
- A 3D body that follows the sizes, for a block whose body is a mesh. A block with no body, or a box body, follows.
