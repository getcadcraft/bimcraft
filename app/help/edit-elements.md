---
title: Delete, cut, copy and paste building elements
summary: Pick walls, doors, furniture or anything else in an IFC model; delete them, cut them, or copy and paste them where you click, in place, or on another storey.
section: tasks
order: 156
keywords: edit bar, mini toolbar, floating toolbar, selection bar, context toolbar, match properties, match type, same as, brush, copy settings, same type, delete, remove, erase, cut, copy, paste, duplicate, move, select all, pick all, building element, wall, door, window, stair, opening, undo
---

## What you'll do

Change what is in an IFC model: take out elements you do not want, copy a wall or a set of furniture to another place, or move elements by cutting and pasting them. Every change is one step you can undo, and saving writes a new file, so your original stays as it was.

## Steps

1. Open an IFC model. See [Open an IFC model and look around in 3D](topic:open-ifc-model).
2. Pick what you want to change: click an element, hold {{key:Mod}} or {{key:Shift}} and click to pick more, or press {{key:Mod+A}} ({{ui:More}}, {{ui:Select all}}) to pick every element shown.
3. Then:
   - **Delete:** press {{key:Delete}}, or {{ui:More}}, {{ui:Delete}}.
   - **Copy:** press {{key:Mod+C}} or click {{ui:Copy}}.
   - **Cut:** press {{key:Mod+X}}, or {{ui:More}}, {{ui:Cut}}. The elements go, and you can paste them.
4. To paste, press {{key:Mod+V}} or click {{ui:Paste}}. A see-through box the size of what you copied follows the pointer on the storey chosen in the placing bar. Press {{key:R}} to turn it 90°, then click where it goes. Each click places another copy; press {{key:Esc}} to stop.
5. Or press {{key:Mod+Shift+V}} ({{ui:More}}, {{ui:Paste in place}}): after a cut the elements go back exactly where they were; after a copy the copy goes right beside the originals.
6. Click {{ui:Save as IFC}} to download the edited model.

## The edit bar beside the selection

Click a wall, a door, a chair or anything else in the plan or in the 3D view and a small bar appears next to it. It shows the tools you would otherwise look for in the toolbar: for a door or a window the {{ui:Change to}} choices first, then Move, Copy, Rotate, Mirror, Split (a wall) and Delete. {{ui:More…}} at its end opens the whole right-click menu. A button does what the same toolbar button does.

- The bar sits above the picked element, or below it when there is no room above; it follows when you pan or zoom, and it is gone when the element scrolls out of view.
- It is not there while a tool runs, while you draw or drag, while a menu or a dialog is open, or when nothing is picked. Typed sizes on the element stay as they are.
- From the keyboard press {{key:Alt+B}} to move focus to the first button, use the arrow keys to move along the bar, {{key:Enter}} to run a button and {{key:Esc}} to go back to the view. You can change the key under Keys.
- To turn it off, clear {{ui:Show the edit bar beside the selection}} in Settings. The choice is kept on this computer.

## Right-click for the same tools

Right-click an element in the plan or the 3D view and a menu opens at the pointer. What it offers depends on what is picked, and the groups are set apart by lines: first what applies to the pick ({{ui:Replace…}} for doors, windows, walls and furniture; {{ui:Change to window}}, {{ui:Change to door}} and {{ui:Change to opening}} for doors, windows and wall openings; with a mixed pick only what applies to every element, see [Change a wall, door or window](topic:change-a-wall-or-door)), then {{ui:Move}}, {{ui:Copy}}, {{ui:Rotate}}, {{ui:Mirror}}, {{ui:Align}}, {{ui:Array}}, {{ui:Delete}}, {{ui:Duplicate}}, {{ui:Create similar}}, {{ui:Match properties}}, {{ui:Copy to levels}} and {{ui:Pin}} or {{ui:Unpin}}, and {{ui:Split wall}} when the element is a wall. The element under the pointer is picked first. Each entry starts the same tool as the toolbar. Right-click on empty space for {{ui:Paste}}, {{ui:Paste in place}}, {{ui:Select all}} and {{ui:Fit}}. While a tool is running, a right-click works as before (in the plan it ends the wall you are drawing), and dragging with the right button still pans where your mouse style says so. {{key:Esc}} closes the menu.

## Match properties

You changed one wall to the right type and want the others the same. Match properties is in the lab build (0.14).

