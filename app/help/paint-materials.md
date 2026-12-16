---
title: Paint materials onto walls, floors and roofs
summary: Give elements a material such as brick, siding, shingles, wood or tile, on the whole element or on one side, saved in the IFC and shown in rendered pictures.
section: tasks
order: 33
keywords: favourite materials, favorite, star, material library, shared between projects, paint, material, materials, finish, finishes, texture, brick, siding, shingles, roofing, wood, stone, tile, concrete, stucco, grass, gravel, glass, metal, wall side, inside, outside, floor finish, room, surface style
---

{{ui:Paint}} on the toolbar opens the material library over the 3D view: brick and block, siding, roofing, wood, stone, tile, concrete, stucco, ground, glass and metal.

## Paint elements

1. Click {{ui:Paint}}.
2. Click a material.
3. Click elements in the 3D view. Each click paints the element you click.

To paint many at once, select them first (click, {{key:Ctrl}}+click, or a [search](topic:find)), then click the material: every selected element takes it in one step.

The element shows the material's color in the 3D view at once. Its texture shows in a [rendered picture](topic:render). {{key:Esc}} or {{ui:Close}} ends painting.

## Paint one side

Choose {{ui:Only the side clicked}}, then click the side you want: the outside of a wall in siding and its inside in another finish, a floor's top in wood with its underside left as it is. The rest of the element keeps its material.

A side is found from the element's own directions, so it stays the same side when you move or turn the element.

To paint floors room by room, give each room its own floor ({{ui:Draw}} › {{ui:Floor}} › **This room**, see [Rooms, floors, ceilings and roofs](topic:floors-and-roofs)), then paint each floor's top.

## Take a material off

Click the striped swatch ({{ui:No material}}), then click the element. Every material on it, sides included, goes.

## Favourite materials, in every project

This is in the lab.

Star a material to keep it in your own list on this computer, with its color, cut fill, hatch pattern, thickness and notes, or, for a photo material, its picture. Favourites wear a ★ and come first in the material lists of every project: {{ui:Material library…}}, the layers of a wall type, {{ui:Level and material}} in {{ui:Properties}} and a family's material values. {{ui:Paint}} shows them under **Your favourite materials**. A favourite photo material is offered in {{ui:Paint}} only.

- **Star one:** open {{ui:Material library…}}, choose the material and click the star. In {{ui:Paint}}, the star beside a photo material does the same.
- **Use one:** choose it like any other material. It is copied into the project, so the file stays complete on any computer, and {{key:Ctrl+Z}} takes the copy back.
- **Same name as a project material:** the project keeps its own, and the favourite is offered beside it as "name (favourite)".
- **Update one:** change the material in a project, choose it in {{ui:Material library…}} and click {{ui:Update favourite}}. Other projects keep the copies they already have.
- **Rename or remove:** click {{ui:Favourite materials…}} (in the material library or in {{ui:Paint}}). Removing a favourite leaves the projects that use it unchanged.
- **Take them to another computer:** in {{ui:Favourite materials…}}, click {{ui:Save to a file…}}, then {{ui:Read a file…}} on the other computer. A favourite you already have is replaced by the one in the file.

The list is kept by this browser (or the desktop app) on this computer. It is not sent to your account, and clearing the browser's stored data for this site removes it, so keep a saved file. The list holds up to 500 favourites.

## In the file

Painting changes the IFC (one step each, {{key:Ctrl+Z}} undoes it) and stays plain IFC:

- each painted element gets the property set `CadCraft_Render` naming its material, and one property per painted side;
- its body gets a surface style with the material's color, so other BIM programs show the color. In IFC4 the style also names the texture.

When BimCraft reshapes a wall you painted (you move its end, say), the wall keeps its material and its color, in BimCraft, in pictures and in other programs.

:::note
The textures are drawn by BimCraft itself: they work offline and are free to use for anything (CC0). Your own image textures are not built yet.
:::

## Textures in the 3D view

A painted brick wall shows its bricks, a wood floor its boards, at their real size, as soon as the paint is on. Untick **Show the textures in the 3D view** in the Paint palette to see flat colors instead (a very large model switches them off by itself and says so). Color by property always shows its own colors. The textures are drawn by the program, so nothing is downloaded, and the renders and the glTF file carry them either way.
