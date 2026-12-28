---
title: Send the model to a rendering program
summary: Save what the 3D view shows as a glTF model (.glb) with its materials, textures, lamps, camera and sun, for rendering and visualization programs that read glTF.
section: tasks
order: 34
keywords: camera, sun, repeated parts, instances, lux, glb, gltf, gl transmission format, export, rendering, render, visualization, real time, archviz, materials, textures, lamps, lights, asset, custom asset
---

{{ui:For rendering}} on the toolbar saves what the 3D view shows as one **.glb** file (glTF 2.0, the open format from the Khronos Group). Rendering programs that read glTF open it with the model's materials and lamps; Twinmotion lists glTF and GLB among the geometry files it imports and keeps their lights (Epic's documentation, "Importing geometry in Twinmotion"): use {{ui:For rendering}} and import the .glb there. Nothing is uploaded: the file is made on this computer.

## Save it

1. Open the IFC model and set up the 3D view: hide the storeys, elements or linked models you don't want, and [paint the materials](topic:paint-materials) you want to see.
2. Click {{ui:For rendering}} (or type `GLB`).
3. The file downloads as "<model name>.glb". The status bar says how many triangles, materials and lamps it holds, that the camera of the view is in it, the date and hour of the sun (or that the sun is down), and how many parts were written once.

## What the file carries

- **Geometry** of every element the 3D view shows, in meters, with Y up (glTF's own axes). One object per storey and material, named "Level 1 — Brick, red", so you can pick a material in the rendering program and swap it for its own. Repeated parts are separate objects (below).
- **Repeated parts:** an element that occurs more than once with the same shape (chairs, windows, fixtures) is written as **one** shape and placed once per copy, so the file is smaller and a rendering program can treat the copies as instances. Copies may be turned or mirrored; a stretched one is a different part. A copy painted with another material keeps its own material on the same shape, and a hidden copy is left out. Very small pieces (two triangles) stay with their storey's objects.
- **The camera of the view:** a perspective camera named "View" (the saved view's name when one is open), placed at your eye and looking where you look, with the view's field of view and width to height ratio at the moment you save. A rendering program may ignore the ratio and use its own picture size.
- **The sun:** one directional light for the date, hour and site that [Render](topic:render) uses (21 June at 15:00 unless you set others), with the color of the chosen sky. Its strength is 100,000 lux (a clear midday sun) × the chosen sky's sun compared with the clear sky's (overcast is much weaker, dusk and sunset somewhat weaker) × the sine of the sun's height, never less than 0.1 of it, so a low sun is not black. With no site in the model the place is 40° north. When the sun is down at that date and hour, no sun is written and the review says so. Lamps are in candela; the sun is in lux.
- **Materials:** each color with the look you chose for it in [Render](topic:render) (matte, satin, glossy, metal, glass, glowing…; a glowing color is written with an emissive color and an emissive strength of its brightness in cd/m² ÷ 100, using the open KHR_materials_emissive_strength extension), and each painted library material with its color, roughness and **texture** (its picture is in the file, scaled to its real size: a brick is a brick's size). Glass is see-through.
- **Lamps:** every light fixture that is switched on in Render › Lamps, as a point or spot light with its brightness (lumens turned into candela), color and beam angle.
- **Where the site is:** the site's latitude and longitude are written in the file for reference, for programs that use their own sun.

## What it leaves out

- The section cut (whole elements go in) and elements shown see-through (they are left out).
- Element by element objects (other than repeated parts: one object per storey and material), IFC properties, bump maps, other saved views than the one on screen, and recorded walks.
- Edges and the background.

## Enscape and other plug-in renderers

Enscape runs inside another design program and has no file to open a whole project. Two ways:

- Open the model's **IFC** (File › Save) in the program Enscape runs in; most of them read IFC. Colors come along; the library materials come as their colors.
- Bring a **small part** (furniture, a fixture) in as a custom asset: isolate it first, then click {{ui:For Enscape (.gltf)}}. Enscape's custom asset library lists .gltf, .obj and .fbx files, not .glb, so this button saves the same scene (camera, sun and repeated parts too) as one self-contained **.gltf** (the binary data and the pictures are inside the file; there is nothing else to copy with it). Enscape advises small assets (under about 20,000 triangles).

:::note
In CadCraft Studio the same glTF file (and a USD file) can also be saved from {{ui:Render}} › Engine › **glTF file** / **USD file**, or opened straight in a program on this computer: see [Open the scene in another program](topic:render-open-in). A plug-in or live link for Enscape or Twinmotion is not built. BimCraft writes FBX too ({{ui:FBX}} on the toolbar: see [Export the model as FBX](topic:fbx)); Datasmith files are not written.
:::
