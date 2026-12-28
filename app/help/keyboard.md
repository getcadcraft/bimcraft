---
title: Keys and mouse
summary: Every key, mouse, trackpad and touch action in BimCraft, grouped by what you are looking at.
section: reference
order: 10
keywords: keyboard, shortcuts, hotkeys, keys, mouse, trackpad, touch, orbit, pan, zoom, hide, isolate, see-through, undo, redo, copy, paste, duplicate, save, fit, print view, escape, settings, draw, wall, door, window, plan
---

BimCraft has few shortcuts. Most work is done with the mouse and the panels. Shortcuts written with {{key:Mod}} use Command on a Mac and Ctrl elsewhere. See [Keys, mice and trackpads](common:keys) for how keys are written in this help.

## Everywhere

| Key | What it does |
|---|---|
| {{key:Ctrl+Shift+F}} | Cycle the screen modes: normal, full screen, full screen with the bars hidden. Ctrl on every platform, including a Mac |
| {{key:Esc}} | Leave full screen |
| {{key:Mod+,}} | Open {{ui:Settings}}. See [BimCraft settings](topic:settings) |
| {{key:Tab}} | Move between buttons, checkboxes and values. Every control can be reached from the keyboard |

## 3D view (IFC models)

| Key or action | What it does |
|---|---|
| {{key:F}} | Fit the whole model, three-quarter view (same as {{ui:Fit}}) |
| {{key:Esc}} | Clear the selection, or stop placing or pasting |
| Click | Pick the element under the pointer; click empty background to clear |
| {{key:Mod}}+click or {{key:Shift}}+click | Add an element to the pick, or take it out |
| {{key:H}} | Hide the picked elements. See [Hide, isolate and see through elements](topic:hide-and-isolate) |
| {{key:I}} | Show only the picked elements (isolate) |
| {{key:T}} | Show the picked elements, everything else see-through |
| {{key:Shift+H}} | Show every element again |
| {{ui:Walk}} | Then {{key:W}} {{key:A}} {{key:S}} {{key:D}} or arrows walk, {{key:Shift}} runs, drag looks round, {{key:F}} opens a door or works a switch, {{key:L}} is the flashlight, {{key:Esc}} stops. See [Walk through a model](topic:walk) |
| {{key:M}} | Measure distances and face areas. See [Measure distances, face areas and locations in 3D](topic:measure) |
| Drag with the left button | Orbit |
| Drag with the right button | Pan |
| {{key:Shift}} or {{key:Mod}} and drag with the left button | Pan (handy on a trackpad) |
| Scroll the wheel, or drag with the middle button | Zoom |
| Two-finger scroll or pinch on a trackpad | Zoom |
| One finger (touch) | Orbit; a tap picks |
| Two fingers (touch) | Pinch to zoom, move together to pan |

| {{key:X}} | Section plane on and off. See [Cut an IFC model with a section plane](topic:section-plane) |
| {{key:Shift+X}} | Section box round the picked elements, with the room set in Settings |

There are no keys for {{ui:Top}}, {{ui:Front}} and {{ui:Side}}; use the buttons.

## Edit

The same commands are in the toolbar: {{ui:Undo}}, {{ui:Redo}}, {{ui:Copy}}, {{ui:Paste}} and the {{ui:More}} menu, which shows each key. They work in the 3D view of an IFC model, not while you type in a field. See [Copy, paste and duplicate library items](topic:copy-paste).

| Key | What it does |
|---|---|
| {{key:Mod+Z}} | Undo the last change |
| {{key:Mod+Y}} or {{key:Mod+Shift+Z}} | Redo what Undo took back |
| {{key:Mod+C}} | Copy the picked elements (their names and properties also go to the clipboard as text) |
| {{key:Mod+X}} | Cut the picked elements: copy them, then delete them |
| {{key:Mod+V}} | Paste what you copied: it follows the pointer, click where it goes |
| {{key:Mod+Shift+V}} | Paste in place: where a cut came from, or beside the originals after a copy |
| {{key:Mod+D}} | Duplicate: copy the picked elements and start pasting them |
| {{key:Delete}} | Delete the picked elements, with their parts and openings. See [Delete, cut, copy and paste building elements](topic:edit-elements) |
| {{key:Mod+A}} | Pick every element shown |
| {{key:Esc}} | Select none |

