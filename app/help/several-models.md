---
title: See several IFC models together
summary: Add more IFC files to the scene, such as architecture, structure and services, see them in the same coordinates, move one, hide one, and choose which one you edit.
section: tasks
order: 27
keywords: fbx, reference model, federate, federation, federated model, several models, multiple files, combine, overlay, coordination, discipline, structure, mep, services, offset, move model, active model, add a model
---

## What you'll do

Look at models from different disciplines in one place: the architect's model with the structural and services models in it. Each stays its own file; BimCraft only shows them together.

## Steps

1. Open the first IFC model as usual.
2. In {{ui:Models}} on the left, click {{ui:Add a model…}} and choose one or more IFC files. Each appears in the list and in the 3D view.
3. Untick a model to hide it; tick it to show it again.
4. When both the first file and the added one have map coordinates (a map conversion; see [Georeference a model](topic:georeference-any-projection)), BimCraft places the added model by them: it is moved, turned and scaled to fit the first model, and the list says {{ui:by coordinates}}. A file without them is put where the file itself says and is marked {{ui:no coordinates}}. If the two files name different coordinate systems it is marked {{ui:other system}} and is not moved by them.
5. If a model comes in at the wrong place (a different survey point), place it: see Put a model where it belongs, below.
6. The model with the dot is the one you edit. Click another model's dot to edit that one.
7. Click × beside a model to take it out of the scene.

## One tree and one level list

With more than one model open:

- The {{ui:Model tree}} has a branch for each model, the one you edit first and marked. A branch is built when you first open it, or when you pick one of its elements, so a large model you never open costs nothing. The box on a branch hides or shows the whole model; the boxes under it hide a site, a level or one element.
- The level list is grouped by model. Where levels of different models stand within 1 mm of the same height they are also listed once under {{ui:All models}}: one click hides that level in every model, in plans and in 3D.
- Click an element of any model in the view to select it. {{ui:Properties}} names its model and is read only unless it is the one you edit.

## Put a model where it belongs

Click {{ui:Move}} under a model, then either:

- Type {{ui:X}}, {{ui:Y}}, {{ui:Z}} (added on top of where its file, or its map coordinates, put it) and {{ui:Turn°}} (counterclockwise in plan, about the upright axis), and click {{ui:Apply}}. {{ui:About}} chooses what the turn goes round: the model's own origin, or a point you choose with {{ui:Pick point}}.
- Or click {{ui:By two points}}: click a point on the model you move and then where it goes, then a second pair. The second pair gives the turn. Esc cancels.

{{key:Mod+Z}} takes a move back. A move of the model you edit itself is only for this visit.

### Places are kept

The place of each added model and of the point cloud is written into the model you edit (property set CadCraft_Places: file name, size, a short code of the first megabyte, X, Y, Z, turn and, for a cloud, its tilt) when you make a move, and for every added model and cloud when you save. The record is measured from the model you edit. Open that saved model again, add the same files, and each goes back to its place; the status line says so. A file that changed since is still placed, and is named as changed. The record matches by file name, so a renamed file is not recognised.

To make one file of them, see [IFC fix-ups](topic:ifc-fix-ups): {{ui:Merge files into one project}} with their places.

## A model from a mesh program (FBX)

In the lab build. For coordination you can put an FBX file beside the building: equipment, a duct run or a site model made in a modeling program.

1. With the building open, click {{ui:Add a model…}} (or open the file) and choose the .fbx file. It appears in the list marked {{ui:reference}}.
2. It comes in with its own names, groups and colors, in the units and up axis the file states. It has no map coordinates, so it sits where the file puts it: use {{ui:Move}} under it to move or turn it.
3. Hide it, measure on it and check it in {{ui:Clash check}} like any model. Its mesh objects are in the class {{ui:BuildingElementProxy}}.
4. Click its dot to see its names and groups in the {{ui:Model tree}}.

The FBX file itself is never changed. Textures, lights, cameras, skins and animation are not brought in (an animated file shows its rest pose). The file must be FBX 7 (2011 or later), binary or text, with no more than 1.5 million triangles. Opened with no building open, an FBX file opens on its own.

## Open the team's models

When the open model is a cloud file in a team project, {{ui:Open the team's models}} appears under the list. It opens the project's other IFC models beside this one, each moved by the offset the project set. Models hidden from you stay out and are counted; a model the project turns is turned about its own file origin, before the offset, and counted too; files that are not IFC (a DWG, say) are skipped and named in the status line. A model that is already open is never opened twice. The button is hidden for a file that is not in a team project.

## What you should see

- Every model in the first model's coordinates: by map coordinates where both files have them, otherwise as its file places it. Models exported from the same project line up without moving anything.
- A model is placed when you add it. If you change the first model's map coordinates afterwards, take the added model out and add it again.
- Picking an element of a model you are not editing shows its properties read only, with {{ui:Edit that model}} to switch.
- {{ui:Color}}, the {{ui:Changes}} list, placing library items and {{ui:Save as IFC}} work on the model you edit. Hide, isolate, see-through and {{ui:Select all}} work across every model.
- {{ui:Save as IFC}} downloads the model you edit, with its changes and the kept places only. Editing several models at once is not built.

## Common mistakes

- **A model is far away or missing.** Its file uses other coordinates, or its map coordinates are wrong. Use {{ui:Fit}} to find it, then {{ui:Move}} it into place.
- **Delete or Copy is grayed out on a picked element.** It belongs to another model: switch to it first.
- **Opening a file with Choose a file replaced everything.** That starts a new scene. Use {{ui:Add a model…}} to add files to the one you have.

## Next

- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [Color elements by a property](topic:color-by-property)
- [Work on a project in several tabs](topic:project-tabs): separate documents, not models in one scene
