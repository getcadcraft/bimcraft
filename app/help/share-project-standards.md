---
title: Share project standards
summary: Save a project's hatch patterns, materials, view templates, door and window styles, tags, annotation sizes and pen table as one readable file, and read it into another project, choosing what to bring in.
section: tasks
order: 178
keywords: standards, standards file, project standards, office standard, transfer standards, share, copy between projects, hatch patterns, materials, view templates, door styles, window styles, tag definitions, tag style, annotation sizes, pen table, ccstandards
---

## What you'll do

Take the standards you set up in one project into another, without taking the building with them.

## Save the standards

1. Open the project that has the standards you want.
2. Click {{ui:Save standards}} beside {{ui:Save}}, or choose {{ui:Save standards}} in the {{ui:File}} menu.
3. A file ending in `.ccstandards.json` is downloaded. It is plain JSON text: you can open it, edit it, keep it with your office files or send it to someone.

It holds the project's hatch patterns, materials (with the pictures of photo materials inside), view templates for every kind of view, door and window styles, tag definitions, the tag style, the annotation sizes you have set and the pen table. Lengths are in millimeters.

In a layout with a command line you can also type `SAVESTANDARDS`, and `READSTANDARDS` for the next part.

## Read them into another project

1. Open the other project and click {{ui:Read standards}}. Pick the file.
2. The window lists what the file holds. {{ui:New}} is something this project does not have. {{ui:Differs from yours}} is something with the same name but different settings. What is already the same is named in one line.
3. Tick the new ones you want, or click {{ui:Tick all new}}.
4. For one that differs, choose {{ui:Keep mine}}, {{ui:Replace mine}} or {{ui:Add under a new name}}. It is kept unless you choose otherwise.
5. Click {{ui:Bring in}}. One {{ui:Undo}} takes all of it back.

The tag style, the annotation sizes and the pen table can only be kept or replaced. A view template cannot replace one of yours with the same name for another kind of view: keep yours, or add it under a new name.

A ticked material that draws with a hatch pattern you do not have brings the pattern with it, and a tag style that prints a tag brings its definition. The message says which.

Your own [drawing standards](topic:drawing-standard) go in the file too, with their pen set and countries. Reading one tied to the project's country offers it.

## What replacing changes

- A view template: every view that follows it.
- A door or window style: every door and window that follows it.
- A material: everything built of it. Faces painted with a replaced photo material show the new picture.
- A tag style or an annotation size: every tag or text of that kind.
- The pen table: how the project prints.
- A tag definition: the values already written on elements stay as they are.

## Good to know

- What belongs to one building is not carried: the crop box of an elevation or 3D view template, its chosen design option, a ceiling plan template's underlay, and tag heads you drew yourself.
- Line styles, text styles and dimension styles are not part of the file: BimCraft has no named ones to save.
- A file written by a newer version is read as far as this version understands it, and what is left out is listed.
- A file that is not a standards file is refused with the reason, and nothing changes.
