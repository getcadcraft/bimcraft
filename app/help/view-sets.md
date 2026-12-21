---
title: Tile Views and view sets
summary: Put two, three or four views side by side (3D, a plan, a section, an elevation, a sheet), choose what each shows, and save the arrangement by name.
section: tasks
order: 48
keywords: tile views, tiles, view sets, side by side, split, plan and section, sheet beside model, layout of views, save arrangement, window layout
---

## Choose how many tiles

Open a model. In the toolbar, beside {{ui:Plan}}, {{ui:Split}} and {{ui:3D}}, choose {{ui:2 tiles}}, {{ui:3 tiles}} or {{ui:4 tiles}} in the list that reads {{ui:Plan and 3D}}. In the ribbon layouts the same choices are in the {{ui:View}} menu and tab.

{{ui:Plan and 3D}} is the plain split, as before. {{ui:Plan}}, {{ui:Split}} and {{ui:3D}} also leave the tiles.

## Choose what each tile shows

Each tile has a list at its top: {{ui:3D view}}, a plan or a ceiling plan of a level, a section, an elevation or a sheet of the model.

- Only one tile can be the 3D view. In the other tiles {{ui:3D view}} is grey and names the tile that has it.
- To add a section, draw its line on a plan first (the {{ui:Section}} tool). To add a sheet, make one in the view list.

## Work in a tile

Click a tile to make it active; it gets a frame. A plan, section or elevation you click becomes the live view: you pick, draw and type in it as usual. The 3D tile is always live. The other tiles are pictures that are drawn again a moment after each edit, at most five times a second.

{{ui:Draw tools}} at the top of the live plan tile shows or hides the level list and the drawing tools. In a small tile they start hidden.

A sheet tile shows the sheet as the sheet view draws it. To change the sheet, click the tile and then {{ui:Edit sheet}}.

## Save a view set

1. Set the tiles as you want them, with the zoom you want.
2. Press {{ui:View sets}}, type a name and press {{ui:Save current}}. Saving under a name that exists replaces that set.
3. To bring it back, open {{ui:View sets}} and press {{ui:Bring back}}.

In the same list you can rename or delete a set. {{ui:Open with}} can be {{ui:A plan}}, {{ui:A section or elevation}}, {{ui:A sheet}} or {{ui:The 3D view}}:

- **A plan:** opening a plan or a ceiling plan from the view list brings this set up, with the plan you picked in the first plan tile.
- **A section or elevation:** opening a section or an elevation from the view list brings this set up, with the view you picked in the first section or elevation tile. If the set has no such tile, the view opens as before.
- **A sheet:** opening a sheet from the view list brings this set up. If the set has a sheet tile, the sheet you picked shows in it. If it has none, the sheet view opens over the tiles.
- **The 3D view:** pressing {{ui:3D}} brings this set up. Press {{ui:3D}} again to see the 3D view alone.

One set at most opens with each of these choices.

View sets are kept in the model file, so save the file to keep them. Other programs ignore them. If a view in a set was deleted, its tile is left empty and the app tells you.

## Ready-made sets that follow the view

Press {{ui:View sets}} and tick {{ui:Follow the view}}. From then on, opening a view from the view list brings up a ready-made set for it, and you never had to save one:

- **A plan or ceiling plan:** the plan beside the 3D view.
- **A section or elevation:** it, the plan of the level its line was drawn on (else the level in use) and the 3D view.
- **A sheet:** the sheet beside the 3D view.
- **The 3D view:** 3D with the plan of the level in use. Press {{ui:3D}} again to see the 3D view alone.

The view you opened is in the first tile and that tile is active. A set of your own marked with {{ui:Open with}} for that kind of view comes up instead of the ready one. The four ready sets are listed under your own sets: {{ui:Bring back}} shows one for the view open now, and {{ui:Save a copy}} saves it under a name you can change, rename or delete. The ready sets themselves cannot be renamed or deleted. If the model has no section or sheet, that tile is left empty. The switch is kept in the model file, so save the file to keep it; a file saved before it existed opens with it off.

## Good to know

Four tiles on a small laptop screen leave little room in each; on a narrow window the tiles stack one above another. Very large models take longer to redraw the pictures. Tiles have not been tried on tablets.
