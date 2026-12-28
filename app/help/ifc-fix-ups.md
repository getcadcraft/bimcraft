---
title: IFC fix-ups (0.14, in the lab)
summary: Run a ready change on an IFC file (move it to the origin, keep one storey or class, remove property sets, merge, split by storey, change units, renew duplicate ids, rewrite the header) and save the result as a new file.
section: tasks
order: 77
keywords: ifc fix-ups, fix up, patch, move to origin, far from origin, keep only, one storey, split by storey, merge files, remove property sets, change length unit, duplicate GlobalId, header, schema name, set, recipe, command line, cadcraft fixup, coordinator, consultant
---

## What you'll do

A model arrives 400 km from the origin, or a consultant needs only the second storey. Run a ready fix-up on the file and pass the new file on. This is in the lab build (0.14).

## Steps

1. On the start card choose {{ui:IFC fix-ups}}.
2. Choose {{ui:Choose IFC files}} and pick one or more `.ifc` files. Your files are only read: nothing is written over them.
3. Pick a fix-up and fill in what it asks for.
4. Choose {{ui:Preview}}. It says what would change (counts and a few examples) and writes nothing. A fix-up that cannot do the job says why instead.
5. Choose {{ui:Run}}. Under {{ui:New files}} choose {{ui:Save as new file}}, or {{ui:Open}} to look at it in BimCraft. A result never takes the name of the file it came from.

The report under the buttons lists what was done, with counts before and after where it applies.

## The fix-ups

Every fix-up copies each line of the file it does not need to change exactly as it was, so a file is not degraded by passing through BimCraft's model.

- **Move to the origin.** Finds the placement offset the model shares (the middle value of its top placements) and moves those placements by it. {{ui:Move along}} chooses the plan only (x and y) or the height too. If the file holds a map conversion, it takes the offset, so the model stays at the same place on the map. If it has none, the offset is in the report only; type a map reference name to have one written (IFC 4 and 4.3). It never touches the shape of any element or the elevation of a storey.
- **Keep only.** Keeps the elements one storey, some classes, a name pattern or a property value picks (give at least one; they all have to match), with the spatial parents, types, materials, classifications, styles and property sets they use. Relations list only what stays. It never changes an element it keeps.
- **Remove property or quantity sets.** Removes the sets whose name matches (`*` stands for any text), the relations that gave them to elements, and the properties only they used. It never touches sets with other names, or the elements.
- **Merge files into one project.** Joins two or more files of the same IFC version. The first file's project stays the only project; a site, building or storey that both carry (same GlobalId) is one, and so are types and property sets with the same GlobalId. Files with different length units are refused, unless you choose {{ui:Convert}}, which scales the later files to the first file's unit. Elements that share a GlobalId across files stay two and are reported: run {{ui:New ids for duplicates}} on the result. When the model you have open keeps places for added models (see [See several IFC models together](topic:several-models)), {{ui:With their places}} is offered and ticked: each file whose name has a place is moved there in the result, by hanging its placements under one new placement, so no coordinate is rewritten. Files are matched by name.
- **Split by storey.** Writes one file for each storey, named after it. Elements that sit in no storey (for example in the building or the site) are counted and left out.
- **Change length unit.** Changes the length unit to mm, cm, m, inches or feet and scales every length (coordinates, profile sizes, depths, lengths in properties and quantities, the precision). Areas and volumes keep the units the file states for them. A map conversion keeps its own map units. For the model that is open, you can also choose the unit as you save it: see [The length unit of the saved file](topic:files#the-length-unit-of-the-saved-file).
- **New ids for duplicates.** Finds elements that share a GlobalId and gives the second and later ones a new one. The same file always gets the same new ids, so a second run on the same file agrees with the first.
- **Header only.** Rewrites the schema name and the file description. If the content would need changes for the new schema name (an IFC4 file with something 4.3 does not have, or any file crossing 2x3 and 4), it is refused with the reason: use {{ui:IFC version}} when saving instead.

## Sets

A set runs several fix-ups in order. Open {{ui:Sets of fix-ups}}, choose a fix-up and its inputs, and choose {{ui:Add this fix-up to the set}}; repeat. Give the set a name and choose {{ui:Save set}}: it is kept under that name in this browser and downloaded as a small file (`.ifcfixups.json`). {{ui:Load a set file}} or the {{ui:Saved sets}} list brings it back; {{ui:Run set on these files}} runs it on the files you chose, each on its own. The settings are in the file, so a colleague can run the same set.

## From the command line

`cadcraft fixup <fix-up id or set file> <in.ifc…> <out.ifc>` runs the same engine with no window, for example `cadcraft fixup keep-only model.ifc level2.ifc --inputs '{"storey":"Level 2"}'`. The ids are `move-origin`, `keep-only`, `remove-sets`, `merge`, `split-storeys`, `change-unit`, `new-ids` and `header-only`. A split writes into a folder. It will not write over a source file or an existing file unless you add `--overwrite`.

`merge` also places the files. Choose one:

- `--place <file>=<x>,<y>,<z>,<turn>`, repeatable: meters and degrees, or `--units mm|cm|m|in|ft` for x, y and z. The file is one of the inputs.
- `--places-from <host.ifc>`: the places kept in that model (CadCraft_Places), the same ones the browser showed.
- `--by-map`: each file's own map conversion, measured from the first file. The files must name the same coordinate system.

Places are measured in the coordinates of the model that keeps them, which stays where it is. For files in different length units add `--inputs '{"convert":"yes"}'`.

## Good to know

- Large files run off the page, with a progress bar and {{ui:Cancel}}. Files up to 47 MB (a model of about 3,700 elements) were tried in the lab, every fix-up under ten seconds; a larger file may not fit in the browser's memory.
- A result is checked in the lab against the same IFC reader and checker BimCraft uses to open files; a fix-up adds no new problems.
- Not built yet: fix-ups you write yourself, and fix-ups that change geometry. See [What is not built yet](topic:not-built-yet).

## Next

[Open an IFC model and look around in 3D](topic:open-ifc-model). To bring two people's edits of one model together, see [Merge two people's edits of one model](topic:merge-models).
