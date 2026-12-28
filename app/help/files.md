---
title: Files BimCraft opens and saves
summary: Every format BimCraft opens, what it keeps, what it saves, where saved files go, and what changes between browsers and when you are offline.
section: start
order: 30
keywords: formats, open, save, export, download, ifc, ifcopenshell, validator, valid ifc, tag, predefined type, rvt, rfa, rte, rft, dwg, dxf, step, stp, csv, upload, privacy, file size, IFC units, feet, millimeters, export unit, unenclosed room, room outside
---

BimCraft reads files on your computer, in the browser tab. **Nothing is uploaded** to CadCraft or anyone else. When you save, BimCraft hands the browser a new file to download; it never writes over a file you opened.

## What it opens

| Format | Extensions | What you get |
|---|---|---|
| IFC | `.ifc` | The model in 3D, storeys, element counts and every element's properties. Names, tags and single property values can be changed. |
| FBX | `.fbx` | Lab build: the meshes of a modeling program in 3D, with their names, groups and colors. Beside an open building it is a reference model: see [See several models together](topic:several-models#a-model-from-a-mesh-program-fbx). |
| Zipped IFC | `.ifczip` | Lab build: the first `.ifc` or `.ifcxml` inside the zip, opened like any IFC. The model keeps the zip's name, so {{ui:Save as IFC}} writes a `.ifc` of that name. |
| IFC written as XML | `.ifcxml` | Lab build: the IFC2x3 form (ifcXML2x3) and the IFC4 and IFC 4.3 forms, opened like any IFC. |
| IFC written as JSON | `.json` `.ifcjson` | Lab build: the ifcJSON form (IFC2X3, IFC4, IFC 4.3), opened like any IFC. A `.json` file that is not ifcJSON is not taken for one. |
| Project and family files | `.rvt` `.rfa` `.rte` `.rft` | A file card: release, build, worksharing, project information, family parameters, linked files and the preview picture. No 3D. |
| DWG | `.dwg` | The drawing in 2D: model space, every sheet, layers, linked drawings, images and print view. Model space in 3D too. Formats from AutoCAD 2000 to 2018 are the ones checked. |
| DXF | `.dxf` | The same as DWG. |
| Home design file | `.sh3d` | Lab build: a building you can edit, with storeys, walls (curved and sloped too), doors and windows cut into their walls, rooms, floors and ceilings, furniture, lights and saved views. See [Home design files](topic:file-formats#home-design-files). |
| Shared parameter file | `.txt` | Lab build: parameter groups and parameters, read into property sets of your own in the editor of sets. See [Edit IFC properties](topic:edit-ifc-properties). |
| Spreadsheet | `.ods` | Lab build: a family's table of sizes. See [Families](topic:families). |
| STEP | `.step` `.stp` | A part, a piece of equipment or a supplier's model (AP203, AP214, AP242) in 3D: each solid becomes one element (a building element proxy) of a small IFC model on one storey, read as triangles at its true size, an assembly with every part where the file places it. It works like any IFC from there: properties, sections, measure, save as IFC. Colors and the assembly tree are not read. To have a STEP part as an object you place many times, with its colors, read it in the {{ui:Library}} tab instead: see [Your own objects](topic:your-own-objects). |
| Part CAD files | `.igs` `.iges` `.fcstd` `.sldprt` `.f3d` `.f3z` `.ipt` `.iam` `.CATPart` `.prt` `.sat` `.sab` `.smt` `.smb` `.ad_prt` `.ics` `.par` `.psm` `.asm` `.pvz` `.eprt` `.easm` | Lab build: a part or a piece of equipment from a mechanical CAD program, read in your browser by the conversion engine and opened the same way as STEP. While a file is read, a panel over the drawing says that the reader for its type is being set up, shows the step now running and the time so far, and has **Cancel**. It can take a while, longer the first time for a format, when the reader downloads. A report then says what was not carried. Creo and Solid Edge both use `.asm` for assemblies: the first bytes of the file decide which reader gets it. Some of these readers have been tried on one or two files. Solid Edge, Creo View and eDrawings have only been tried on small test files made for testing, none saved by those programs; the one Solid Edge file had no faces and showed nothing. |
| Point clouds | `.las` `.laz` `.e57` `.ply` `.pcd` `.ptx` `.pts` `.xyz` | The scan in the 3D view, beside a model or on its own: see [Show a point cloud beside the model](topic:point-clouds). |
| Gaussian splat captures | `.splat` `.spz` `.ksplat` `.ply` (splat layout) | Drawn as true splats beside the model with the Point clouds add-on: see [Show a point cloud beside the model](topic:point-clouds). |
| Project bundle | `.ccbundle.zip` | The model with its views, layouts and property groups: see [Open a project bundle](topic:open-project-bundle). |
| A folder | any | A report of every model, drawing and project bundle in it. Any IFC, model, drawing or bundle in the report opens with a click. |

[What BimCraft reads from each format](topic:file-formats) goes into detail.

A model can also be shown, to look at or to edit, inside another web page with one frame or one script line: see [Show a model in a web page](topic:model-in-a-web-page) (lab build).

{{ui:File}} › {{ui:Copy a link with the model}} makes a web address that holds the model itself and opens it to look at, with nothing uploaded: see [A link that holds the model](topic:model-in-a-web-page#a-link-that-holds-the-model) (lab build).

BimCraft decides what a file is by looking at its first bytes as well as its name, so a project file with an unusual extension still opens as a file card.

### Not opened

- DGN drawings are listed in a folder report but do not open.
- PDF, images and office files do not open on their own. Images are used as pictures inside a DWG, and {{ui:Build}} › {{ui:From a drawing…}} turns the pages of a PDF or a scan into walls: see [Walls from a set of plans](topic:walls-from-plans).

## What it saves

{{ui:Close}} (in the {{ui:File}} menu, the panel on the left and the toolbar's {{ui:File}} group) closes the open model or drawing and goes back to the start, asking first when there are unsaved changes. If you put the start card away with {{ui:Don't show this again}}, the empty stage still shows {{ui:New building}} and {{ui:Open}}, and the {{ui:File}} menu has both.

| You click | You get | Where |
|---|---|---|
| {{ui:Save as IFC}} | A new IFC file with your edits, named "*original name* (edited).ifc", in the [IFC version](topic:files#the-ifc-version) and [length unit](topic:files#the-length-unit-of-the-saved-file) chosen beside the button | Your browser's downloads folder |
| {{ui:Save a copy as…}} › {{ui:Zipped IFC (.ifczip)}} (lab build) | A zip holding one `.ifc` of the same name, with every change | Your browser's downloads folder |
| {{ui:Save a copy as…}} › {{ui:IFC XML (.ifcxml)}} (lab build) | The model written as XML, with every change | Your browser's downloads folder |
| {{ui:Save a copy as…}} › {{ui:IFC as JSON (.json)}} (lab build) | The model written as JSON, with every change | Your browser's downloads folder |
| {{ui:Save a copy as…}} › {{ui:JSON-LD (.jsonld)}} (lab build) | The building as linked data, without geometry | Your browser's downloads folder |
| {{ui:Save a copy as…}} › {{ui:CityJSON (.city.json)}} (lab build) | A CityJSON 2.0 city model of the building and its site objects | Your browser's downloads folder |
| {{ui:Save a copy as…}} › {{ui:3D model (.3dm)}} (lab build) | Each element as a mesh object with its properties as user text | Your browser's downloads folder |
| {{ui:Code_Aster case (.zip)}} on the {{ui:Analysis}} tab (lab build) | A zip with the frame analysis model as input files for the Code_Aster solver (not run here): see [Code_Aster case](topic:frame-analysis) | Your downloads |
| {{ui:gbXML}} on the toolbar (lab build) | A gbXML file (.xml) for energy programs: rooms, their surfaces, windows, doors and constructions; see [Save the building as gbXML](topic:gbxml) | Your browser's downloads folder |
| {{ui:Download CSV}} in the equipment schedule | A CSV of the items in the list, named "*drawing name* equipment.csv" | Your browser's downloads folder |
| {{ui:Write a shared parameter file…}} in the editor of property sets (lab build) | `shared-parameters.txt`, the ticked sets as parameter groups and parameters | Your browser's downloads folder |

### Zipped IFC, IFC XML and IFC as JSON (lab build)

With an IFC model open, the list {{ui:Save a copy as…}} under {{ui:Close}} in the {{ui:File}} panel writes the model as it stands, edits included, in one of three other forms. It is a **copy**: the open model keeps its name, and changes you have not saved stay marked as unsaved. The copy follows the {{ui:IFC version}} list.

- IFC XML keeps the model's IFC version. An IFC2x3 model is written in the form published with IFC2x3 (ifcXML2x3, a file that starts with `iso_10303_28`); IFC4 and IFC 4.3 in theirs (a file that starts with `ifcXML`). To write an IFC2x3 model as IFC4 XML, choose **IFC4** in {{ui:IFC version}} first.
- Every element is written on its own and points at the others by number. A program that only reads the nested style of IFC XML may not take it.
- The IFC2x3 form is tested on files BimCraft wrote and against the published schema, not yet with files or readers from other programs, in the desktop app, or in browsers other than Chrome. To check one yourself, save it, then open the saved file with {{ui:Open}}.
- If an IFC2x3 model leaves out a value that the schema requires, the XML leaves it out too, and the file does not pass a check against the schema. BimCraft does not make up values. XML files much over 60 MB have not been tried.
- Pictures kept beside the model (not inside it) are not in a copy.
- IFC XML and IFC as JSON are several times larger than the same model as `.ifc`. Use {{ui:Zipped IFC (.ifczip)}} to make a file smaller.
- IFC as JSON keeps the model's own IFC version. Every item is in one `data` list with its `type`; names are written in camel case (`globalId`, `name`), and one item points at another with `{"type": …, "ref": …}`. Items that have no GlobalId in IFC get a short number in `globalId` so they can be pointed at.

From the command line, `cadcraft info` reads `.ifc`, `.ifczip`, `.ifcxml` and IFC as JSON. `cadcraft convert model.ifc model.json --as ifcjson` writes JSON, and `cadcraft convert model.json model.ifc` turns it back into IFC. `cadcraft convert model.ifc model.ifcxml` writes XML, and `cadcraft convert model.ifcxml model.ifc` turns it back.

### JSON-LD, CityJSON and .3dm copies (lab build)

The same list saves three forms for programs that do not read IFC. The open model is not changed.

1. In the {{ui:File}} panel, open the list {{ui:Save a copy as…}} and choose {{ui:JSON-LD (.jsonld)}}, {{ui:CityJSON (.city.json)}} or {{ui:3D model (.3dm)}}.
2. In the window, take all elements or the selection (select elements first to have that choice), and set the ticks the form offers: quantities and element bounding boxes for JSON-LD (quantities start ticked), furniture for CityJSON.
3. Choose {{ui:Save}}. The file goes to your browser's downloads folder, and the status line says what was written.

| Form | What it keeps | What it leaves out |
|---|---|---|
| JSON-LD | The site, buildings, storeys, rooms and every element, in the Building Topology Ontology (BOT) and IFC4 words: names, tags, type names, property sets with typed values, quantities with their units (a tick), openings under their walls, types and materials. A tick adds each element's bounding box in meters | Geometry |
| CityJSON 2.0 | A building with its storeys above ground and height, a part for each storey with elements, rooms, the outer shell with walls, roof, ground, windows and doors marked, stairs, balconies and chimneys, site objects, and furniture with a tick. Coordinates to the millimeter | Columns, beams and other elements inside the shell. Without a map position in the model no reference system is written, and the status line says so |
| .3dm | A mesh object for every element with a shape, named after it, on layers by storey and class with their colors, in millimeters, with GlobalId, class, type, storey and every property (`Pset.Name`) as user text | Exact solids and surfaces; properties with no value. A model far from the origin is moved close to it, and the offset is written in the document's user text |

### IFC from an opened CAD file

For a file the conversion engine opened, **Engine IFC** in the toolbar's Output group writes it as IFC 4 from the engine's own model of the file (lab build).

- It is the file as it was read: changes you make after opening are not in it. {{ui:Save as IFC}} saves the model BimCraft holds, which is triangles.
- Every body is one element. Bodies made only of flat and cylindrical faces are written as **exact faces**. Every other body is written as triangles: **closed triangles**, or **open triangles** when gaps remain (do not rely on a volume taken from those).
- A box after saving says how many parts were written each way. In the file, each element's property set `CadCraft_Convert` says the same.
- The button appears once a file has been opened through the engine. After a reload, open the file again first.

### The opened CAD file, unchanged

**Original file** in the toolbar's Output group saves the CAD file you opened (STEP, IGES, SolidWorks part and the other part formats above) again, byte for byte, under its own name (lab build). Nothing is converted, so **your changes are not in it**. BimCraft keeps the file only until the page is closed or reloaded: after that, open it again. A Tekla model folder is not kept; it stays where it is on your disk.

### What Save as IFC checks for strict readers

The file you save is made to pass IfcOpenShell's validator and buildingSMART's checks, so other programs and scripts can read it:

- Short texts such as an element's Tag are written as plain text, as the schema asks (not as a typed label).
- An element with a type leaves its predefined type (door, wall, water closet, boiler…) to its type, and a type's property sets are attached to the type itself.
- A shape no element uses is left out.

This is done on the file being written; the model you are working on is not changed. A model with no map position gets a note in the status line: {{ui:Measure}} › {{ui:Map origin…}} adds a projected coordinate system and a map conversion (see [Georeference with any projection](topic:georeference-any-projection)).

### The IFC version

Beside {{ui:Save as IFC}} a list called {{ui:IFC version}} says which IFC the file is saved as. A file you opened is saved in its own version: an IFC4 file as IFC4, an IFC2x3 file as IFC2x3, an IFC 4.3 file as IFC 4.3 (it is never taken back to an older version). For an IFC4 file you can choose **IFC 4.3 (ADD2)**: BimCraft writes the model as IFC4, then moves it to 4.3 and checks every value against the 4.3 schema. If anything cannot be carried over exactly (a value 4.3 does not allow, a class 4.3 no longer has), a list of notes is shown first, and you can save or cancel; nothing is left out without a note. The same choice is used for the IFC inside the handover package, the permit package and issued sets. Your pick of 4.3 is remembered for the next IFC4 file.

An IFC2x3 file can be saved as IFC2x3, IFC4 or IFC 4.3: BimCraft moves it up one schema at a time and checks the result against the schema it names. IFC2x3 stored dates as separate records and IFC4 holds them as text, a space boundary with no building element is left out (IFC4 requires one), and a class IFC4 has no equivalent for stops the save and is named in the message, so you never get a half-converted file. The georeferencing property sets (ePSet_MapConversion, ePSet_ProjectedCRS) are carried as the property sets they were.

IFC 4.3 files from CivilCraft open as they are. Their alignments (road and rail centerlines with their stationing) are drawn as lines in the 3D view and listed, with the start station, length, whether they have a vertical profile and cant, under {{ui:Quantity totals}} › {{ui:Infrastructure (IFC 4.3)}}. BimCraft keeps every alignment line exactly as it was when you save: drawing and editing alignments is done in CivilCraft.

A filled-in document is saved as PDF, Word (.docx), OpenDocument text ({{ui:OpenDocument (.odt)}}) or Markdown: see [Documents from the model](topic:documents-from-the-model).

Other things are saved where they are made, each in its own topic: {{ui:USD}} ([Export the model as USD](topic:usd)), {{ui:Collada}} (.dae and the Google Earth .kmz: [Export the model as Collada or for Google Earth](topic:collada)), {{ui:FBX}} ([Export the model as FBX](topic:fbx)), {{ui:OBJ}} and {{ui:STL}} (below), {{ui:U3D}} and {{ui:3D PDF}} (lab build, below), the .glb {{ui:For rendering}}, rendered pictures, sheets and plans as PDF, plans, elevations and sections as DWG or DXF ([Save a plan, elevation or section as DWG or DXF](topic:save-dwg-dxf)), schedules and lists as CSV, BCF issues, the COBie spreadsheet, family files, and registered scans as LAS or E57. BimCraft does not save project files, and it never changes the files you opened.

### The length unit of the saved file

Beside {{ui:Save as IFC}}, next to the IFC version, a list called {{ui:Length unit}} says which unit the saved file states its lengths in. It starts at {{ui:As the file}}, with the model's own unit beside it (a new building is in millimeters). You can choose millimeters, centimeters, meters, inches or feet.

- Only the saved file changes. The open model keeps its own unit, and you can go on editing it.
- Every length is rewritten: coordinates, profile sizes, depths, and lengths in properties and quantities. A file saved in feet opens at the same size: a 6 m wall reads 19.685 in the file.
- Areas and volumes keep the units the file states for them, and so does a property that names its own unit. A map conversion keeps its own map units.
- The IFC inside a project bundle is written in the same unit.
- Your pick is remembered in this browser. Choosing another unit than the file last written offers {{ui:Save as IFC}} even when nothing else changed.
- A file that states no length unit cannot be changed: BimCraft says so and writes nothing. Choose {{ui:As the file}}.

To change the unit of a file you already have, without opening it, use [IFC fix-ups](topic:ifc-fix-ups). Assistants and scripts can give a `unit` (`mm`, `cm`, `m`, `in`, `ft`) with `model_save` and `ifc_save` for that one save.

### What Save as IFC warns about

Before it writes, {{ui:Save as IFC}} looks for rooms and areas that are not enclosed and lists them with their level:

- **not enclosed**: an [area](topic:areas-and-area-boundaries) whose boundary has a gap.
- **outside every wall**: a room from another program that stands outside the walls of its level.
- **walls do not close around it**: a room from another program that stands among the walls, but in no closed ring of them.

Press {{ui:Save anyway}} to write the file as it is, {{ui:Show}} to stop and select the listed items with a zoom to the first, or {{ui:Cancel}} to write nothing. The list shows 12 items and says how many more there are. Rooms you draw in BimCraft are never listed: a room goes away when its walls stop closing round it. Walls of any program are read from their shapes; a level with no walls gives no warning. In a very large file the first 2,000 rooms are checked. To turn the question off, clear {{ui:Warn before saving about rooms and areas that are not enclosed}} in Settings. Assistants and scripts are never asked: the save returns the same list as warnings.

### What the saved file does not carry

Under {{ui:Save as IFC}} is a closed line called {{ui:Not carried by this file}}. Open it before saving to read what the file will and will not hold. The same line is under the list in the question about rooms that are not enclosed. Saving stays one click when you leave it closed, and reading it changes nothing in the file.

- {{ui:Not in the file}}: linked models (the link and where the other model sits are saved, the other file is not copied), map layers and site streets (kept in this browser), an open point cloud, issues in the Issues list (save them with {{ui:Save BCF}}), and pictures too large to put inside an IFC (save a project bundle to keep them).
- {{ui:In the file as CadCraft data}}: sheets, schedules, saved 3D views and walkthroughs, view settings, underlay drawings, pictures, the data BimCraft edits walls, doors, rooms and other parts with, and other project settings. These are saved inside the IFC, and BimCraft reads them back. Do not expect another program to show them. Underlay lines are also written as ordinary annotations.

Only kinds the model has are listed, with how many. In a new, empty building the starting sheet and the starting view schemes are not listed, and the line reads {{ui:Everything in the model is written to the file.}} {{ui:Copy}} puts the list on the clipboard and {{ui:Save the list}} writes it as a text file named after the model, ending in `-not-carried.txt`. After a save as IFC 4.3, the converter's notes are listed under {{ui:Changed for IFC 4.3}}.

Settings of this browser that are not part of the model (for example study inputs and fee and time records) are not in the list.

## Export as OBJ or STL

{{ui:OBJ}} and {{ui:STL}} on the toolbar (in the menu and ribbon styles, beside the FBX export) write the building for other 3D programs and for printing a model. Each first asks which elements to take:

- {{ui:All elements}}: every element of the shown models, hidden ones too.
- {{ui:Shown in the view}}: what the 3D view shows now.
- {{ui:Selection}}: only the elements you picked.

Rooms and spaces are not written.

**OBJ** saves a .zip holding the .obj and its .mtl; unzip it and keep the two files side by side. In ModelCraft, select both and drag them into the window together: that brings the colors in. Each element is its own group, named by its kind and name (for example Wall_North_wall), with one material per color. Choose {{ui:Meters}} or {{ui:Millimeters}}, and {{ui:Y up}} or {{ui:Z up}}; the file does not tell the program that reads it which you chose. Colors are those of the 3D view: materials painted for rendering and textures are not carried (use the .glb {{ui:For rendering}} for those).

**STL** saves one binary mesh in millimeters, Z up, with no colors. {{ui:Scale 1:}} divides every size: at 200, a wall 10 m long is 50 mm. Each element stays a shell of its own, touching or overlapping its neighbors, and at small scales thin parts such as glass can be thinner than a printer can make, so check the file in your slicer before printing.

A choice of more than 3,000,000 triangles is refused with a message: take a selection or hide part of the model. With {{ui:Review exports before download}} on, the counts and what was left out are shown before the file is saved.

:::chromium
Chrome and Edge save downloads to the folder set in their settings, usually Downloads. To be asked where to save each time, turn on "Ask where to save each file before downloading" in the browser's download settings.
:::

:::firefox
Firefox saves to the Downloads folder unless you set it to "Always ask you where to save files" in its settings.
:::

:::safari
Safari saves to Downloads unless you choose another folder under **Safari > Settings > General > File download location**.
:::

## Export as U3D or as a PDF with the model in 3D

In the lab build, {{ui:U3D}} and {{ui:3D PDF}} on the toolbar (in the menu and ribbon styles, beside OBJ and STL; on the command line `U3DOUT` and `3DPDFOUT`) ask which elements to take, as OBJ does: the whole model, what the view shows, or the picked elements.

- **U3D** saves a `.u3d` file (Universal 3D, the standard ECMA-363). Each element is a part of its own, by name, under its level, with the colors and the see-through of the 3D view. It is in meters with Y up. The format's base profile has no unit of its own, so tell whoever opens it. BimCraft writes the file; ModelCraft in the lab opens it with its colors (it does not keep the see-through or the levels as groups).
- **3D PDF** saves one page with the model on it, a title, the date and the unit note. Choose the paper, landscape or portrait, and whether {{ui:Start the 3D view when the page opens}} (else a click starts it). The page holds the view on screen and every saved 3D view, by name, and a still picture of the model.

**What you need to see it in 3D:** a PDF reader that shows 3D content (U3D) with 3D turned on; many readers switch it off until you allow it. Other readers, and browsers, show only the still picture.

Not written to either file: textures and painted materials, line work, grids, annotations and element properties. PRC, the other 3D form a PDF can hold, is not written.

## The checksum in a saved file (lab build)

Every IFC file saved here carries one line with a checksum of its own content (SHA-256). It tells whether the file is still exactly as it was written: whole, and not changed.

The line is a comment just after `HEADER;`: `/* CadCraft-Checksum: sha256 … */`. Other IFC programs skip comments, so the model reads the same there, and many of them drop the line when they save. {{ui:Save as IFC}}, the IFC inside a `.ifczip` or a project bundle, the copy for a party, the issue and handover packages, Documents, the editor inside another page and a connected assistant's save all add it. Very large files show a progress line while it is worked out.

- When you open a file whose line does not fit its content, a message says that it was changed or cut short after it was saved. The file opens as it is.
- A file without the line (saved by an older version or by another program) opens without a message.
- The line is renewed at every save, so a file you edit here and save again is whole again.
- The sum is over the bytes of the file. A tool that rewrites the file, also one that only changes the line ends (CR LF and LF), makes it read as changed.
- It finds accidents: a broken download, a cut copy, a stray edit. It does not say who saved the file, and anyone who changes a file can write a new line.
- To check files without opening them, use `cadcraft verify` (see [the command line](topic:command-line#check-that-saved-files-are-whole-in-the-lab)).

## Saving a second time

Each save downloads the whole model with **every edit since you opened it**, not only the edits made after the last save. The {{ui:Changes}} list starts empty again after each save, so you cannot undo past a save. To start again from the original, open the original file again.

## Large files and memory

- **IFC** files are read completely into the tab's memory, and the 3D geometry takes more memory on top. A model of a few hundred megabytes can be too much for a laptop. Above 1.5 million triangles, edges are turned off to save memory ("Edges are off for very large models").
- **Project files** are not read in full. BimCraft reads only the small parts it needs, about 40 KB to 100 KB however large the file is, so a 500 MB central model on a network drive opens in a moment.
- **DWG and DXF** files are read completely. A very large drawing shows "This drawing is very large; only part of it is shown."
- **Folders** up to 20,000 files open. Only the few kilobytes each model card needs are read.

See [Browsers, devices and memory](topic:platforms) for more.

## Online and offline

Opening files never needs the internet. One reader loads from the site the first time you need it: the IFC engine, the first time you open an IFC model ("Starting the IFC engine…"). The DWG and DXF readers are part of the app.

:::offline
You are offline. If the app bar's button says {{ui:Offline ready}}, every format opens as usual. If not, an IFC model cannot open unless one already opened in this tab: reconnect first. See [Online and offline](topic:online-offline).
:::

To use BimCraft with no connection, click {{ui:Save for offline}} in the app bar while you are online and wait for {{ui:Offline ready}}. The saved copy is about 33 MB; it includes the IFC engine, so IFC models open offline too. [Working offline](common:offline) explains saved copies in general.

## Cloud saving

Cloud saving is not available yet. Save your edited copies on your own computer or your office's file server, as you would any other file. See [Your files](common:your-files).

Model exports for rendering programs show a review before they are saved: see [Review before download](topic:usd#review-before-download).