When text is selected on the page, {{key:Mod+C}} copies that text as usual.

## Plan view (Draw)

These work while {{ui:Draw}} is on and you are not typing in a field. See [Draw walls](topic:draw-walls) and [Doors and windows](topic:doors-and-windows).

| Key or action | What it does |
|---|---|
| {{key:V}} | {{ui:Select}} |
| {{key:W}} | {{ui:Wall}} |
| {{key:D}} | {{ui:Door}} |
| {{key:N}} | {{ui:Window}} |
| {{key:H}} | With {{ui:Door}} or {{ui:Window}}: hinges at the other end |
| {{key:Shift}} while drawing a wall | Keep it at 0°, 90°, 180° or 270° |
| Digits and the foot and inch marks (`'` and `"`) | Start typing a length into the {{ui:Length}} box; {{key:Enter}} uses it |
| {{key:Enter}}, {{key:Esc}}, right-click or double-click | End the wall you are drawing; {{key:Esc}} again goes back to {{ui:Select}} |
| {{key:Delete}} | Delete the picked walls, doors and windows; the walls left join up again |
| {{key:F}} with the pointer over the plan | Fit the plan |
| Scroll the wheel | Zoom about the pointer |
| Drag with the middle or right button, or {{key:Space}} and drag | Pan; with {{ui:Select}} on, a plain drag pans too |
| Drag a door or window with {{ui:Select}} | Move it along its wall, or onto another wall |
| Two fingers (touch) | Pinch to zoom, move together to pan |

## Nudge what is picked

With something picked and {{ui:Select}} on, on the plan or in the 3D view. See [Move, copy, rotate and more](topic:move-align-distribute).

| Key | What it does |
|---|---|
| Arrow keys | Move the pick by the step in {{ui:Settings}} (10 mm to start) |
| {{key:Shift}} and arrow keys | Move ten times as far |

## Placing and pasting library items

| Key | What it does |
|---|---|
| {{key:R}} | Turn the item 90° |
| {{key:Tab}} | Wall snap on and off: the item's back goes against the nearest wall |
| {{key:Enter}} in **X, Y (mm)** | Place at the typed position |
| {{key:Esc}} | Stop placing or pasting |

## Editing IFC values

| Key | What it does |
|---|---|
| {{key:Enter}} | Keep the value you typed |
| {{key:Esc}} | Cancel and put the old value back |
| Click elsewhere | Keep the value you typed |
| {{key:Mod+Z}} | Undo the last change. Only while you have unsaved changes and are not typing in a field |
| {{key:Mod+Y}} | Redo what Undo took back |
| {{key:Mod+S}} | Save as IFC. Only while you have unsaved changes; otherwise the browser's own save command opens |

To edit with the keyboard alone: press {{key:Tab}} until a value is highlighted, then press {{key:Enter}} to start typing.

## 2D drawings (DWG and DXF)

| Key or action | What it does |
|---|---|
| {{key:F}} | Fit the drawing or the sheet |
| {{key:P}} | Print view on and off |
| Double-click | Fit |
| Drag with any button | Pan |
| Scroll the wheel | Zoom at the pointer |
| Two-finger scroll or pinch on a trackpad | Zoom at the pointer. Two-finger scroll does not pan |
| One finger (touch) | Pan. Pinch zoom is not built yet for drawings |

## Drawings in 3D

| Key or action | What it does |
|---|---|
| {{key:3}} | 3D on and off (also on the 2D view) |
| {{key:F}} | Extents: the whole drawing |
| Drag with the middle or left button | Orbit |
| Drag with the right button, or {{key:Shift}} and drag | Pan |
| Scroll the wheel | Zoom toward what is under the pointer |
| Two-finger swipe on a trackpad | Orbit; with {{key:Shift}}, pan |
| Pinch on a trackpad | Zoom |
| One finger (touch) | Orbit |
| Two fingers (touch) | Pinch to zoom, move together to pan |

{{key:F}}, {{key:P}} and {{key:3}} do nothing while you type in a field, while the equipment schedule is showing, or when you hold {{key:Mod}} or {{key:Alt}}.

## Files

