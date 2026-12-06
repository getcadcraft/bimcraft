---
title: Export the model as FBX
summary: Write the open IFC models as one FBX file for animation, game and rendering programs, with every element named, in its storey and building.
section: tasks
order: 142
keywords: fbx, export, animation, game engine, unity, unreal, blender, 3d programs, elements, storeys, colors, meters
---

{{ui:FBX}} on the toolbar (or {{ui:Export FBX (.fbx)}} in the File menu of the menu and ribbon styles) writes what is open as one binary FBX 7.4 file: every model that is shown, federated ones where you placed them.

## What is in the file

- **A tree you can read.** Each model is an object, then its building, then one object per storey (in elevation order; "Unplaced" for elements on no storey), then one object per element, named as in the model (its name, else its class and tag).
- **Shapes and colors.** Each element has its triangles with the normals the 3D view draws, and one material per color with its base color; a see-through color carries its opacity. Pictures (textures) are not written, because the 3D view's shapes carry no texture coordinates.
- **Meters, Y up**, as the 3D view draws, lifted so the first model's level 0 is at zero height. The unit and the up axis are written in the file.
- **Left out:** hidden elements and rooms and spaces. Show them first if you want them in the file.

The status bar says what was written, for example "Saved House.fbx: 212 elements in 2 storeys, 14 materials, 48,300 triangles, meters, Y up."

Other formats from the same model: [Send the model to a rendering program](topic:model-for-rendering) (glTF), [Export the model as Collada or for Google Earth](topic:collada) and [Export the model as USD](topic:usd).
