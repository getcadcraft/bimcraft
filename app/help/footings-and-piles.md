---
title: Pad footings, pile caps and piles
summary: Place pad footings, pile caps with their piles and single piles under columns, set their top level so columns finish on them, and let a wall's strip footing stop where a pad takes over.
section: tasks
order: 22
keywords: pad footing, pad, isolated footing, spread footing, column footing, pile, piles, pile cap, bored pile, driven pile, strip footing, foundation, top of footing, column base, IfcFooting, IfcPile, PAD_FOOTING, PILE_CAP, STRIP_FOOTING, footing schedule
---

## What you'll do

Give a framed building its foundation: a pad or a pile cap under each column, piles where the ground needs them, a strip footing under the walls that stops at the pads, and strip footings drawn along their own lines.

## Place footings

1. Turn on {{ui:Draw}}, go to the level the columns stand on, then choose {{ui:Build}} › {{ui:Footing}}.
2. Choose the kind:
   - **Pad footing**: a rectangle of concrete. Type its width ({{ui:W}}), length ({{ui:L}}) and thickness ({{ui:T}}).
   - **Pile cap**: a pad on piles. Choose how many {{ui:Piles}} (1 to 6, or 9), their diameter, length and spacing, and whether they are bored or driven. The cap sizes itself to cover its piles with 150 mm of concrete round them; type other sizes if you want.
   - **Pile**: one pile by itself.
3. Type {{ui:Top}}: the top of the footing measured from the level. A negative number is below the level, so `-300` puts the top 300 mm under the floor.
4. Click where it goes, or click {{ui:Under every column}} to put one under each column of this level that has none.

With {{ui:Columns down to it}} ticked, a column standing over a new footing gets its base on the footing's top, so the column finishes on the footing instead of at the floor.

## Change them

Click a footing or a pile on the plan with {{ui:Footing}} on, or in the 3D view or the model tree with any tool. **Properties** shows the kind, the sizes, the top, how far it is turned and, for a pile cap, its piles. Pick several to change them together. {{key:Delete}} removes it; a pile cap takes its piles with it.

- Change {{ui:Top}} and the footing moves up or down. Click {{ui:Columns onto footings}} to take every column of the level that stands over a footing or a single pile down (or up) to that top. You can also type a column's {{ui:Base offset}} yourself in its Properties.
- A pile cap's piles belong to the cap: change their number, size and spacing on the cap.

## Strip footings

:::note
Drawing a strip footing along its own line is in the lab build (0.17).
:::

A strip footing can be drawn along its own line, wherever you want one.

1. Choose {{ui:Build}} › {{ui:Strip footing}} and type its width ({{ui:W}}), thickness ({{ui:T}}) and {{ui:Top}}, measured from the level (negative is below it).
2. Click where it starts and where it ends. It snaps as the Wall tool does. With {{ui:Chain}} ticked, the next one starts where this one ends. {{key:Esc}} cancels.
3. Or tick {{ui:Under a wall}} and click a straight wall: the footing takes the wall's line and is centered under it. It does not follow the wall afterwards, so move or trim it yourself if the wall moves.

Where a footing lies under a wall and you want to trim, split or move the footing, click it beside the wall, where only the footing shows.

Two footings that end on one point meet with a mitered corner, and one that ends on another's side stops at its face. Strips join when their tops are at the same height. A strip must be at least as long as it is wide, at least 100 mm wide and 50 mm thick. Pick one to change its width, thickness and top in **Properties**, which also shows its length, volume and type; {{key:Delete}} removes it. Trim / extend, Corner, Split, Offset and Align work on it as on a wall (see [Trim, extend and join](topic:trim-extend-walls)).

It is saved as an IfcFooting of type STRIP_FOOTING with a type such as `Strip footing 600 x 300`, Pset_FootingCommon and base quantities (length, width, height, cross section and volume, the volume counted once at corners). The schedule {{ui:Footings and piles}} has a row per type. An older BimCraft shows it but does not change it.

## A strip footing that stops at a pad

A wall foundation from {{ui:Build}} › {{ui:Foundation}} has a continuous strip footing under its walls. Where a pad footing or a pile cap of the same level sits on that strip, the strip stops at the pad and starts again on the other side. Move, resize or delete the pad and the strip follows.

To keep a strip continuous through the pads, pick the foundation and set {{ui:Strip stops at pad footings}} to {{ui:No, keep it continuous}}. {{ui:Footing top below floor}} sets the top of the strip, so it can line up with the tops of the pads.

## What you should see

- On the plan of their level: pads, caps and piles dashed, because they are below the floor.
- In the 3D view: the concrete under the columns, with the columns running down to it.
- In {{ui:Schedules}} › {{ui:Footings and piles}}: one row per type with its kind, size, top, count and concrete volume.

## What's saved

- A pad footing is an IfcFooting of type PAD_FOOTING, a pile cap an IfcFooting of type PILE_CAP, the strip under the walls an IfcFooting of type STRIP_FOOTING, and a pile an IfcPile (bored and cast in place, or driven and precast).
- Each has a **type** named after its size (IfcFootingType, IfcPileType), such as `Pad footing 1200 x 1200 x 400` or `Bored pile D450`, a property set (Pset_FootingCommon or Pset_PileCommon, with Reference and LoadBearing), concrete as its material and base quantities (sizes, area and volume).

So footings and piles can be filtered, scheduled and counted here and in other BIM programs.

:::warning
Sizes are yours to set: nothing here designs a footing or a pile for the soil and the loads. An engineer checks them.
:::

:::note
Not drawn yet: round and stepped pads, raking piles, ground beams between pads, and reinforcement. The dashed outline of a wall foundation on the plan still shows its strip continuous under a pad; the 3D view and the file have the gap.
:::
