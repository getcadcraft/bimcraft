---
title: What BimCraft reads from each format
summary: Exactly what BimCraft reads from IFC, project and family files, DWG and DXF, and what it leaves alone.
section: reference
order: 20
keywords: formats, sh3d, home design, floor plan, ifc, sqlite, database, hdf5, h5, ifc2x3, ifc4, rvt, rfa, rte, rft, dwg, dxf, dgn, ifczip, json, ifcjson, versions, compatibility, what is read
---

## IFC

| Read | Details |
|---|---|
| Geometry | Every element with a shape, colored as the file says. Rooms and spaces are drawn see-through and hidden at first |
| Storeys | Building storeys in elevation order, and which elements sit on each. Elements on no storey are grouped as "Not on a storey" |
| Element counts | How many elements of each kind (walls, doors, slabs…), shown in {{ui:Elements}} |
| Project facts | Project name, long name and phase; schema; the exporting program, author and export date from the file header |
| Element data | Name, type, object type, tag, description, GlobalId; every property set and quantity set on the element and on its type |

Editable: name, object type, tag, description, and single property values. Saved as a new IFC file. Schemas IFC2X3, IFC4 and IFC4X3 open, read by BimCraft's own IFC engine; anything it cannot draw yet is listed under **Not drawn yet** in the {{ui:File}} panel. The model is moved to the origin when it opens, so a model placed far from it still shows in the middle of the screen. In the lab build a zipped IFC (`.ifczip`) and IFC XML (`.ifcxml`, IFC2x3, IFC4 and IFC 4.3) open too, and {{ui:Save a copy as…}} writes either one. IFC written as JSON (`.json` or `.ifcjson`, the ifcJSON form) opens and is written the same way. IFC held in a SQLite database (`.sqlite`, `.db`) or in an HDF5 file (`.h5`, `.hdf5`) opens and is written there too: one table, or one dataset, per entity type, with its attributes, and references by instance number. A SQLite copy can be queried with any SQLite tool; its `ifc_reference` table lists what points at what. These are BimCraft's own layouts: a database or HDF5 file laid out another way is refused with a sentence saying so, the HDF5 layout has not been checked against other programs, and files over 2 GB are untested. See [Files BimCraft opens and saves](topic:files).

In the lab build, the frame analysis can also be saved as a Code_Aster case (`.zip` with `.mail`, `.comm`, `.export` and a README): see [Code_Aster case](topic:frame-analysis).

## FBX

Lab build.

| Read | Details |
|---|---|
| Geometry | Mesh objects, binary and text files (FBX 7), in the units and up axis the file states |
| Names and groups | Each object keeps its name; grouped objects stay grouped in the model tree |
| Colors | Material colors and opacity |

Opened beside a building it is a reference model: see [several models](topic:several-models). Textures, lights, cameras, skins and animation are not read. The FBX file is not changed; {{ui:Export}} writes FBX separately.

## Home design files

Lab build. A home design file (`.sh3d`) opens as a building of ordinary elements, and a panel says what came in and what was left out. A line of the panel that names elements selects them when you click it. {{ui:Open as reference solids}} reads the same file again as plain shapes.

1. In the {{ui:File}} panel choose {{ui:Choose a file, or drop a file or folder here}} and pick the `.sh3d` file, or drop the file there. BimCraft asks first if the model open now has unsaved changes.
2. Read the panel: the counts, then **Left out or changed**. Click a count such as **Furniture** to select those elements.
3. Press {{ui:Close}} and work on the building as on any other: move walls, change a door's width. {{ui:Save as IFC}} keeps the result; the `.sh3d` file is not changed.

{{ui:Open as reference solids}} replaces the building just opened, and asks first if you have changed it. No setting changes how the file is read.

| In the file | What you get |
|---|---|
| Levels | Storeys, at their heights |
| Walls | Walls of the file's thickness and height, curved walls, joined at their ends. A sloping top becomes the wall's top profile. Side colors become wall paint |
| Doors and windows | Doors and windows in their walls, with the opening cut, sized and sat as in the file, hinged and swinging as the file says. A shaped opening keeps the file's own model in it. One that stands in no wall is placed on its own |
| Rooms | Rooms with their names. A room boundary line is added where a room has no wall on a side. Floors and ceilings are made with their colors |
| Furniture | Furniture with the file's model and colors, turned and mirrored as in the file; groups stay groups. A picture texture on a model shows as its average color |
| Lights | Light fixtures where the file's light sources are. The file's power from 0 to 1 becomes lumens: power times 1600, so 0.5 is 800 lm. Several sources share it |
| Cameras | Stored cameras become saved 3D views, the visitor becomes the view **Observer**, and the view from above is the one the building opens in |
| Dimensions, labels, compass | Dimensions and notes on the plan of their storey, true north, and the site's latitude and longitude |

Left out: picture textures on walls and floors, baseboards, drawn lines, and hidden pieces. Models in Collada or 3DS, and pieces with no model, show as boxes of the right size. A file with no `Home.xml` inside (saved by a very old version) is refused: save it again with a newer version. IFC export of the result has walls, doors, windows, spaces and furniture as those classes.