| Action | What it does |
|---|---|
| Drag a file onto the page | Open it |
| Drag a folder onto the page | Open it as a project folder, with no permission prompt |

## When the working card is up

While the working card is on screen, {{key:Esc}} does what its Stop button does: it stops that job (the newest card, if several are up). It does nothing to a card that has no Stop button, and a text box or a dialog that has the focus keeps its own {{key:Esc}}. Work that never opens the card is not covered.

Some long jobs that run in the background, such as reading a Revit or STEP file with its add-on, also have a {{ui:Hide}} button on the card. Press it to keep working: the card becomes a small pill at the bottom right that says how many jobs run, with the newest one's name and progress. Press the pill (or reach it with {{key:Tab}} and press {{key:Enter}}) to list the jobs, each with {{ui:Stop}} where it can be stopped, and {{ui:Show}} to bring its card back. {{key:Esc}} closes the list and never stops a hidden job. When a hidden job ends, is stopped or fails, a short note says so, and the sound for long jobs plays if you turned it on in Settings. A job that needs the whole window has no {{ui:Hide}}.

## Find a command: other words, pins, typing over the view

{{key:Ctrl+K}} opens Find a command. Besides a command's own name it knows the words other programs use for it, such as "pad" or "pocket", and the line under the name says **matches: the word**. A match on the name itself always ranks first, and every word you type must still match. The word lists are a first guess from common usage and have not yet been checked with daily users of those programs.

- **Pin** a command with the star on its row: up to six, shown first when the box is empty. Drag a pinned row, or press {{key:Alt+Up}} or {{key:Alt+Down}}, to reorder them. Pins are kept in this browser, for each app.
- **Options** are behind the gear in the box. **Open by typing** (off by default): with the view focused and no box or command line waiting for typing, a letter opens the box with that letter. A single-key command of your key set always wins, so that letter still runs the command; so does the first letter of a two-letter key (with the Building modeler keys, W still starts W then L for Wall; with the Drafting program keys, M still starts M then V for Move). **Open at the pointer** opens the box where the pointer is, kept inside the window. **Your own words** adds a word of yours for a command, and removes it again.

Reading another program's shortcut or alias file is not built.

## Key sets for people who come from another program

Settings, Menus, keys and mouse has five key sets beside the default style; each changes keys only and lists every key it sets before you choose it. **Building modeler keys** and **Push and pull modeler keys** are described under Menus, keys and mouse. **Drafting program keys**: L line, M then V move, C then O copy, R then O rotate, M then I mirror, S then C scale, T then R trim, O offset, E erase, D then I dimension, T then X text, Z then E fit the view, W wall. A letter that starts a pair is never also a key by itself, so Move is M then V and Text is T then X. **Mesh modeler keys**: G move, R rotate, S scale, X delete, Shift+D duplicate, H hide, Alt+H show all, 1 front view, 3 side view, 7 top view, the period key fits the view; Wall, Door and Window are W, D and N. Number keys work when no box or tool is waiting for typing. Ctrl and F keys stay as in the default style in these two sets. **Building modeler keys, Ctrl style** is for people who come from a building modeler that works with Ctrl and a letter and the function keys: {{key:Ctrl+D}} move, {{key:Ctrl+Shift+D}} copy, {{key:Ctrl+E}} rotate, {{key:Ctrl+M}} mirror, {{key:Ctrl+U}} array, {{key:Ctrl+K}} scale, {{key:Ctrl+Alt+D}} duplicate, {{key:Ctrl+Alt+K}} Find a command, {{key:F2}} plan view, {{key:F3}} 3D view, {{key:Ctrl+'}} fit the view, M measure. Because {{key:Ctrl+D}} is Move here and {{key:Ctrl+K}} is Scale, Duplicate and Find a command take the Ctrl+Alt keys. {{key:F3}} no longer switches object snaps in this set; use the snap button. The drawing tools keep the default style's keys. Choosing the default style again brings its keys back.

To use the Ctrl style set (in the lab build, 0.16): open Settings, then Menus, keys and mouse, read the keys on its card, and choose it. Duplicate, with any key, does not copy walls, doors and windows drawn with BimCraft's own tools; the status line says so. With a table cell, tree row or system row focused, {{key:F2}} still edits or renames that row.