1. In the plan, pick the one element that is right.
2. Press {{ui:Match properties}} (in **Properties**, on the model bar, in the right-click menu, or {{key:Shift}}+{{key:P}}). The pointer becomes a brush, and a small list shows what is carried. In a layout with a command line, such as the PRO-cad1 Ribbon, {{key:Shift}}+{{key:P}} types P into the line: press {{key:Enter}} to start. In that ribbon the command is also on the {{ui:Modify}} tab, under the arrow beside {{ui:Copy}}.
3. Untick anything you want the others to keep.
4. Click another element of the same kind, or drag a window over several: left to right takes what is wholly inside, right to left what it touches.
5. Press {{key:Esc}} or {{ui:Done (Esc)}} when you are finished.

What is carried:

- **Wall**: type, height or top (a top that goes to the level above keeps that rule on each wall's own level), location line, base offset. Naming another location line does not move the wall.
- **Door** and **Window**: type, width, height, and a window's sill height.
- **Floor**: type and thickness.
- **Column**: type (shape, material, steel section), section size, height or top, base offset.
- **Beam**: type, section size, height or top.

Elements of other kinds are skipped and counted in the status line, and so is a door or window too big for its wall. Each click or window is one {{ui:Undo}}. The ticks stay as you left them until you close the page. Ceilings, roofs, stairs, railings, pipes and ducts cannot be matched, nor can elements from a file made in another program or doors and windows placed from the Library.

A pinned door, window, floor, column or beam is not changed: a click or window that includes one changes nothing and says it is pinned. Unpin it, or leave it out of the window.

## What goes with an element

- **Stairs, ramps, railings and roofs** copy and paste into the same model or another one; see [Copy and paste](topic:copy-paste#insert-from-a-model-file).
- **Parts:** a stair takes its flights, a curtain wall its panels, anything made of parts takes them all.
- **Openings:** a wall takes the openings cut in it. Deleting a door or window also takes the opening it filled, so the wall closes, as it does in an authoring program. Deleting a wall drawn in BimCraft also deletes its doors and windows and re-joins the walls left. Deleting a wall from a file made elsewhere leaves its doors and windows where they were.
- **Data:** a copy has the same type, materials, property sets and quantities as the original, and a new GlobalId. Changing a value on the copy later leaves the original alone.
- **Library items** keep their library data; a copy gets the next free item number, and a cut item pasted back keeps its own.

## What you should see

- "Deleted: …" or "Pasted: …" in the {{ui:Changes}} list. {{key:Mod+Z}} takes the last change back; {{key:Mod+Y}} puts it back again. What assistants and scripts did can be saved and played on another model: [a steps file](topic:assistants#a-steps-file-play-what-tools-did-on-another-model-in-the-lab).
- After a delete, the status line says how many parts and openings went too.
- Pasted elements are picked, so you can paste in place again to make a row, or delete them.

## Good to know

- Copies use the same geometry as the original (IFC lets elements share it), so the file grows very little.
- Walls, doors, windows, floors, ceilings, columns and beams drawn in BimCraft paste into any model, also in another tab (in the lab build, 0.15): see [Walls, doors and floors into another model](topic:copy-paste#walls-doors-and-floors-into-another-model). Other building elements paste into the model they were copied from, in the same tab. To use placed library items in another model, copy one item at a time: see [Copy, paste and duplicate library items](topic:copy-paste).
- Storeys, spaces, buildings and the site cannot be deleted or copied. Pick the elements in them instead. A room drawn in BimCraft comes from the walls round it: delete a wall to join two rooms.
- Walls, doors and windows drawn with BimCraft's own wall, door and window tools are copied and pasted, but not cut or duplicated: the status line says so. {{ui:Paste}} puts them on the level you are looking at, without a box to place. To put them on several floors use {{ui:Paste to levels}} or [Copy to levels](topic:copy-paste#copy-to-levels). Delete works.
- Copy also puts the names and properties of what you copied on your clipboard as text, to paste into a spreadsheet or an e-mail.

## Common mistakes

- **{{ui:Delete}} is grayed out.** Nothing is picked, or only storeys or spaces are. Point at it to read why.
- **Paste says the elements came from another model.** They were not drawn in BimCraft, and you opened another model since you copied them. Open the first model again and copy them there.
- **The pasted copy is on another floor.** The placing bar's {{ui:Storey}} decides where it goes; pick the storey before you click.

## Related

- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [Keys and mouse](topic:keyboard#edit)
