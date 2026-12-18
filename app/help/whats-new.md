---
title: What's new in 0.12.1
summary: A patch release to 0.12: a guided tour, menus that stay on screen, a full-screen crosshair, tear-off toolbars, the finished PRO-cad1 layout with a compact ribbon, a faster first paint and new Settings.
section: start
order: 5
keywords: whats new, what's new, 0.12.1, patch, release notes, changelog, changes, version, new features, guided tour, tour, start card, menus, crosshair, tear-off toolbars, pro-cad1, ribbon, compact ribbon, settings, tooltips, units, add-ons, problems panel, pen, stylus
---

This is what changed in BimCraft 0.12.1, a patch release to 0.12. It switches on a set of interface features that were finished but until now ran only in our test builds. Everything in 0.12 is still there: see What's new in 0.12 (earlier).

## In the lab build (0.16)

- **Assistant suggestions you have not decided are kept** in this browser and offered again when you open the file: **Bring back** or **Discard**. A file never saved keeps none. See [Suggestions you have not decided are kept](topic:check-assistant-suggestions#suggestions-you-have-not-decided-are-kept).
- **BimCraft: check a pretensioned beam to ACI 318-19**: strand stress, stresses at transfer and in service, and bending strength. See [A pretensioned beam](topic:concrete-and-seismic#a-pretensioned-beam).
- **BimCraft: a family shows what its placed elements add up to.** Quantity and cost from your price list for each size, a family total, and the ones without a price. See [What a family adds up to](topic:families#what-a-family-adds-up-to).
- **BimCraft: two pipe branches meeting a pipe from opposite sides become one double tee, double sanitary tee or double wye.** See [The fittings, made for you](topic:pipes-and-ducts#the-fittings-made-for-you).
- **BimCraft: a beam bearing check measures how far each beam end sits on its wall, column or girder and lists the short ones.** See [Beam bearing](topic:design-checks#beam-bearing).
- **BimCraft: the space around an electrical panel.** The working space in front of a panel and the dedicated space above it are drawn on the plan and checked. See [Space around a panel](topic:electrical-plan#space-around-a-panel).
- **BimCraft: choose what draws the live view.** {{ui:Drawn with}} picks WebGPU or WebGL 2, and the pick is kept on this computer. See [What draws the view](topic:live-view#what-draws-the-view).
- **BimCraft Visual script 0.3.0: views, sheets, schedules and exports as nodes.** See [From the model to drawings and files](topic:visual-script#from-the-model-to-drawings-and-files).
- **BimCraft: a building from numbers, and city model buildings with their roofs.** See [A whole building from numbers](topic:start-a-new-building#a-whole-building-from-numbers) and [City model buildings](topic:develop-a-mass#city-model-buildings-cityjson).
- **An assistant or script can work the window itself: list and press buttons, run commands, type answers and take a picture of the window.** It is off until you tick **Press buttons and take pictures of the window** under Assistants in Settings. See [Use BimCraft with an assistant](topic:assistants).

## In the lab build (0.15)

- **BimCraft: a saved 3D view keeps its section plane or section box, and shows the model cut that way on sheets, in PDF and in print.** See [Kept with a saved view](topic:section-plane#kept-with-a-saved-view).
- **BimCraft Visual script add-on 0.2.0: every Draw tool is a node, found by name in the Add menu, with a port for each thing the tool takes.** See [Build with a node graph](topic:visual-script).
- **Command line: `cadcraft query` and `cadcraft props` find elements in an IFC model and read their properties, and `cadcraft bim --step` makes one change without a script file.** See [Without a window](topic:assistants#without-a-window-scripts-and-the-command-line).
- **BimCraft: walls, doors, windows, floors, ceilings, columns and beams you drew can be copied into another model, in place or on the levels you tick, with their types.** See [Walls, doors and floors into another model](topic:copy-paste#walls-doors-and-floors-into-another-model).
- **Drafting: an edge of a hatch region or masking region can be an arc.** Press A while you click the corners; DWG and DXF keep the arc as an arc. See [Drafting views](topic:drafting-views).
- **A phase view in a DWG or DXF: the other phases are written pale (layer A-PALE) and what comes out is dashed.** Plans, sections and elevations. See [Views, view ranges and your own sheets](topic:views-and-sheets).
- **Supports and hangers (Plant add-on): drawings as DWG, and the schedule, parts list and calculation report as Excel workbooks.**
- **SuperCad Studio: a model layer switched off also leaves BimCraft's 2D plan.**
- **BimCraft: a pipe spec can carry a fittings table, and elbows, tees and reducers are drawn at its lengths.** The schedule names them; a size the table lacks is sized from the run and says so. See [Fittings table](topic:pipe-specs#fittings-table).
- **BimCraft: material and the sizes of walls, slabs, beams, columns and furniture can be typed in Find's table.** A value that belongs to a type asks first. See [Find elements by class, name or property](topic:find).
- **BimCraft: Duplicate a design option: a new option in the same set with a copy of everything in it, at the same place; one Undo takes it back.** See [Design options](topic:design-options#duplicate-an-option).
- **BimCraft: Copy files to another project.** Documents panel: tick files and choose {{ui:Copy to another project…}}, with the files they use if you like. Nothing there is replaced. See [Copy files to another project](topic:documents-walkthrough#copy-files-to-another-project).
- **Move several files into a folder.** Documents panel: tick files and choose {{ui:Move to folder…}}; history and revisions go with them. See [Move files into a folder](topic:documents-walkthrough#move-files-into-a-folder).
- **BimCraft: door, window and wall types keep their own worked-out values, such as a clear area from width and height; schedules and tags read them by name.** See [Label and schedule your model](topic:tags-and-schedules).
- **BimCraft: save a project's standards as one file and read them into another project, choosing what to bring in.** See [Share project standards](topic:share-project-standards).
- **BimCraft: property sets of your own can be saved to a file and brought into another project.** See [Property sets of your own](topic:edit-ifc-properties).
- **Gravity load takedown: the floor area each beam, column and wall carries, live loads by room use, and the load at each footing.** See [Take down the gravity loads](topic:load-takedown).
- **BimCraft: print settings can be saved under a name on the Print stage and picked later.**
- **BimCraft: DWG and DXF export setups also set line types, text styles and fonts, hatch names, units and project or shared survey coordinates, and work for drawing sets, sheet sets published as CAD files, the assistant and the command line.** See [Save a plan, elevation or section as DWG or DXF](topic:save-dwg-dxf).
- **BimCraft checks where the ground meets each outside wall.** See [Design checks](topic:design-checks).
- **BimCraft: a saved exploded view is pulled apart on a sheet too, on screen, in print and in the PDF, and opening another file starts with the building in place.** See [Pull a building apart in 3D (exploded view)](topic:exploded-view).
- **BimCraft: a Cutting solid carves recesses, sleeves and tilted cuts out of walls, floors, roofs and masses, and stays as a ghost you can move.** See [Cutting solids](topic:cutting-solids).
- **BimCraft: an assistant that may only suggest now shows each proposed change in the 3D view, with old and new values for properties; Accept it, or send it back with a note.** See [Check an assistant's changes before you accept them](topic:check-assistant-suggestions).
- **BimCraft: a straight wall from another program can be made editable.** It keeps its shape, GlobalId, properties, doors and windows; a wall that would change shape stays as it is and says why. See [Open an IFC model](topic:open-ifc-model#make-an-imported-wall-editable).
- **Documents panel: Back up folder puts the whole project folder, history included, into one zip; Restore a backup adds what is missing and overwrites nothing.** See [Documents and revisions (the vault)](topic:documents-walkthrough).
- **BimCraft: Site progress on a phone is a card at the bottom: tap elements, press Not started, Started or Done, and the others in the live session see it. Marked elements take a color while Site progress is open.** See [Play a construction schedule on the model](topic:4d-schedule).
- **BimCraft: a batch an assistant plans can be shown to you first: highlighted in the 3D view, with counts and wall quantities, and made only by your Apply, as one undo step.** See [Connect an assistant](topic:assistants).
- **BimCraft: unrolled elevation: a curved wall, a run of walls or a drawn path as one flat view at true length, with station marks, dimensions and sheets.** See [Unrolled elevation with stations](topic:unrolled-elevation).
- **BimCraft: sun shadows on elevations and sections, on screen and on sheets and PDF, and a shadow study saved as a video.** See [Sun shadows and the sun path](topic:sun-shadows).
- **Documents panel: Archive puts a file away without deleting it; Show archived lists such files and Bring back returns one.** See [Documents and revisions (the vault)](topic:documents-walkthrough).
- **Documents panel: a search box finds files by name, folder, number or state across every folder of the project.** See [Documents and revisions (the vault)](topic:documents-walkthrough).
- **BimCraft columns and stairs choose which plans show them, as walls do.** See [Grids and columns](topic:grids-and-columns) and [Stairs and railings](topic:stairs-and-railings).
- **BimCraft design options: elevations, sections and 3D views each follow their own choice, tags, dimensions and notes go with their option, and rooms ignore walls of options that are not primary.** See [Design options](topic:design-options).
- **BimCraft: Lock this dimension between grid lines, columns and doors or windows as well as walls.** The reference dimension tool measures to them, and Properties says which one follows. See [Make and change walls](topic:wall-tools).
- **BimCraft: a saved view and a view on a sheet keep their phase view; other phases can be hidden or shown pale, and demolition is drawn dashed.** See [Views and sheets](topic:views-and-sheets).
- **BimCraft: Undo keeps working after a save.** See [Connect an assistant](topic:assistants).
- **BimCraft exploded view: roof slabs lift above the top storey, Measure gives the model's distance while the picture is pulled apart, the section reaches over the lifted storeys, and linked models stay in place.** See [Pull a building apart in 3D (exploded view)](topic:exploded-view).
- **BimCraft: a saved 3D view, with its look and mood, can be placed on a sheet and prints in the PDF.** See [Elevations, sections and sheets](topic:sheets).
- **BimCraft frame analysis writes area loads on slabs and walls into the IFC analysis model.** A file that has both beams and an analytical model now asks which to analyze. See [Frame analysis](topic:frame-analysis).
- **BimCraft Systems browser: basins and other placed fixtures show under Serves, loose pipes and ducts show under Not in a system, and each electrical panel is listed by its tag with its circuits and their cable lengths. Only run ends joined to nothing are marked open. The color box on a system shows the color the plan draws it in.** See [Systems browser](topic:systems-browser).
- **Frame analysis: drag a point load along its member, with snaps to the ends, middle and thirds.** See [Frame analysis](topic:frame-analysis).
- **BimCraft Scale now resizes notes, dimensions, tags, drafting and placed pictures with the elements, takes a whole floor plan with Select all, and can scale wall thickness and door, window, column and beam sizes too.** See [Move, align and distribute](topic:move-align-distribute).
- **BimCraft: draw your own grid, level and section heads in the family editor and use them through grid, level and section types.** See [Draw your own grid heads](topic:draw-your-own-grid-heads).
- **BimCraft electrical: project distribution systems from the chosen rule pack, and a whole-building demand report.** See [Circuits, the panel schedule and voltage drop](topic:electrical-circuits).
- **BimCraft: a formula in a door, window or room tag can read the element's properties, is offered in the Tag Room bar and for all room tags at once, and one that cannot be worked out is listed in Problems.** See [Tag elements and schedule by tag](topic:tags-and-schedules).
- **BimCraft: sun shadows on plans and site plans for any date and time, a sun path in 3D, and a shadow study as pictures or a sheet.** See [Sun shadows and the sun path](topic:sun-shadows).
- **BimCraft: a property set of your own can be put on every element of a category or of a type in one undo step, and its fields go out to a spreadsheet and back.** See [Property sets of your own](topic:edit-ifc-properties).
- **Find a command finds a command by the word another program uses, opens when you type over the view (an option), and keeps up to six pinned commands. BimCraft has two more key sets.** See [Keyboard](topic:keyboard).
- **BimCraft: a room keeps its floor and ceiling, which follow when the walls move; Draw a room can make the ceiling too.** See [Rooms, floors, ceilings and roofs](topic:floors-and-roofs).
- **BimCraft: plans take regions with their own view range, and elevations and sections can draw what is further back paler.** See [Views and sheets](topic:views-and-sheets).
- **BimCraft masses: make walls, floors and roofs on the faces of a mass, and update them when the mass changes.** See [Develop a building mass](topic:develop-a-mass).
- **BimCraft scripts: a dry run of a whole batch lists what it would do and changes nothing.** See [Let an AI assistant work with your model](topic:assistants).
- **BimCraft drafting: Spline, by control points or through points, with grips and Convert to polyline; kept in IFC and DXF.** See [Drafting views](topic:drafting-views).
- **BimCraft drafting: insulation lines along any path, details repeated along a line, and placed DWG or DXF drawings turned into drafting lines.** See [Drafting views](topic:drafting-views).
- **BimCraft: sections and elevations follow a scope box, and dependent sections and elevations split across sheets.** See [Views and sheets](topic:views-and-sheets).
- **BimCraft: scope boxes that plan crops, grids and levels follow, and dependent plans that split one plan across sheets.** See [Views and sheets](topic:views-and-sheets).
- **BimCraft: Scale makes elements larger or smaller about a base point, on the plan or by picking in the 3D view; sizes such as wall thickness stay.** See [Move, copy, rotate, mirror, array, align, distribute and pin building elements](topic:move-align-distribute). Z zooms the 3D view to the picked elements, and assistants can scale with the elements_scale tool.
- **BimCraft: room and area tags get frame shapes and a second line, and notes on the plan can have a frame and fields filled from the element they point to.** See [Room and area tags](topic:room-and-area-tags) and [Plan dimensions](topic:plan-dimensions).
- **BimCraft: routed ducts keep above the ceiling and inside the building, and the result says how many meters could not; drains, water and refrigerant lines have the same two boxes and the Head height, with their own meters, and the assistant can route ducts and report the same meters.** See [Route systems automatically](topic:route-systems-automatically).
- **BimCraft ramps: wheelchair and driveway ramps, a rule set to check them against, and grips to move, lengthen and turn a ramp.** See [Floors by outline and ramps](topic:floors-by-outline-and-ramps).
- **BimCraft: in a plan, section or elevation, picked elements or a whole category can be drawn halftone or see-through, for that view alone.** See [Views and sheets](topic:views-and-sheets).

## In the lab build (0.14)

- **Fences follow arcs and smooth curves, and a placed fence is reshaped by dragging its ends and corners (BimCraft and CivilCraft).** The dragging is in BimCraft; in CivilCraft, change the line and make the fence again. See [Stairs and railings](topic:stairs-and-railings).
- **BimCraft: the Systems browser lists every pipe, duct and electrical system as a tree with its source, runs and what it serves, and selects or isolates it.** See [Systems browser](topic:systems-browser)
- **BimCraft: design options, sets of alternatives for part of a model with a primary option, shown per view and kept in the file.** See [Design options](topic:design-options)
- **BimCraft: Ventilation schedule: the fresh air each room needs against what its terminals supply, and the air speed in every duct.** See [Ventilation need for each room](topic:ventilation-need).
- **BimCraft: in a plan, picked elements or a whole category can be drawn halftone or see-through, for that view alone.** See [Views and sheets](topic:views-and-sheets).
- **BimCraft: looks (Hidden line, Clay, Toon, Sketch, Line and wash, Watercolor) and the moods Day, Evening and Night in the 3D view.** See [Looks and moods in the 3D view](topic:looks-and-moods).
- **BimCraft: pen sets by scale and drawing palettes restyle every drawing with one choice, with a preview for color vision differences.** See [Pens per view](topic:trace-pens-stairs-obj).
- **BimCraft: Exploded view lifts the storeys of a building apart in 3D with a slider, on screen, in saved views and in rendered pictures.** See [Pull a building apart in 3D (exploded view)](topic:exploded-view).
- **BimCraft: make property sets of your own, put them on many elements and fill them in together; they are saved as ordinary IFC property sets.** See [Property sets of your own](topic:edit-ifc-properties).
- **BimCraft: a section line can have jogs, so one section steps sideways to pass through what you want to show.** See [Draw a section line](topic:sheets).
- **BimCraft: a curtain system can be attached to a sloped roof; its panes and mullions are cut to the slope.** See [Curtain systems](topic:curtain-systems).
- **BimCraft: every element has a short element number that never changes; find an element by typing it.** See [The Properties panel](topic:properties-panel).
- **BimCraft: in a section, where two cut elements overlap the one with the higher cut priority is drawn whole.** See [Place an elevation and open its view](topic:place-an-elevation).
- **Flood lines in sections and elevations:** the site's flood level, and the level plus freeboard, drawn as labeled dashed lines on screen, on sheets and in PDFs, with a box per view to hide them. See [Site, building and levels](topic:site-building-and-levels).
- **Site: a flood level and utility connections with their capacity, checked against the building.** See [Site, building and levels](topic:site-building-and-levels).
- **Tree makes a light tree from a few numbers, and Planting spreads a natural group of trees and shrubs over an area.** See [Trees and planting](topic:trees-and-planting).
- **A page of a vector PDF is placed in the model as lines you can snap to, with a check that it lines up with the model.** See [Put a picture under the plan](topic:pictures-as-backgrounds).
- **Show on levels sets which floor plans show a wall that runs through several levels, and how it is drawn there.**
- **Any pipe, duct or cable tray run can slope, by a typed slope or its end heights, and Slope again from the outlet repairs a drainage system after edits.**
- **Model dashboard: counts, areas and open findings on one page, with snapshots, trends, targets and a page to share.**
- **A connected assistant can get a picture of a plan, a section, an elevation, a sheet or an issue with its markup.** The issue's picture is the snapshot stored with its view.
- **A connected assistant can read the site (outline, building line, setbacks, servitudes, north) and place the building on it.**
- **Drafting: arcs and circles, and detail pieces you save once and place at any length, turned or mirrored.**
- **Doors and windows: named styles, used on many, changed in one place and shared as a file.**
- **Sheets: calculation blocks, formulas with units that read the model, drawn as a table.**
- **Check stairs: Fit to the rules also widens a stair to the least width of the ticked rules.** It grows to the free side, and a stair between two walls is left as it is, with the reason.
- **Tags: a line of a door, window or room tag can be a formula with units.**
- **5D cost: save versions of the cost plan, show one as a baseline behind the curve, and compare two.**
- **A saved view keeps its phase view.** A saved 3D view remembers Everything, Result of the work, What comes out or As surveyed; opening it applies it. A plan placed on a sheet keeps its own phase view too, and **Other phases pale** draws what the view would leave out as a thin grey outline.
- **Frame analysis: end rules and supports for several members at once.** Pick several members and set their ends, or the feet of several columns, in one step; a field reads Mixed when they differ.
- **Equal dimensions (EQ) along a chain of reference dimensions.** Select the dimensions, press Make equal, and the spaces stay even when an end wall moves.
- **Check connections finds fittings joined to nothing and removes them in one step.**
- **Save the construction schedule as a video.** Save the schedule playing on the model as a video, or a level-by-level build-up when there is no schedule.
- **Stairs: folded-plate and cantilevered-tread stairs.** A stair of any kind but spiral and steel can be built as a folded plate or as treads standing out of a wall; a cantilevered stair with no wall on its side is listed in Check design.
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
