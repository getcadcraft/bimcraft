---
title: What's new in 0.9 (earlier)
summary: Wall shapes, split, offset, stretch and lock-to-grid, levels below ground, grid dimensions and Measure on the plan, duplicate views with working styles and pen tables, Report as, Collada and Google Earth export, Scan to BIM, wind and seismic analysis, resin printing add-ons.
section: start
order: 9
keywords: whats new 0.9, earlier release, whats new, 0.9, release notes, wall shapes, rectangle, polygon, arc, pick lines, trace outline, offset, join, box stretch, align and lock, split wall, gap, rejoin, lock to grid, grow from, measure from, add a level below, basement, level command, grid dimensions, measure on the plan, working style, duplicate view, own copy, linked view, pen table, print as shown, report as, type a scale, import svg, place in plan, place in model, collada, dae, kmz, google earth, scan to bim, wind load, seismic, finite element, documents panel, resin printing, whats new, what's new, release notes, changelog, changes, 0.8, 0.8.1, version, new features, evacuation, people, queues, acoustics, reverberation, impulse response, flood, wind, earthquake, hazard, life cycle, service life, ids, tags, schedules, move, align, distribute, picture, background, scan to walls, site from civilcraft, panel drawings, framing, solar, pv, split, vrf, fan coil, pipe sizing, cable tray, illuminance, concrete, seismic, compare scan, epsg, projection, documents, template, carbon, cost, energyplus, render engine, open in, usd, glb, unreal, undo, add-ons, pcf, symbols, plants, trace, pens, ribbon, project browser, layout
---

This is what changed in BimCraft 0.9, compared with 0.8.1. The two big themes are a real wall tool and views that behave the way people coming from the big BIM programs expect. Around them come Collada export, assistants that can place electrical devices, Scan to BIM, and wind, seismic and finite-element work in the {{ui:Analysis}} tab.

## New

### Walls

- **Draw whole shapes.** In {{ui:Draw}}, open {{ui:Shapes}} (or pick a shape in the Shape list of the Wall row) for a rectangle, a rotated rectangle, a polygon of 3 to 64 sides, an arc by center, a tangent arc, walls on picked lines, or walls round a closed area you click inside. A rectangle is four walls with four joined corners and one undo step. See [Wall shapes, split, offset, stretch and lock](topic:wall-tools).
- **Set before you draw, change after.** The Wall row has {{ui:Offset}} and {{ui:Join}} (untick to draw free-standing walls). Afterwards use {{ui:Offset}}, {{ui:Box stretch}} and {{ui:Align and lock}} on drawn walls. A moved or stretched wall keeps its doors, windows and dimensions. Every recipe is one undo step.
- **Cut walls.** {{ui:Split}}, {{ui:Gap}}, {{ui:Free ends}}, {{ui:Delete segment}} and {{ui:Rejoin}} cut a wall at a click or where another wall crosses it. A cut through a door is refused. See [Wall shapes, split, offset, stretch and lock](topic:wall-tools).
- **Lock walls to grid lines.** Select a wall along a grid line and tick {{ui:Lock to grid}} in {{ui:Properties}}. With the Grid tool on, type a distance in {{ui:Move by}} for a picked line, and the locked walls follow in one undo step.
- **Shape one wall.** In {{ui:Properties}} of one wall you can attach its top or base to a roof, floor or ceiling, edit its elevation outline, lean it, or cut a wall opening with no door or window. See [Wall shape](topic:wall-shape).
- **Length says which end holds.** {{ui:Grow from}} sets whether the start, the end or the center stays put when you change the length.
- **Length and the plan dimension agree.** {{ui:Measure from}} (center line, inside face or outside face) drives both the Length field and the plan's wall dimensions. It starts on the center line, so the plan's wall dimensions now read the center line where they read the outside face before. Change it in the Wall row, in {{ui:Properties}} or in {{ui:Settings}} › {{ui:BimCraft}} › {{ui:Walls}}.

### Levels, grids and measuring

