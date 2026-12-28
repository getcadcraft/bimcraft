---
title: Link other models for coordination
summary: Show another IFC model beside yours by reference (never merged), place it by shared coordinates, map coordinates or two points, snap to it while drawing, and reload it when its file changes.
section: tasks
order: 34
keywords: link, linked model, reference, xref, coordination, federation, structure, MEP, consultant, shared coordinates, survey, map coordinates, reload, unload, document reference, IfcDocumentReference
---

## What you'll do

Draw against a consultant's model (the structure, the services, the existing building) without copying anything into your own file.

A **linked model** is shown in the 3D view and cut on your plans, but it is never changed and never saved into your model. Your model keeps only the link: the file's name and where it goes.

A model you only want beside yours for now, in the same tree and level list, can be added instead with {{ui:Add a model…}} and moved and turned in the same ways: see [See several IFC models together](topic:several-models).

## Link a model

1. In the left panel's {{ui:Linked models}} section, click {{ui:Link a model…}} and choose the IFC file. It shows at once, and its row says **Shown**.
2. Choose where it goes in {{ui:Placement}}:
   - **Shared coordinates** (to start): its coordinates are yours, as when both models were set out from the same origin.
   - **Map coordinates**: both files' map coordinates line them up (both need a map conversion; BimCraft says so when one has none).
   - **By two points…**: click a point on the linked model, then where it goes in yours; then a second pair. The link is moved and turned (about the vertical) to fit.
3. Each link and placement change is one step: {{key:Mod+Z}} takes it back.

## Work with it

- The plans show the linked model cut at the level's cut height as thin lines, and the {{ui:Wall}} tool and the other drawing tools snap to its corners and edges.
- Pick its elements in the 3D view, or click one where a plan cuts it, to read their properties; a linked model is never the one you edit, so its radio button in {{ui:Models}} is off.
- **The file changed?** When the browser can watch the file (a file opened through its file picker, or in Studio), BimCraft reloads the link by itself a few seconds after the file is saved again, and says so. Otherwise click {{ui:Reload}}.
- {{ui:Unload}} hides it and frees the memory; the link stays in your model. {{ui:Load…}} shows it again (you choose the file: a browser cannot open a file by its name on its own).
- The × removes the link from your model.

## How a link looks in each view

Each link has a look for each view, so an architect's model can sit as a quiet gray background on your plans, be bold in a section, and be off in a detail view. The look is display only: the linked file is not changed, and the lighting check and loads still read its rooms when it is hidden or pale.

- {{ui:Look…}} on the link's row opens the choices: **As is**, **Pale** (the link's lines mixed toward the paper), **One color**, or **One color and one pen** (every line of the link in that color and width). **See-through in 3D** ghosts the link in the 3D view.
- **Line weights**: choose **Table by kind** and give a pen width in millimetres for walls, floors and slabs, columns and beams, doors and windows, stairs, services and everything else. Kinds you leave empty keep the model's pens. The table applies to the lines of the plan cut.
- The eye on the row shows or hides the link in the current view only. A badge on the row says that this view has a look of its own.
- {{ui:Use in this view}} keeps the look for the view you are in; {{ui:Copy this look to…}} keeps it for the views you tick; {{ui:Make it the default for this link}} writes it into the link itself, so it travels with the IFC and a view with no look of its own shows the link that way. A link with no default is shown as is.
- Plans, sheets, print and PDF follow what the view shows. Looks per view are kept in the model file (CadCraft_LinkLooks); the default is in CadCraft_Links.

:::note
The look is applied in plan views, in sections and elevations (on screen, on their sheets and in the PDF), in the 3D view and in DXF and DWG files:

- **Sections and elevations** draw the linked model's lines and its cut outline (not filled) as the look for that view says: pale, one color, one pen, or line weights by kind (walls, floors, columns and beams, doors and windows, stairs, services). The look is kept per view, so a section can show the link bold while the plan keeps it pale. Open the section or elevation, then {{ui:Look…}}; a view that has no look of its own uses the link's default. The link is projected on its own, so its lines are not hidden behind your model, and the view grows to hold it unless the view has a crop.
- **The 3D view** has its own look: **Hidden** leaves the link out, **Pale** makes it see-through (at least 70 %), and **See-through** sets the share. One color, one pen and line weights are drawing looks: they do not apply in 3D. With no plan shown, {{ui:Look…}} edits the 3D view's look.
- **DXF and DWG** of a plan, section or elevation put the link on layers of its own, `LINK-<file name>-<kind>` (for example `LINK-STRUCTURE-WALL`), with the look's line weights and colors, so a consultant's model stays apart from yours in the drawing file.

Not done: a link inside a link, and very large links in a section (each section is projected again when it is shown).
:::

## Hide single elements of a linked model in one view

A consultant's column or beam can be in the way in one plan and wanted everywhere else. (In the lab.)

1. In a plan, choose {{ui:Select}} and click the linked element where it is cut. Its properties open.
2. Choose {{ui:Hide in this view}}. It is gone from this plan, its print and PDF, its DXF and DWG and the sheets that show it. Other plans and the 3D view still show it. One undo brings it back.
3. The link's row in the Links list then reads **Hidden in this view:** and a number. Click it for the list by name and class, with {{ui:Show}} beside each; {{ui:Show all}} brings them all back.

The linked file is not changed, and the rooms, loads, lighting check and clash check still read a hidden element. Hidden elements are kept in your model, per view, by their GlobalId (at most 5,000 per link and view), so they stay hidden when the link is reloaded. One that is no longer in the reloaded file is taken off the list, and the status line says how many. A duplicated or dependent view follows its look for the link. You click the element in a plan. To hide it in a section or elevation instead, open that view beside the 3D view, pick the element in 3D and choose {{ui:Hide in this view}}. {{ui:Copy this look to…}} does not carry hidden elements over.

## What you should see

- In your IFC file: an IfcDocumentReference for each link (the file's name), related to the project, and where it goes in the project's property set CadCraft_Links. Opening your model again lists its links as **Not loaded** until you load them.

:::note
Clash checks, Compare and Find can use a loaded link like any other open model: see [See several IFC models together](topic:several-models). In the Clash check, {{ui:Parts of this model}} against {{ui:Linked roofs, slabs and coverings}} checks your own equipment and pipes against the link's roofs, slabs and coverings: see [Check for clashes](topic:clash-check).
:::

:::tip
A services model can put its sockets, switches and panels on the walls of a loaded link, and run the lighting check and the load per room on the link's rooms: see [Use the rooms and walls of a linked model](topic:linked-models-for-services).
:::
