---
title: Dome generator: ModelCraft, CadCraft, SuperCad Studio and the report binder
summary: Where the dome goes in each app: ModelCraft's own geometry, CadCraft's drawing and its 3D tab, SuperCad Studio with no app open, and the project report binder.
section: tasks
order: 7
keywords: dome, ModelCraft, CadCraft, 3D, bodies, plan, section, layers, DOME-3D, SuperCad Studio, no app, preview, report binder, binder, calculations
---

## What you'll do

Use the same panel in every app. The buttons under the panel's picture are the ones the app can use.

## Steps

**ModelCraft.** Press **Place in the model**. The dome becomes one group in ModelCraft's own model, named for the dome, with a body for each part (footing, slab, wall, floors, shell, foam, bars, doors and windows). They are ModelCraft's faces: select them, measure them, hide them by their tag, render and export them (OBJ, glTF, STL). One step that Undo takes back; placing again replaces the dome of the same name; **Remove the dome** takes it out. ModelCraft takes at most 60,000 triangles from an add-on in one call, so a big dome is drawn with fewer steps round, then the 1 mm form membrane and the bars are left out, then big oval, long or joined shapes are thinned; the status line says what was done. The bodies are for looking at; tick **Keep in step** and a dome already placed is placed again, by its name, a moment after you stop typing. The foam and membrane are their own sub-group, so **Hide the skin** hides only them (the same Hide as the Outliner's eye, so the eye shows it closed; it is one undo step and is kept in the file) and **Show the skin** brings them back; placing again keeps them hidden. Elsewhere place again.

**CadCraft.** Press **Draw plan and section** for circles, arcs, polylines, text and dimensions on `DOME-` layers, in the drawing's own units; they plot and export to DXF and DWG. Press **Draw in 3D** to add the dome to the **3D** tab as solids you can orbit, measure and export, in one group tagged `DOME-3D` (hide it by its tag), at the position typed under **Position**. Both are one undo step and both are replaced when you draw again. **Keep in step** keeps both in step with the panel the same way: the 3D drawing, and the plan and section, which are drawn again where they stand now (move the drawing by hand and the redraw keeps its place) as one undo step. Only the lines, text and dimensions the add-on drew for the dome of that name are replaced (the add-on marks them in the file; things you add yourself on a `DOME-` layer stay, and so does a plan drawn with an earlier version: draw it once more). Dimensions or notes you attached to the old lines cannot follow: they are left behind and may point at nothing. **Remove the dome drawing** takes only the marked objects (a plan drawn with an earlier version has no marks, so it is found by its layers). **Remove the dome drawing** and **Remove the 3D dome** take them out.

**BimCraft.** See [the dome in a BimCraft model](topic:dome-bimcraft).

**SuperCad Studio with no app open.** Open the **Dome generator** section under Properties and switch the add-on on in **Add-ons in this window**. With no model or drawing open there is nothing to place the dome in, so there are no Place or Remove buttons; the figures, the picture, the **3D preview**, the checks, the plan and section sheet and the files (IFC, report, bar and spraying schedules) all work. Open BimCraft, CadCraft or ModelCraft beside it and the add-on is carried by that app instead, with its buttons. If you switched it on with no app open, switch it off there before you use it in an app.

**The 3D preview.** Under **Result**, open **3D preview** and drag to turn the dome. Tick **Cut away the front** to see the floors and the inside. It is drawn from the same parts as the model, with flat shading, and costs nothing while it is closed.

**The report binder.** SuperCad Studio's project report binder binds the documents filed with the project. **Add to the report binder** files two: the report (every table of the CSV report, with the notice) and one page with the plan and section, both named as calculations so the binder puts them under Calculations. Make the binder again to bind them. Where there is no project report binder (any app on its own) nothing is filed and the status line says so; **Save the report (CSV)** still gives you the file.

## What you should see

- In ModelCraft, a group named `Dome: <name>` in the Outliner.
- In CadCraft's 3D tab, the dome as faces with their edges; the group is tagged `DOME-3D`.
- In SuperCad Studio, a status line that says how many documents were filed, or that no binder is open.

## Common mistakes

- **Nothing happens in SuperCad Studio.** With no app open there is nothing to place; use the files, or open an app beside it.
- **ModelCraft says it cannot take bodies.** The copy of ModelCraft is too old for add-ons that put bodies in the model.

## Next

- [Getting started](topic:dome-start)
