---
title: What's new in 0.12.1
summary: A patch release to 0.12: a guided tour, menus that stay on screen, a full-screen crosshair, tear-off toolbars, the finished PRO-cad1 layout with a compact ribbon, a faster first paint and new Settings.
section: start
order: 5
keywords: whats new, what's new, 0.12.1, patch, release notes, changelog, changes, version, new features, guided tour, tour, start card, menus, crosshair, tear-off toolbars, pro-cad1, ribbon, compact ribbon, settings, tooltips, units, add-ons, problems panel, pen, stylus
---

This is what changed in BimCraft 0.12.1, a patch release to 0.12. It switches on a set of interface features that were finished but until now ran only in our test builds. Everything in 0.12 is still there: see What's new in 0.12 (earlier).

## In the lab build (0.14)

- **Tree makes a light tree from a few numbers, and Planting spreads a natural group of trees and shrubs over an area.** See [Trees and planting](topic:trees-and-planting).
- **A page of a vector PDF is placed in the model as lines you can snap to, with a check that it lines up with the model.** See [Put a picture under the plan](topic:pictures-as-backgrounds).
- **Show on levels sets which floor plans show a wall that runs through several levels, and how it is drawn there.**
- **Any pipe, duct or cable tray run can slope, by a typed slope or its end heights, and Slope again from the outlet repairs a drainage system after edits.**
- **Model dashboard: counts, areas and open findings on one page, with snapshots, trends, targets and a page to share.**
- **A connected assistant can get a picture of a plan, a section, an elevation, a sheet or an issue with its markup.** The issue's picture is the snapshot stored with its view.
- **A connected assistant can read the site (outline, building line, setbacks, servitudes, north) and place the building on it.**
- **Drafting: arcs and circles.**
- **Doors and windows: named styles, used on many, changed in one place and shared as a file.**
- **Sheets: calculation blocks, formulas with units that read the model, drawn as a table.**
- **Check stairs: Fit to the rules also widens a stair to the least width of the ticked rules.** It grows to the free side, and a stair between two walls is left as it is, with the reason.
- **Tags: a line of a door or window tag can be a formula with units.** Room tags are not done yet.
- **5D cost: save versions of the cost plan, show one as a baseline behind the curve, and compare two.**
- **A saved view keeps its phase view.** A saved 3D view remembers Everything, Result of the work, What comes out or As surveyed; opening it applies it. (Views placed on a sheet and pale other phases are not built yet.)
- **Frame analysis: end rules and supports for several members at once.** Pick several members and set their ends, or the feet of several columns, in one step; a field reads Mixed when they differ.
- **Equal dimensions (EQ) along a chain of reference dimensions.** Select the dimensions, press Make equal, and the spaces stay even when an end wall moves.
- **Check connections finds fittings joined to nothing and removes them in one step.**
- **Save the construction schedule as a video.** Save the schedule playing on the model as a video, or a level-by-level build-up when there is no schedule.
- **Stairs: a curved flight along an arc.** Three clicks draw it, with tapered steps, handrails on both edges and an optional landing; it is checked at the narrow end.
- Rendering: glass and gem looks have a Dispersion setting, so light splits into colors.
- **Changes and Undo say who made each step:** you, an assistant, or an add-on by name. A filter in Changes shows All, Mine, Assistants or Add-ons.
- **Elevations and sections: pick, move and resize floors, roofs, beams, columns and stairs there; heights catch the levels.**
- **Assistants can propose classification codes.** You accept, change or decline them in Classification › Proposed; nothing becomes a code until you accept it.
- **Assistants: many elements in one request.** An assistant can change a name, a property or the type of walls, doors and windows on many elements at once, as one step you can undo, and is told which elements could not take the change.
- **Progress marked on site.** BimCraft 4D: mark elements Not started, Started or Done with a date, and see what is behind or ahead of the schedule, against a baseline you keep.
- **Floor by outline: rectangle, pick walls, a check.** BimCraft: a floor by outline can be dragged as a rectangle or picked from walls, and a bad outline is marked on the plan when you finish.
- **Cable makeup for a circuit.** BimCraft: a circuit's cable has a makeup, its phase, neutral and earth conductors, sets in parallel and the kind, picked from a list you keep in the project.
- **Crop a point cloud to a box.** BimCraft: crop a point cloud to a box you size and turn; each saved 3D view keeps its own box.
- **Rename on the plan.** BimCraft: double-click the name at a section, elevation or callout marker on the plan to rename the view there.
- **Fences, columns and wall bases on the ground.** BimCraft: fences, columns and the base of a wall can stand on the site's ground and follow it when it changes.
- Every app: Esc stops slow work, the same as the Stop button on the working card.
- **Pipe specs: more starter series for steel, copper and plastic pipe.** Steel schedules 40 and 80, copper types K, L and M, PVC schedules 40 and 80 and PE 100 SDR 11 and 17 join the starters, grouped as inch and metric sizes. Sizes the source pages did not agree on are left out. (Elbows, tees and reducers at the length of the series are not built yet.)

## Fixed

- **Take the tour.** The start card's Take the tour button did nothing. It now opens the guided tour.

## Getting around

- **A guided tour.** "I'm new…" walks you through the app on your first session, from the start card.
- **Menus that stay on screen.** Menus and pop-up panels move back inside the window instead of running off an edge. When the toolbars leave the drawing too little room on a short or zoomed window, the app offers to tighten the layout (one row of tools, a folded ribbon, then icons only). Nothing changes without your Yes.
- **Tear-off toolbars.** In the classic layout, a toolbar's "…" pulls it into its own window.
- **A full-screen crosshair**, with its own switch in Settings.
- **Type anywhere.** In layouts with a docked command line (Duncan, Rhino), start typing with the pointer over the drawing and the letters land in the command line, with the matching commands listed above it.
- **Tooltips in two stages:** the tool's name and shortcut first, one line of description a moment later.
- **Units on import.** A file with no units set asks for its units once, and the answer is kept for that file.

## The finished PRO-cad1 layout

- Smaller typed fields, fonts and close, pin and menu marks in panels; one zoom, one inset and one text size for panels and menus.
- A panel's caret folds only its own section, and what you left open stays open next time.
- The ribbon gets ‹ › scroll buttons when its tools run past the edge, a group's close mark that shows when you point at the group, and shorter labels. With Settings › Toolbar buttons › Icons only, the whole ribbon gets compact.
- Menus, pop-ups and dialogs have drop shadows.
- Pick a layout for this app only or for every app. Toolbar rows (Wrap, 1 row, Automatic) work inside a layout's tool rows.
- The window paints faster at start: the layout's frame is drawn from the first bytes of the page and the app bar stays up while the layout loads.

## Settings

- The sections sit in a new order: Interface first, then Language and units, Input, Other; Input devices is under Input.
- Hardware specs shows the exact report the app would send before you share it.
- The view cube sits at the top or the bottom, the same in every app.
- One list of every "Don't show this again" and "Don't ask again", each with Show again.

## Add-ons and more

- The add-ons on your account load in every app when you are signed in, and an add-on can no longer start twice after a reload.
- An add-on that opens its own screen clears the start card.
- A new version of the Problems panel, one shared pen and stylus handler, About › Report a problem that can add the steps you took, the icon set on every button, and larger icons in the browser tab.
