---
title: Place an elevation and open its view
summary: Put an elevation marker on the floor plan, point it the way it looks, then find its drawing in the project browser, edit in it and put it on a sheet. Steps for the ribbon layouts and for the classic layout.
section: tasks
order: 35
keywords: cut priority, section priority, elevation, elevation view, elevation marker, elevation tag, place an elevation, new elevation, make an elevation, exterior elevation, side view, front view, view from a point, where is my elevation, open elevation, elevation on a sheet, flip elevation, rename elevation, north elevation, tile views, split view, plan and 3D side by side
---

## What you'll do

Make an elevation of your own: a drawing of the building seen from a point you choose, looking the way you choose. It takes two clicks on a floor plan. The drawing is then listed with the building's other elevations.

:::note
The four sides are already there. Every building has North, East, South and West elevations in the {{ui:Project browser}} under {{ui:Elevations}} without placing anything, and every floor plan shows a mark for each of them outside the building (a circle with its letter and a filled pointer towards the face). Click a mark to open that elevation as a view. The marks move out when the building grows. Place one of your own when you want a view from somewhere else: square to an angled wing, from inside a courtyard, or of one wall inside a room.
:::

## Where the tool is

- Ribbon layouts: {{ui:View}} › **Create** › {{ui:Elevation}}.
- Classic layout: turn on {{ui:Draw}}. {{ui:Elevation}} and {{ui:Section}} are buttons in the Draw row, next to {{ui:Ceiling}} and {{ui:Roof}}.
- Any menu style: the command is named Elevation; the command palette finds it, and the command line takes ELEVATION.

## Steps

1. Choose {{ui:Elevation}}. An elevation is placed on a floor plan, so if you were in the 3D view BimCraft shows the plan of the level you were on. The pointer says **Click where the elevation stands**.
2. Click where the view is taken from. For an outside elevation, click outside the building, a little way off the wall you want to see.
3. The pointer now says **Click the way it looks**. Move towards the building: an arrow shows the direction, and the short line across your first click is the edge the view looks from. Click.
4. A circle with a number and a pointer appears on the plan. That is the elevation marker. The first is 1, the next 2.
5. Press Esc to finish, or carry on and place another.

Placing a marker is one step: {{key:Mod+Z}} takes it back.

## Open the drawing

The plan stays in front of you after the second click. The drawing is in the {{ui:Project browser}}:

1. Click the marker on the plan, or open {{ui:Elevations}}. Yours is listed after the four sides as **Elevation 1**.
2. Click its row (or the pencil button {{ui:Edit in this view}}) to see the drawing in the plan area and work in it: move walls, doors, windows and levels, add notes and dimensions. See [Edit in elevations and sections](topic:edit-in-elevations).
3. A plan row takes you back to the plan. To put the view on a sheet of your own, see [Views and sheets](topic:views-and-sheets).

In the classic layout the project browser is in the left panel while {{ui:Draw}} is on. In the ribbon layouts it is the {{ui:Project Browser}} tab under Properties.

For a curved wall or a run of walls laid out flat at true length, with station marks, see [Unrolled elevation with stations](topic:unrolled-elevation).

## What the view shows

- Everything in front of the marker, as far as the building goes. Nothing behind it.
- The levels, with their names and heights.
- If the marker stands inside the building, whatever it stands in is cut there, as a section cuts it. For a clean outside elevation, stand outside.

## Change it

Pick the marker on the plan (hold Ctrl or Shift and click its circle with {{ui:Select}}; a plain click opens its view). Properties has:

- {{ui:Label}}: its number or a name of your own, up to 8 characters.
- {{ui:Flip the view}}: look the opposite way from the same spot.
- {{ui:Look as far as}}: how far in front of the marker the view reaches. 0 shows everything.

**Rename it on the plan.** With {{ui:Select}}, double-click the number or letter in the marker (the same works on a section line's letter and on a callout's tag). A box opens right there: type the new name, then {{key:Enter}} keeps it and {{key:Esc}} leaves it as it was. Clicking away keeps it. {{key:F2}} does the same for the marker you picked, or for the one you last clicked. A section or elevation name is up to 8 characters; a name another view of the same kind already has is refused, and the box stays open. The browser, the view's tab and its title on a sheet take the new name at once, and one Undo brings the old one back. The four built-in sides keep their names. A double-click anywhere else on the marker still opens its view.

Press Delete to remove the marker and its drawing. Undo puts both back.

:::tip
To see the plan and the 3D view at the same time while you work, use {{ui:View}} › **Windows** › {{ui:Tile Views}} in the ribbon layouts, or {{ui:Split}} in the classic layout. A click on a view tab goes back to one view. For two to four tiles that each show a view you choose, and arrangements saved by name, see [Tile Views and view sets](topic:view-sets).
:::

## Cut priority: where two cut elements overlap

In a section, where two cut elements overlap (a wall running past the edge of a floor, a column through a floor) the one with the higher **cut priority** is drawn whole and the other stops at it, with one line between them and no doubled fill or hatch. Equal priorities leave both as drawn before.

- **Start values** by category (the higher number wins): columns 900, beams 800, structural floors 700, walls 600, roofs and other floors 500, other elements 400, finishes 200. Change them in {{ui:Properties}} › **Cut priority**, under *Cut priority start values by category*; they are saved in the project.
- **One element:** select a wall, floor, column or beam. {{ui:Properties}} › **Cut priority** takes a whole number from 0 to 999; leave it blank to use the value of its type, else the start value of its category.
- **One type:** for an element that has a type (a wall, floor, beam or column type), {{ui:Properties}} › **Cut priority of the type** sets one value for every element of that type with no value of its own. It is saved in the project with the type.
- **Per section:** the section's settings have **Use cut priority** (on to start with). Off draws the section as before. A file from before has no value and draws with the start values.
- It changes what is drawn only: quantities, volumes and the 3D body stay as they are. Straight walls, floors, beams and columns are resolved; a cut that comes from a sloping or curved mesh face is drawn as before.  Elevations are drawn as before.
- It is kept in the IFC as the property set CadCraft_CutPriority (property Priority on an element or on its type, one property per category on the project).

## Limits

- A marker cannot be dragged or turned on the plan yet. Delete it and place it again, or use {{ui:Flip the view}}.
- In the list of views you can add to a sheet, an elevation of your own is listed with the sections.
- Door and window tags are drawn on the four side elevations, not on one you placed.

## In the IFC

The marker is saved in the file as an IfcAnnotation named "Elevation 1" with the object type "Elevation marker", in the level it was placed on. Another program shows it as an annotation; the drawing itself is made by BimCraft from the model each time.

To cut a column, floor or beam out of a wall, or a wall out of them, see [Join walls, floors, columns and beams](topic:join-elements).
