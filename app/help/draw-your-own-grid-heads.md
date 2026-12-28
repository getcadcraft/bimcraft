---
title: Draw your own grid heads
summary: Draw a hexagon head for a grid type, then in the same way your own door tag head and a north arrow symbol.
section: tasks
order: 31
keywords: tag head, door tag, window tag, annotation symbol, north arrow, symbol, grid head, hexagon, custom bubble, grid bubble, grid type, head type, annotation head, annotation family, gridline head, ready symbols, span direction, deck tag, slab reinforcement, bar mark, layer mark, structural plan
---

In this walkthrough you draw a six-sided grid head with the line's label inside it and use it on a small grid: numbered lines 1 to 3 and lettered lines A and B. The last two sections make a door tag head and a north arrow symbol in the same family editor. This is in the lab. The steps name the ribbon tabs of the PRO-cad1 Ribbon layout; in the other layouts {{ui:Families…}} and {{ui:Grid}} are under {{ui:Build}}.

Start with a model open, or a new building, and show the plan of a level.

## Draw the head

1. Choose {{ui:Insert}} › {{ui:Load Family}} (in other layouts, {{ui:Build}} › {{ui:Families…}}). The list of families opens.
2. Click {{ui:New family}}. Type the name `Hex head`, choose the category {{ui:Annotation head}} and click {{ui:Make it}}. The family editor opens.
3. Under {{ui:Plan symbol}}, click the part `p1`, then {{ui:Remove the solid}}. This takes away the outline the head starts with. The text part stays.
4. Click {{ui:Hexagon}}. The preview shows a hexagon with a sample label inside it.
5. Click {{ui:Save the family}}.

## Place a grid

1. Choose {{ui:Architecture}} › {{ui:Grid}}, then click {{ui:Place a grid…}}.
2. Ask for 3 numbered lines `20'` apart and 2 lettered lines `32'` apart, and set {{ui:Past the last lines}} to `8'`. Metric lengths work too, such as `6000mm`.
3. Click {{ui:Place it}}, then click the lower left corner of the building. The grid has round bubbles.

## Make a grid type

1. With {{ui:Grid}} still on, click {{ui:Head types…}}.
2. Type the {{ui:Type name}} `Hex`. Choose `Hex head` for both {{ui:Head at the start}} and {{ui:Head at the end}}, then click {{ui:Add the type}}.
3. Under {{ui:Grid lines}}, choose `Hex` in {{ui:Set all to…}}. Every line now uses the type.
4. Click {{ui:Close}}.

## See it on the plan

Every line now ends in a hexagon with its own number or letter. The one head you drew serves all of them, because its text is `{Label}`.

## Change the type

1. Open the families again and click {{ui:Head types…}}.
2. With the type `Hex` picked, choose {{ui:None}} for {{ui:Head at the end}}.
3. Click {{ui:Save the type}}, then {{ui:Close}}. Every line of the type loses the head at that end at once.

Press {{key:Mod+Z}} to take the change back.

## Your own tag heads for doors and windows

A tag head is drawn the same way as a grid head, and its text names fields of the door or window.

1. Make a new family with the category {{ui:Tag head}} and name it `Hex tag`. It starts as a box holding `{Mark}`. Under {{ui:Plan symbol}}, click the part `p1`, then {{ui:Remove the solid}}, click {{ui:Hexagon}}, then {{ui:Save the family}}.
2. Open {{ui:Annotation sizes…}} under Sheets in the project browser. Next to {{ui:Doors}}, choose your head in {{ui:Your own tag head}}, then click {{ui:Save}}.
3. Every door tag now uses it: on elevations, sections and room elevations, in the marks you place on a plan, on sheets and in DXF. Windows have their own choice. To go back to a box or a hexagon, choose no head of your own there.

To put marks on a plan, choose {{ui:Tag all untagged}} in the {{ui:Annotate}} menu of the plan toolbar (in the PRO-cad1 Ribbon style, switch style first, as described below). Each door then shows its mark inside your head.

The fields are `{Mark}`, `{Type}`, `{Width}`, `{Height}`, `{Size}` and `{Info}`. `{Info}` is what {{ui:Second line}} is set to.

## Annotation symbols

A symbol is a free mark of your own, such as a north arrow or a detail pointer. It is the same size on paper at every scale.

1. Make a new family with the category {{ui:Annotation symbol}} and name it `North`. It starts as a circle with an arrow. The cross in the preview is the point you click when you place it.
2. Under {{ui:Plan symbol}}, next to {{ui:Add}}, click {{ui:Text}}. Type `N` as the text and `8` as its `y`, which puts the letter above the circle. Click {{ui:Save the family}}.
3. Open a floor plan, ceiling plan or drafting view. In the {{ui:Annotate}} menu of the plan toolbar, choose {{ui:Symbol}}. Pick the symbol and its angle, then click where it goes.
4. In an elevation or a section, open the view and click {{ui:Symbol}} in its bar, then click where it goes.
5. To move one, select it and drag it. Change its angle in Properties (in an elevation or section, in the row under the bar). Press {{key:Delete}} to remove it.

The PRO-cad1 Ribbon style has no {{ui:Symbol}} button for plans and drafting views. To place one there, open {{ui:Settings}}, choose the {{ui:Global}} tab, and under {{ui:Interface style}} click {{ui:Pick a style}} and take the first choice, the classic style (see [Pick an interface style](common:interface-styles)). You can switch back the same way afterwards; the symbols you placed stay on the drawing. {{ui:Symbol}} in the bar of an elevation or section needs no switch.

The symbols are kept in the IFC file.

### Ready symbols

Plan symbols for structural drawings come drawn. This is in the lab. Open a floor plan, choose {{ui:Symbol}} in the {{ui:Annotate}} menu of the plan toolbar (in the PRO-cad1 Ribbon style, switch style first, as above), then click {{ui:Add ready symbols…}} beside the list of symbols. Tick the ones you want and click {{ui:Add}}:

- {{ui:One-way span}}: an arrow with a half head at each end.
- {{ui:Two-way span}}: two such arrows crossed.
- {{ui:Deck tag}}: the span arrow with the deck type above it.
- {{ui:Area reinforcement}}: a hooked bar, with a line across it, dotted at both ends, showing how far the bars repeat.
- {{ui:Bar mark}}: a circle with the bar mark in it and a leader.
- {{ui:Top layer mark}} and {{ui:Bottom layer mark}}: a filled triangle pointing up or down, with a letter.

Each one becomes a symbol of your project: place it, turn it and edit its lines in the family editor like any other. A symbol the project already has is shown as {{ui:Already in this project}} and is not added twice, even if you renamed it. For a deck tag, bar mark or layer mark, place it, select it and type its words, up to 40 characters, in {{ui:Text in the symbol}} in Properties. You can do this on a symbol placed in a plan; in an elevation or section these symbols show their starting words. Words turn with the symbol and are flipped when needed, so they are never upside down.

## Good to know

- Symbols are drawn in plans, drafting views, elevations, sections, on sheets, in PDF and in DXF or DWG. They are not shown in 3D views.
- A head is drawn in paper millimeters, upright, so it keeps its size on the printed sheet at any scale.
- A head type takes the place of the {{ui:Bubbles}} setting for the lines that use it.
- Level lines and section lines take heads in the same way, under {{ui:Level}} and {{ui:Section}} in {{ui:Head types…}}.
- The types travel in the IFC file. Other programs show their own grid heads.

See also [Grids and columns](topic:grids-and-columns#your-own-grid-level-and-section-heads) and [Edit a family](topic:family-editor#annotation-heads).
