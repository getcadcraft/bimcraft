---
title: What's new in 0.11 (earlier)
summary: Big IFC models show their first walls sooner and answer the first click faster, IFC saves in a fraction of the time, autosave writes only the change, automatic duct routing, plans and sections out as DWG or DXF, project templates, wall finishes and substrates, and My objects.
section: start
order: 6
keywords: whats new 0.11, earlier release, whats new, what's new, 0.11, release notes, changelog, changes, version, new features, big ifc, first walls, first click, ifc save, autosave, duct routing, route ducts automatically, air handler, terminals, tees, reducers, dwg, dxf, save as dwg or dxf, plan, section, elevation, project template, save as template, wall finishes, finish, substrate, my objects, keep in my objects, family files, type catalog, library tab, p&id, plant, fence, energy code, weather files, lighting design, dome generator, pool generator, add-ons, sheets, energyplus, true north, bcf, dock, interface style, icons, theme
---

This is what changed in BimCraft in CadCraft Studio 0.11, compared with 0.10. The big parts are big IFC models that answer sooner, duct routing, drawings out as DWG or DXF, project templates, wall finishes and your own objects in the Library.

## New

### Big models, faster

Measured on our workstation with an RTX 5070, on the same models before and after.

- **The first walls appear sooner.** On a 115 MB IFC the first walls show in 1.0 to 1.5 s instead of 4.2 s; on a 201 MB IFC in 1.3 to 1.8 s instead of 6.9 s.
- **The first click answers faster.** 760 to 811 ms instead of about 1.6 s on the 115 MB model, and about 1.5 s instead of 3.1 to 3.3 s on the 201 MB model.
- **Saving an IFC file** takes 87 ms instead of 1,295 ms at 115 MB, and 232 ms instead of 1,761 ms at 201 MB, with the same file byte for byte.
- **Autosave writes the change, not the model.** After one edit on a 115 MB IFC, the next autosave writes 263 bytes instead of about 121 MB.

### Model and documents

- **Route ducts automatically.** Pick an air handler and its terminals and BimCraft lays out the duct network, with tees, reducers and IFC ports. See [Route ducts, drains, water and refrigerant pipes automatically](topic:route-systems-automatically).
- **Plans, sections and elevations as DWG or DXF.** {{ui:Save as DWG or DXF}} in the model bar writes the view with its layers, text and dimensions. See [Save a plan, elevation or section as DWG or DXF](topic:save-dwg-dxf).
- **Project templates.** {{ui:Save as template}} keeps a project's levels, grids, types and settings, and New building starts from it. See [Symbols, Types and Assets, project templates and Quick Kits](topic:library-types-and-kits).
- **Raw walls, finishes on top.** {{ui:Draw}} › {{ui:Walls}} › {{ui:Wall finishes…}} puts paint, board or tile on a wall face, and substrates have their own tab, each with a material and a thickness. See [Wall finishes, tile set-out and substrates](topic:wall-finishes).

### Library

- **My objects.** Private Library objects that only you can see. In the {{ui:Library}} tab, {{ui:Keep in my objects}} keeps a placed object, and {{ui:Files…}} reads several files or a whole folder at once. Family files bring their types as variants and their type catalogs. The Library tab keeps your own files in Studio and the browser editions too. See [Bring your own objects and family files into the Library](topic:your-own-objects).

### Plant and site pieces

- **A P&ID from the piping model**, kept in step with the 3D model both ways, with one bill of materials from either side.
- **A fence along a path** that follows the ground: posts, rails, panels and gates as building elements, with a schedule.
- **Send an element to PartCraft or ModelCraft**, design and check it there, and bring it back in step. See [Send an element to PartCraft or ModelCraft and take it back](topic:part-link).

### Add-ons for BimCraft

These are add-ons: they are off until you add them from the Library.

- **Energy code check** reads walls, windows and their compass directions from the model and checks a house against the 2025 California Energy Code prescriptive package.
- **Weather files** fill {{ui:Heating and cooling loads}} from a station near the model and hand the year to the EnergyPlus check.
- **Lighting design** takes its rooms from the model.
- **Dome generator** and **Pool generator** place their dome or pool as IFC elements in the open model.

## Fixed

- Sheets froze for up to 20 seconds on large models; a stack overflow on big sections and a misleading "Nothing to draw yet" are gone.
- The EnergyPlus file wrote the site 1,000 times too high in a millimeter model and always wrote true north as 0.
- {{ui:Walls}} › {{ui:Wall finishes…}} did nothing when clicked.
- Room tags stored the area in m² in a feet-and-inches project; three length boxes kept the old unit after the display unit changed.
- A dimension between two parallel walls measured along them in one direction. A grid line can now be set by its distance from the next.
- No comments or viewpoints were read from a BCF 3.0 file. "No IFC model is open with id null" showed now and then while a model loaded.

## In every app

- **One dock manager.** A ribbon set becomes a palette and back, and any tool group docks to an edge of the model, tabs, floats or takes its own window. See [Dock a group of tools beside the drawing, and bring your windows back](common:dock-tool-groups).
- **Arrange by dragging** and save it as your own layout, and each app keeps its own layout. See [Arrange your own layout and save your setups](common:layout-own).
- **Interface style** is the one name in {{ui:Settings}} for the choice of arrangement. See [Pick an interface style](common:interface-styles).
- **The command line** can sit in the status strip, float, take its own window or hide.
- **One set of icons** in every layout, and **sun and moon** buttons for the light and dark theme. See [One set of icons in every layout](common:icons-one-set) and [Light and dark: the sun and the moon](common:theme-light-dark).
- A menu or pop-up no longer falls off an edge of its panel or the window.

## Said plainly

- The first walls come sooner, but the whole open of a big IFC is not faster, and a 22.5 MB file opens more slowly than before.
- The first autosave of a big model still writes the whole file; only the saves after it write just the change.
- Duct routing and the energy code check are checking aids; no engineer has reviewed their constants.
- The new tools were checked by automated tests in a browser, not yet by a person on a real project.
- Languages beyond English are machine drafts, and some words new in 0.11 are still English only.

For the version before this one, see [What's new in 0.10](topic:whats-new-0-10).
