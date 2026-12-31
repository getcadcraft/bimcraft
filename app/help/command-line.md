---
title: The command line in the status strip
summary: In a layout with a command line, type anywhere and the letters land in the line at the bottom. It lists what matches, keeps a history, and never covers the drawing.
section: tasks
order: 35
keywords: command line, type anywhere, typed command, status strip, status bar, history, arrow keys, enter, space, WALL, DOOR, Duncan layout, Rhino layout, shortcut, keys, command finder
---

## What you'll do

Run tools by typing their names, without clicking in a box first.

## Steps

1. Choose a layout that has a command line: open {{ui:Settings}}, choose {{ui:Global}}, then {{ui:Layout}}, and pick **Duncan** (or **Rhino**). The line sits in the status strip at the bottom of the window.
2. With the pointer anywhere and no box in use, type `wall`. The letters appear in the command line and a list above it shows the commands that match.
3. Press {{key:Enter}}. The Wall tool starts.
4. Click in the command line (or press a key again). With the line empty, the list shows the commands you typed before. {{key:Up}} and {{key:Down}} walk through them; {{key:Enter}} runs the one shown.

## What you can type

- A command word of the menu style in use, where the style has them (`WALL`, `WA`, `DOOR` in the Drafting style).
- The key of a command, as a word: `W` then {{key:Enter}} or {{key:Space}} is Wall, `D` is Door.
- The name of a command, with or without its spaces: `split wall`, `wallrectangle`.
- The start of a word or name, when only one command starts that way.
- Anything else opens the command finder with what you typed.
- Shared parameter files and type tables have the words `SHAREDREAD`, `SHAREDWRITE` and `TYPETABLE`, in every style with a command line.

## Mesh files of a part from a shell (in the lab)

`cadcraft convert part.partcraft.json out.stl` writes a mesh file of a PartCraft part: `.stl`, `.3mf`, `.obj`, `.glb` or `.gltf`. Add `--unit=mm|m|in` (the unit of the numbers; a `.glb` or `.gltf` is written in meters, or in millimeters with `--unit=mm`), `--up=y|z` (the up axis; a 3MF is always Z up, GLB and glTF always Y up) and `--facets=coarse|normal|fine` (or a tolerance in millimeters). The `partcraft` command takes the same three with `build` and `convert`.

## Family sizes from a shell (in the lab)

The `cadcraft` command of the computer's own shell (not this line in the window) saves one family size: `cadcraft convert table.ccfamily.json table.step --size "Large"`, or `cadcraft convert model.ifc window.glb --family "Test window"`. See [Families](topic:families).

The same shell command opens, checks and edits a whole model with no window: see [Script a building model](topic:script-a-building-model).

## Check that saved files are whole (in the lab)

`cadcraft verify house.ifc wall.partcraft.json room.modelcraft` reads the checksum each saved file carries and prints one line a file: `match`, `changed`, `no checksum` or `not readable`. It also answers for the IFC inside a `.ifczip` or `.ccbundle`. `--json` gives the list as JSON.

The exit code is 0 when all match, 1 when one is changed, 2 when one is not readable, and 3 when none is changed but one has no checksum (0 with `--allow-missing`). This is the command line of the CadCraft package for shells, not the drawing command line above.

## Good to know

- {{key:Esc}} empties the line and gives the keys back to the drawing.
- In these layouts a single letter no longer starts a tool on its own: it waits in the line for {{key:Enter}} or {{key:Space}}. Keys with {{key:Ctrl}}, the function keys, {{key:Delete}} and {{key:Esc}} work as before. In the other layouts nothing changes.
- With the cursor in the empty line, {{key:Mod+Z}}, {{key:Mod+Y}}, {{key:Mod+S}} and {{key:Mod+A}} do what they do in the drawing. With something typed in it, {{key:Mod+Z}} and {{key:Mod+A}} act on what you typed.
- While a Draw tool runs, digits stay with the tool (a typed length).
- Typing in a box, a dialog or Settings stays there.
- The history is kept on this computer, 50 commands for each app.
