---
title: Start a new building
summary: Make a blank building model with its levels, draw its walls, place items from the library, and save it as IFC.
section: start
order: 15
keywords: new, new building, blank, empty, start from scratch, template, levels, storeys, floors, create, model
---

## What you'll do

Start a building model from nothing instead of opening one. BimCraft makes a blank IFC model with a project, a site, the building and its levels. You can place equipment and furniture on the levels from the library and save it as an IFC file.

:::note
Walls can be drawn now: see [Draw walls](topic:draw-walls). Doors, windows, floors and roofs are being built next.
:::

## Steps

1. Click {{ui:New building}} under **Open a file or folder**, or on the start page.
2. Type the **Building name**.
3. Choose how many **Levels** it has (1 to 200).
4. Type the **Level height**, floor to floor: for example `10'-0"`, `10'6"` or `3000 mm`. A plain number is feet in the US, millimeters elsewhere.
5. Pick the **Units** the new file shows lengths in (metric or imperial, from the units your Settings offer). Changing it also changes the level height, paper and scale it starts with, until you type your own level height. A Default Policy for the units fixes the choice and says so. The file is still saved in millimeters.
6. Every field is already filled in, so you can leave them all as they are. Under them the box says what you start with: the units, the **Wall type** the Wall tool draws first (pick another from the list if you like) and the first sheet.
7. Click {{ui:Create}}. The levels are stacked from 0, each one level height above the last, and named Level 1, Level 2 and so on. They show in the model tree, and the plan of Level 1 opens beside the 3D view with {{ui:Draw}} on.
8. Draw the walls: click {{ui:Wall}} and two points. See [Draw walls](topic:draw-walls). Rename levels or change their heights in the **Levels** panel.
9. Place items: see [Place equipment and furniture from the library](topic:place-from-library). The placing bar lists every level.
10. Click {{ui:Save as IFC}}. The file is named after the building, for example `Smith's house.ifc`.

## A second building in the same model

With a model already open, {{ui:New building}} first asks **Where it goes**: **Add to this model** (the default) or **Start a new file**.

- **Add to this model** makes one more building under the same site, with its own levels, and nothing that is open is replaced. A level whose name is already used gets the building's name behind it ("Level 1 (Barn)"), because the Levels panel lists every level of the model by height. Levels are not shared between buildings: in IFC a level belongs to one building, and a plan of "Level 1" must not show two buildings' walls under one name.
- **Start point**: where the new building's own origin stands on the site. It starts east of everything already drawn with a gap clear (6 m, our starting figure, not from a standard); type another east and north to put it elsewhere. BimCraft refuses only a start point that is inside another building's outline (the outline is the convex outline of what the model draws of that building, so a spot in the notch of an L-shaped building counts as inside). Standing near, or touching, is your own business. A building that draws nothing yet has no outline.
- The building name must differ from the other buildings' names.
- **Undo** takes the added building and its levels away in one step.
- **Start a new file** closes the open model for a blank one. If the open model has unsaved changes you are asked about them first, and only then.

A building method (the Dome generator's **Concrete shell dome**) works with this too: its dome is placed on the new building's lowest level at the start point, and the first building and its dome stay as they were. A dome that would stand inside another building is not placed, and the status line says which.

## See what a template holds before you start from it

Under **Start from**, pick one of your templates, a team template or a template file, and a preview opens below the list: a picture (the 3D view as it was when the template was saved; a template without one shows a drawn diagram of its levels), the units, the levels with their heights, the sheets, the views, the wall, floor, roof, door and window types, and the add-ons it names. A list shows the first 50 names and says how many more there are. For an add-on that is not added in this browser, the preview says so: its elements stay in the file and show as plain shapes until you add it (see [Add-ons your file uses](topic:add-ons-in-your-file)). Choosing **A blank building**, or a building method from an add-on, shows no preview. A file that cannot be read says why in the preview and {{ui:Create}} stays off for it. Reading a large file shows a short busy line and does not stop you typing the name. A team template has no picture yet: it shows the level diagram.

## Building methods from add-ons

With nothing added, {{ui:New building}} makes the conventional building described above. An add-on can offer another **Building method** in the same dialog, shown as a row of cards above the levels: **Conventional building** and one card for each method the add-on gives, with its name and who it comes from. For example, with the Dome generator on, **Concrete shell dome** makes the building with its first level, opens the Dome generator with a few questions (plan, size, stem wall, floors) and places the dome; its floors become the building's other levels. A method hides the Levels and Level height boxes, because it makes the levels itself, and the template row. Choose **Conventional building** again to get them back. With no add-on offering a method, the row is not there and the dialog is exactly as before. Add-on authors: see `api.wizard.provide` in [Write an add-on for BimCraft](topic:addon-api).

## Good to know

- The model is saved in millimeters, as IFC4. Other BIM programs open it.
- A new building comes with one sheet, **A-101**, holding the plan of the lowest level: A3 at 1:100 when you work in metric units, Tabloid at 1/8" = 1'-0" otherwise. It is empty until the first wall and then shows the plan as you draw. Open it under **Sheets** in the project browser to change its paper, scale or title, add views, or delete it. A building started from a template brings the template's sheets instead.
- To change what every new building starts with (the wall type for metric projects, the levels, the first sheet, the tool that is active after Create), see [Default Policies](topic:default-policies).
- Nothing has to be set up before the first wall. The wall type, the level heights, the units and the sheet can all be changed later.
- **Storeys** in the left panel lists only levels with something on them; the model tree lists them all.
- Until you save, the new building counts as unsaved work. BimCraft asks before you open another file or leave, and keeps a copy in this browser in case the tab closes.
