---
title: Open the scene in another program
summary: Save the scene as a USD file or a glTF file for any program that reads them, or open it from Studio in a program on this computer.
section: tasks
order: 35
keywords: keep up to date, live link, open in, usd, gltf, glb, export, rendering program, archviz, studio, usdview, send, hand-off, package, unreal folder
---

Choose an **Open in** entry in the Engine list of {{ui:Render}} to take the scene to another program. Nothing comes back to the model.

## A file for any program

- **USD file** saves the scene as `.usdc` (or `.usdz` when the model carries pictures): the [same file as Save as USD](topic:usd), with materials, lamps and cameras. It keeps instancing and the exact material values. Most renderers, game engines and viewers read USD.
- **glTF file (.glb)** saves the lighter glTF 2.0 file with materials, textures, lamps, the camera of the view, the sun and repeated parts written once; see [Send the model to a rendering program](topic:model-for-rendering) for what it carries and leaves out.

- **Unreal project folder (.zip)** saves the folder [Send the scene to a game engine](topic:render-unreal) writes, for a project on any computer.

All three work in the browser and in Studio.

## In Studio: open it in a program

Studio lists the programs it finds on this computer that can open the scene: usdview if it is on your search path, and the computer's own program for the file type. Choose one, choose USD or glTF where it reads both, and click {{ui:Render}}. Studio writes the package into a new folder under Documents (`CadCraft hand-off`; nothing is overwritten, each send gets its own folder) and starts the program on it, then says where the files are.

| Program | Reads best |
|---|---|
| usdview | USD |
| The computer's own program | Whatever the computer has for the file type |

Studio only starts programs from this fixed list; it does not run anything the page asks for by name, and it never starts a program under the GNU GPL license (see [Draw the picture with another program](topic:render-other-program#programs-cadcraft-never-runs)). Any program that reads USD or glTF opens the file from **A file for any program** above.

## Keep the copy up to date

Tick **Keep the copy up to date** in the Open in entry for a USD or glTF file, before you save. The browser asks where to save the file, and from then on the same file is written again with the same options: **When** is on every save of the model (the default), or after 5 to 600 seconds without a change (20 is the default). The status line says "Copy for scene.glb written 14:03:20"; {{ui:Write now}} writes it at once and {{ui:Stop}} ends the link.

- One write at a time. A change during a write queues one more. If the scene takes longer to write than the pause, the pause becomes longer and the status line says so.
- The browser writes to a hidden swap file and swaps it in when it is complete, so the other program never reads half a file. The other program reads the new file when it reloads; nothing is read back.
- If a write fails (the file is locked or read-only, the permission is gone, the disk is full) the link stops and says why. Saving the model is never held up. After you mend the cause, {{ui:Write now}} starts it again.
- The file name, format and When are saved with the model, but the link never restarts by itself: after you open the model again, the dialog offers **Resume keeping the file up to date** and asks you to pick the file again.
- A browser that cannot write to a chosen file again (Firefox, Safari) shows the tick off with a line saying why. In Studio this has not been checked yet.

:::note
Twinmotion, Enscape and other visualization programs are not in the list: CadCraft has not been checked with them and makes no claim about them. A glTF or USD file from here is the route in; see the notes on [plug-in renderers](topic:model-for-rendering#enscape-and-other-plug-in-renderers).
:::
