---
title: Export the model as USD
summary: Write the open IFC models as USD for rendering, scene assembly and other 3D programs, with every element's IFC class, GlobalId and properties.
section: tasks
order: 140
keywords: usd, usda, usdc, usdz, openusd, export, ifc, globalid, properties, storeys, disciplines, scene assembly, archviz, rendering
---

{{ui:USD}} on the toolbar writes what is open (every model, federated ones where you placed them) as one USD file.

## Export

1. Choose {{ui:USD}} on the toolbar.
2. Pick {{ui:Text (.usda)}}, {{ui:Binary (.usdc)}} or {{ui:Package (.usdz)}}.
3. The file downloads. The status bar says how many elements went in.

## What is in the file

| In the IFC model | In the USD file |
|---|---|
| Site, building, storeys | Nested groups, storeys in order of elevation |
| Each element | One prim under its storey and discipline (Architecture, Structure, MEP, Furnishing, Site, Spaces, Other), with its geometry as a mesh |
| Class, GlobalId, name, type, tag | Attributes named `ifc:class`, `ifc:globalId`, `ifc:name` and so on |
| Property and quantity sets | One attribute per property; lengths, areas and volumes in meters, square meters and cubic meters |
| Colors | Materials (with transparency) |
| Spaces | Kept, marked as guides so renderers skip them |

The geometry sits at the IFC file's own coordinates. The layout follows CadCraft's written USD conventions for buildings.

## Review before download

Every model export for rendering and other programs (the .glb and .gltf in {{ui:For rendering}}, USD, Collada and FBX) is **prepared first and shown to you before it is saved**. The review has a small picture of the file, its name, exact size, format, units and up axis; the counts of objects, triangles, materials and pictures; the elements by category (the ten largest, then "and n more"); and what was **left out or changed**: hidden categories and levels, spaces, elements with no shape, edge lines, materials written as plain colors. "Select in the model" picks the elements that were left out.

For .glb and .gltf the picture is read back from the prepared file ("Preview of what was written"). For USD, Collada and FBX it is drawn from the same mesh list the writer was given ("Preview of what was sent to the writer"), because the file is not read back. A very large model is drawn as a simplified copy and the review says so; the counts and the file are always complete. USD has no way to hide elements, so it writes hidden ones too and the review tells you how many.

**Download** saves exactly the file you reviewed, nothing is made a second time. The SHA-256 checksum lets you check a saved copy with any checksum tool; **Copy** copies it. **Change settings** drops the prepared file, **Cancel** saves nothing. Turn the review off in {{ui:Settings}} under *Review exports before download* (or tick the box in the review itself) and a file downloads at once. The assistants and the command line do not show the review; their result carries the same counts.