- **Add a level below.** {{ui:Add a level below}} in the {{ui:Levels}} panel adds a level under the lowest one, as tall as it, at a negative elevation (Level -1, Level -2). Nothing else moves. {{ui:Add levels…}} now accepts negative heights. Typing LEVEL, LEVELS, STOREY or STOREYS on the command line opens {{ui:Add levels…}}, and there is a {{ui:Levels}} button in the menus and ribbon tabs. See [Sites, buildings and levels](topic:site-building-and-levels).
- **Grid dimensions on the plan.** With the {{ui:Grid}} tool on, tick {{ui:Dimensions}} to draw the spacing between neighboring lines and the overall size past the bubbles on every level's plan. See [Dimension a grid](topic:grid-dimensions).
- **Measure on the plan.** {{ui:Measure}} in the {{ui:Draw}} group gives a distance with the X and Y differences between two clicks. Nothing is saved in the model. See [Measure on the plan](topic:measure-on-the-plan).
- **Change several columns at once.** Pick columns together with a wall and the pick lists each kind with {{ui:Keep only these}}. One click keeps the columns and shows their shared fields.
- **One display unit everywhere.** Coordinates, measurements, sections, sheet scales, the frame tab's loads and results and the Problems text follow the unit you pick. Exports stay SI.

### Views, sheets and print