## Project and family files

`.rvt` projects, `.rte` project templates, `.rfa` families and `.rft` family templates.

| Read | Details |
|---|---|
| File information | Release and build, worksharing, central model path, last saved path, user name, locale, document GUID |
| Project information | The project's own fields (name, number, client, address, status…), without new-project defaults |
| Family information | Family name, category, release, last update, and its parameters by group |
| Links | The list of linked models, CAD links, images and keynote tables the file points to |
| Preview picture | The thumbnail saved in the file |

Not read: the 3D model, elements, views, sheets and schedules. They are stored in an undocumented format. BimCraft reads only a few tens of kilobytes from each file, so file size barely matters.

**One size of a family** can be written as a **GLB** file or as a **STEP** file of flat faces, from the family's window, by an assistant or with `cadcraft convert` (in the lab). See [Families](topic:families).

## .pln, .pla, .tpl and .bpn project files

Not read yet: BimCraft says so when you open one. Export IFC for the model and DWG for the drawings; see [Open .pln and .pla project files](topic:pln-project-files).

## DWG and DXF

| Read | Details |
|---|---|
| Spaces | Model space and every sheet (layout), in tab order |
| Viewports | Each sheet's viewports, with their scale, twist and frozen layers |
| Layers | Name, color, on/off, frozen, plot flag and line weight |
| Objects | Lines, polylines, arcs, circles, ellipses, splines, hatches and solids, text and multiline text, blocks and attributes, dimensions, leaders and multileaders, tables, points, images |
| Linked drawings | Drawn where they are inserted, when their files are found |
| Images | Drawn from the picture files when found (PNG, JPEG, GIF, BMP, WebP; not TIFF) |
| Equipment tags | Foodservice item tags (`KCL-ITEM` attributes), for the equipment schedule |

Anything else is counted under **Not drawn yet**, never guessed. DWG formats from AutoCAD 2000 to 2018 are the ones checked (R13 and R14 files are accepted too, but none were in the test set; older DWGs do not open); the {{ui:Drawing}} panel shows the format code (such as AC1032). DXF files of every version open, R12 included. Both are read by BimCraft's own readers, in this tab. A drawing you opened is never saved back; BimCraft's own plans, elevations and sections can be saved as new DWG or DXF files: see [Save a plan, elevation or section as DWG or DXF](topic:save-dwg-dxf).

## Shared parameter files and type tables

Lab build.

| Read | Details |
|---|---|
| Shared parameter file | Tab-separated text, UTF-16 (with a byte order mark) or UTF-8: groups, and parameters with their id, datatype word, category, description and three flags. Columns are read by the names in the header lines. Written back as UTF-16 |
| `.ods` spreadsheet | Each sheet's cells with their stored values (formulas are not worked out again), for a family's table of sizes. Protected files are not read |

## In a folder

| Kind | Extensions | In the report |
|---|---|---|
| Models | `.rvt` `.rfa` `.rte` `.rft` | Grouped with numbered backups, health-checked, card read, links checked |
| IFC | `.ifc` | Listed; opens in 3D |
| CAD | `.dwg` `.dxf` `.dgn` | Listed with the models that link them; DWG and DXF open in 2D, DGN does not |
| Leftovers | `.dwl` `.dwl2` `.bak` `.err` `.log` `.tmp` `.sv$` `.ac$` `.lck` `.slog` | Listed under **Set aside** |
| Housekeeping folders | `*_backup`, `*_log`, `Revit_temp`, hidden folders | Listed under **Set aside**, not read |

See [Folder report: roles, statuses and links](topic:folder-roles).

## Copies for other programs

Lab build. {{ui:Save a copy as…}} also writes these; see [JSON-LD, CityJSON and .3dm copies](topic:files#json-ld-cityjson-and-3dm-copies-lab-build) for what each keeps and leaves out.

| Written | Extensions | What it holds |
|---|---|---|
| JSON-LD | `.jsonld` | The building as linked data: structure, elements, properties, quantities, relations. No geometry |
| CityJSON | `.city.json` | CityJSON 2.0: buildings, storeys, rooms, the outer shell, site objects |
| 3D model | `.3dm` | A mesh object for each element, with layers, colors and user text |

The {{ui:gbXML}} button writes a gbXML 6.01 file (`.xml`) for energy programs: rooms (spaces), the surfaces between them and the outside, windows, doors and what the model holds of their thermal values. Furniture, equipment, finishes and schedules of use are not in it. See [Save the building as gbXML](topic:gbxml).

The model exports (glb, glTF, USD, Collada, FBX) show a review of the prepared file before it is downloaded: see [Review before download](topic:usd#review-before-download).

## The checksum line in IFC files (lab build)

An IFC file BimCraft saves has the comment line `/* CadCraft-Checksum: sha256 … */` directly after `HEADER;`. The sum covers the whole file except that line. See [the checksum in a saved file](topic:files#the-checksum-in-a-saved-file-lab-build).