- **Working style.** {{ui:Settings}} › {{ui:BimCraft}} › {{ui:Working style}} chooses between each view having its own annotations and pen tables, or sharing them. See [Working style, duplicated views, pens on paper, Report as and templates](topic:working-style).
- **Duplicate a view.** Plans, ceiling plans, callouts, elevations and sections can be duplicated as {{ui:Own copy}} or {{ui:Linked}}; {{ui:Make own copy}} turns a linked one independent. See [Working style, duplicated views, pens on paper, Report as and templates](topic:working-style).
- **Print as shown, or through a pen table.** Pen overrides are kept in the IFC with the view, and sheets and PDFs draw them as the screen does. The same topic covers pen tables.
- **Report as.** {{ui:Report as}} in {{ui:Properties}} writes a slab drawn as a road, a wall as a panel or a roof as a ramp to the IFC as the class you pick, and counts it that way in schedules, Quantities, Find, Color by and Problems.
- **Edit in elevations and sections.** Draw and move walls, openings, levels, dimensions and notes right in an elevation or section, with your own sheet sizes and title blocks. See [Edit in elevations and sections](topic:edit-in-elevations).
- **Sheets.** Every sheet can be landscape or portrait. A {{ui:Type a scale}} box sits beside the scale list on each placed view (1:64, 2:1, 1/4" = 1'). You can drag a placed drawing or nudge it with the arrow keys, and {{ui:Formats…}} › {{ui:Import SVG…}} turns your own sheet design into a title block with fields typed per sheet.
- **Library credits on a sheet.** A drawing set with Library items gets a Library credits schedule you can place on any sheet. See [Library credits](topic:library-credits).

### Library: placing

- **Place follows the view.** In the Plan view the Library shows {{ui:Place in plan}}; in 3D it shows {{ui:Place in model}}; in Split it shows a split button with {{ui:Place in plan}} as the main action. Both ways write the same IFC element. You can also drag a Library card onto the plan or the 3D view; with a pen or finger, press and hold, then drag. See [Place from the Library](topic:place-from-library).

### Files and assistants

- **Collada and Google Earth.** {{ui:Collada}} on the toolbar (File menu in the menu styles) writes a .dae, or a .kmz placed where the model is on the map. See [Export the model as Collada or for Google Earth](topic:collada).
- **Assistants can place electrical devices.** Your connected assistant has new tools to add, list, change and delete devices and to set lights. Assistants stay off until you turn them on in {{ui:Settings}}. See [Let an AI assistant work with your model](topic:assistants).
- **Scan to BIM (add-on).** Off by default and needs the Point clouds add-on. It proposes floors, walls, doors and windows from a scan with the measured deviation for each; accepting is one undo step.

### Analysis

- **Wind and seismic site data.** In the {{ui:Analysis}} tab: wind loads by ASCE 7-10 or 7-16 for a rigid enclosed building, with a force on every floor as load cases, and seismic site data with a USGS lookup and the design spectrum.
- **Structural follow-up and finite elements.** Concrete checks to ACI 318-19, equivalent lateral forces to ASCE 7-22, storey drift, slabs and walls as plates, and load combinations from ASCE 7 and EN 1990. Our own finite-element engine does shells, tetrahedra and modal analysis. See [Check concrete members and make seismic loads](topic:concrete-and-seismic) and [Frame analysis](topic:frame-analysis).

### Other add-ons and documents

- **Interior lighting (add-on).** Places light fixtures and writes the lux as numbers into each level's plan, with a glare estimate and a printable report.
- **Documents panel.** {{ui:File}} › {{ui:Documents…}} has check out and in with a lock file, revision letters, release states and history.
- **Regions and steel.** South African drawing and building-regulation packs in the Regulations add-on, and 976 UK steel sizes in the shared section table.
- **Free resin printing add-ons.** Slicer, supports and raft, exposure test, and the GOO, SL1, Chitubox and Anycubic file formats, all off by default.

## In every app

- Hovering a button or control shows a Bootstrap tooltip.
- The start tip on an empty drawing area has a close button; BimCraft remembers it was closed.
- A panel's tab strip that does not fit now scrolls instead of being cut off.
- With a document open the browser tab reads "<document> - BimCraft | CadCraft".
- In {{ui:Settings}} › {{ui:General}} › {{ui:Layout}} the layouts are a drop-down of two-line choices.
- The language list in {{ui:Settings}} offers more languages than in 0.8; languages other than English are machine drafts.

## Fixed

- **Move works on stairs,** and on ramps, railings, roof planes, free-standing devices, pictures and paths.
- **Dragging a wall no longer skews the room.** The center grip moves the wall square to itself and its corners slide along the joined walls. Hold {{key:Mod}} for the old free move; {{ui:Square up}} brings 90 degrees back.
- **A thickness or type change at a joined node** now keeps the corner closed at an L, a T, a three-wall node and next to a curved wall.
- **Moving or copying a group of rooms** keeps joined walls outside the group joined.
- **Redo keeps a wall dimension's identity.**
- **Picking a wall with Draw off** no longer throws an error in Properties.
- **Render falls back to WebGL** when the GPU cannot start, instead of stopping.
- **The EnergyPlus check can be switched on** again.
- **Documents opens as a centered dialog.** {{key:Esc}}, the X or a click on the dimmed page closes it.
- **The {{ui:Plan}}, {{ui:Split}} and {{ui:3D}} buttons show** as soon as a model is open, not only after Draw had been turned on once.

## Honest limits

- Nothing was printed on real hardware. The resin supports are new and unproven.
- Wind, seismic, concrete and finite-element results are checking aids for an engineer, checked against closed forms, not against a real building.
- Scan to BIM was tested on a synthetic building, not a real scan, and finds rectilinear rooms only.
- Collada has not been opened in Blender or Google Earth here.
- The lighting estimate is checked against our own trace, not against other lighting programs.
- The South African numbers are unverified.
- Wall join styles (butt, miter, square off) and layer priority are not built; corners are mitered.
- Languages other than English are machine drafts.

Everything else is in [What is not built yet](topic:not-built-yet). Earlier changes are in the 0.8 and 0.8.1 notes further down this page.

## Earlier: 0.8 and 0.8.1

This is what changed in BimCraft 0.8 (2026-11-01) and 0.8.1 (2026-11-02), compared with 0.7. BimCraft can now answer questions about a building and test it, with people, sound, water, wind and earthquakes, and draw it with more tools; 0.8.1 is a fix release.

### New

**Test the building**

- **People in the building.** The {{ui:People in the building}} section of the left panel walks an evacuation or a normal day's arrivals through your rooms, doors and stairs. You see the queues where the building narrows, the longest walk to an exit from each room and how long the last person takes. Tick {{ui:Shut}} on a door to see what changes, and tick {{ui:Show the people in the 3D view}} to watch the walkers. The findings go to Problems. A coarse crowd model for design decisions, not a fire-safety certificate. See [Walk people through the building](topic:people-in-the-building).
- **Room acoustics, and hear it.** The {{ui:Room acoustics}} section gives each room's reverberation time by octave band (Sabine and Eyring) from its size and the finishes you pick, and with a target of your own says how much absorption would meet it. {{ui:Play it in this room}} plays a voice, a clap, plucked notes or your own sound file through an impulse response computed for the room. The absorption figures are typical published values for you to replace. See [Room acoustics](topic:room-acoustics).
- **Flood, wind and earthquake playback.** {{ui:Hazard playback}} plays water rising through the rooms, wind pressure on each storey and an earthquake shaking the storeys, on a plan or an elevation with a time slider. Simple models with their assumptions on the panel; not a code check. See [Play a flood, wind or an earthquake](topic:hazard-playback).
- **What wears out in fifty years.** {{ui:Life-cycle view}} lists the windows, doors, finishes and roof with a service life each, the years they are replaced and, when you type a cost per unit, the cost by year and its present value. {{ui:Save the schedule (CSV)}} writes it out. The service lives are planning figures. See [See what wears out over fifty years](topic:life-cycle-view).
- **Concrete and seismic checks.** The {{ui:Concrete members}} and {{ui:Seismic loads}} blocks of the {{ui:Analysis}} tab check concrete beams and columns to ACI 318-19 and make equivalent lateral forces to ASCE 7-22 on rigid floors, with storey drift. For an engineer to check. See [Check concrete members and make seismic loads](topic:concrete-and-seismic).

**Check and report**

- **Check against an IDS.** Load the `.ids` file a client gave you and see every element that does not meet it in Problems, before you deliver the IFC. Open {{ui:Check against an IDS}} under {{ui:Model checks}}. See [Check a model against a client's IDS](topic:check-against-ids).
- **Tags and schedules.** Define your own tags, set them on many elements at once and make schedules whose columns, filters and groups read them; the tags are kept in the IFC. See [Tags and schedules](topic:tags-and-schedules).
- **Documents from the model.** {{ui:Documents from the model}} fills a specification template from the open IFC and saves it as a PDF, a Word document or Markdown. See [Documents from the model](topic:documents-from-the-model).
- **Compare a scan with the model.** With a point cloud open, {{ui:Compare}} judges each element as built, partly built, missing or not reached, and shows the percent built. See [Compare a scan with the model](topic:compare-scan-with-model).
- **Carbon and cost.** The Carbon pane adds up embodied carbon from a factor table you can edit, and the Cost pane spreads prices over the 4D schedule. The factors that come with BimCraft are generic and marked unchecked. See [Embodied carbon and cost](topic:embodied-carbon-and-5d-cost).
- **Any map projection.** {{ui:Measure}} › {{ui:Coordinate system…}} takes an EPSG number, a UTM zone, a name or your own projection definition. See [Georeference with any projection](topic:georeference-any-projection).

**Draw and edit**

- **Move, Align and Distribute.** Under {{ui:Build}}; {{key:Shift+M}} starts Move (plain {{key:M}} is still Measure). Move copies as you go with {{key:C}}, each step is one undo, and it travels in a Live TeamWork session. See [Move, copy, align and distribute](topic:move-align-distribute).
- **Pictures under the plan.** {{ui:Build}} › {{ui:Picture}} places a PNG, JPEG or WebP under a level's plan or on a vertical plane. Set the scale by two points, and move, turn, fade and lock it. An area copied in MarkupCraft pastes in at its sheet's scale. See [Put a picture under the plan](topic:pictures-as-backgrounds).
- **Walls from a scan.** With a scan open, walls, doors and rooms come as proposals you keep or reject one by one, in one undo step. Only walls in two perpendicular directions are found. See [Turn a scan into walls](topic:scan-to-walls).
- **Trace, pens and sketch stair.** {{ui:Trace}} shows another level dashed under the plan, {{ui:Pens}} gives walls, doors and windows their own line weight in one view, and {{ui:Sketch stair}} turns a walking line into a stair. A Wavefront OBJ mesh opens. See [Trace a level, pens and a stair from a sketch](topic:trace-pens-stairs-obj).
- **Buildings round an address.** The buildings and parcel that CivilCraft's Address to site found arrive as suggestions; you tick the ones to add. See [Start from CivilCraft's site](topic:site-from-civilcraft).
- **Panel drawings.** {{ui:Build}} › {{ui:Panel drawings}} frames walls, floors and roofs in timber or light-gauge steel and saves a cut list as CSV and shop drawings as a PDF. Starting values, not a structural design. See [Panel drawings](topic:panel-drawings).
- **Symbol palette and plants.** {{ui:Build}} › {{ui:Symbol palette}} finds electrical and plumbing symbols by name; the {{ui:Plants}} source of the {{ui:Library}} lists about 400 plants with plan symbols. See [Symbol palette](topic:symbol-palette) and [Place a plant](topic:plant-list).

**Pipes, ducts and energy**

- **Split, VRF and fan coils.** Indoor and outdoor units with their connections, and line sets sized from a table of typical example values that you can change. See [Split, VRF and fan coils](topic:split-vrf-fan-coils).
- **Calculations.** The Calculations pane checks supply pipe and duct sizes with pressure drop, routes cables through trays and conduits and shows their fill, and computes illuminance from IES or EULUMDAT files. Defaults are labeled; type the values of your code. See [Pipe, duct, cable and light calculations](topic:mep-calculations).
- **PCF files.** The Pipe tool's **Export PCF** writes the runs for pipe-stress and isometric programs, and a PCF file read back draws its pipe. See [Piping component files](topic:piping-pcf).
- **Solar PV.** Fit arrays on roofs or the ground, shade them from the model, estimate yearly energy, check strings and make one-line diagram data. The starter module and losses are generic. See [Solar PV](topic:solar-pv).
- **EnergyPlus file.** The Check with EnergyPlus pane writes the model as an IDF to run in your own EnergyPlus. Running it in the browser needs a build you host yourself and type the address of; BimCraft does not carry it. See [Check heating and cooling with EnergyPlus](topic:check-with-energyplus).

**Pictures and files**

- **Choose the render engine.** {{ui:Render}} has an {{ui:Engine}} choice. Our two built-in engines (Fast and Path tracer) stay the default. **Open in** saves the scene as a USD or glTF file, and an Unreal project folder as a .zip; in CadCraft Studio an add-on can add an engine. The Unreal plug-in that opens the project is not released. See [Choose which program draws the picture](topic:render-engines).
- **Studio undo.** Inside CadCraft Studio, BimCraft tells Studio each finished step so Studio can undo your last step in whichever window you used last. See [Undo across apps](topic:undo-across-apps).
- **Add-ons in your file.** An IFC records which add-ons wrote into it, and offers the ones you lack when you open it. See [Add-ons in your file](topic:add-ons-in-your-file).

**In every app**

- **Connect your AI.** Your own assistant can drive BimCraft through Studio's connection and answer questions about the model, such as which rooms are under a given area. Studio has no AI of its own. See [Let an AI assistant work with your model](topic:assistants).
- **Toolbar rows.** {{ui:Settings}} › {{ui:General}} › {{ui:Toolbar rows}} offers Wrap, 2 rows or 1 row; Wrap stays the default.
- **Input devices.** Trackpad, pen, 3D mouse, controller and MIDI settings are shared by all apps.
- **Problems and Live.** The warnings panel and Live sessions work as before, with the new checks above feeding Problems.
- **Languages.** 54 languages, ten of them new. Those other than English are machine drafts not yet read by a native speaker; help topics are mostly English.

### Fixed in 0.8.1

- **Ribbon + Project browser layout.** Insert › Import CAD, Insert › Image and Manage › Project Units said "Not built in BimCraft yet". Image now opens the Picture tool, Import CAD opens {{ui:Build}} › {{ui:From a drawing…}} (DWG, DXF, PDF or a scan), and Project Units opens {{ui:Settings}} › {{ui:Global}} › {{ui:Units}}. Move and Align run the Move and Align tools, Level opens {{ui:Add levels…}}, Phases opens the Renovation phases section and Materials opens the material library.
- **DWG classes section.** It was read as the wrong type; fixed in BimCraft and the other apps that read DWG.
- **Language at run time.** Studio and the packed editions can now switch language without a restart. This is not yet tested on every platform; tell us if the language does not change.
- **Archicad bundle script.** `archicad_bundle.py`, a separate download, now finds Archicad's path, watches the folder for up to 20 seconds and retries beside the bundle.

### Not in this version yet

- **Safety and design aids.** People in the building has no travel-distance limit from a building code (you type the limit) and has not been checked by hand on a real plan. The acoustics, life-cycle and hazard figures are planning values, not a code check.
- **Climate futures and EnergyPlus.** No built-in climate futures: you can load a scenario file for the flood run. The EnergyPlus run in the browser is not part of this release.
- **Ribbon layout.** Material Takeoff stays "Not built" because BimCraft has no material quantity list, and 54 other grayed ribbon tools have no BimCraft tool behind them yet.
- **Signing and platforms.** Windows installers and the macOS .dmg are unsigned, so SmartScreen shows {{ui:More info}}, then {{ui:Run anyway}}, and macOS needs right-click then {{ui:Open}}. The iPad and iPhone build was not rebuilt for 0.8.1.
- **Real-page tests.** Some older BimCraft browser tests still fail in our test page, as they did before 0.8.1.

Everything else is in [What is not built yet](topic:not-built-yet). Earlier changes are in [What's new in 0.7](topic:whats-new-0-7).
