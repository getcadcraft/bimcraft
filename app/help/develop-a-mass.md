---
title: Develop a building mass from a site study
summary: Take a building mass studied in CivilCraft's site view and develop it into levels, walls and floors, with the site's place on the map kept.
section: tasks
order: 71
keywords: CityJSON, city model, roof type, elements on faces, wall on a face, floors from a mass, roof from a mass, update from mass, mass faces, mass, building mass, massing, site study, develop, CivilCraft, hand over, levels, walls, floors, footprint, georeference, IFC
---

CivilCraft's site view can draw building masses on a parcel and test them against the ground, the limits you type and the sun. **Develop in BimCraft** there opens BimCraft in a new tab with the masses; **Masses as IFC** saves them as a file you open here the usual way. Either way each mass arrives as a site, a building with one level per floor, and one block (the mass itself) carrying its numbers.

## Develop a mass

1. Pick a mass in the 3D view. Properties shows its use, floors and floor height, footprint, gross floor area, how it sits on the slope, and its parcel.
2. Click **Develop this mass**.

In one undo step, every level of that building gets walls round the footprint (the footprint is the walls' outer face; each wall goes up to the level above, and the top one is one floor high) and a floor under the whole building. The block is replaced, and the building keeps the study's numbers in the property set `CadCraft_SiteMass`, marked as developed. Tick **Add a flat roof** first if you want one (it is ticked for a [neighboring building](topic:site-from-civilcraft) brought in from the map); otherwise there is no roof, as a roof depends on the design.

## City model buildings (CityJSON)

This is in the lab build (0.16).

Open a CityJSON file (`.city.json` or `.cityjson`) as you open any file. Each building (or building part) with a ground surface comes in as a building mass: its ground outline, raised to the eaves. Other city objects come in as elements of their own IFC class (see below). Pick a mass and Properties lists what the file said about it (roof type, storeys, height, function and every other attribute) under **From the city model**.

- **Floors** come from `storeysAboveGround`; without it, one floor for about every 3 m.
- **Height** comes from `measuredHeight`, or from the shape. The walls stop at the eaves when the file marks its roof surfaces.
- **Roof kind** comes from `roofType`, as a CityGML code (1000 flat, 2100 shed, 3100 gable, 3200 hip, 3400 mansard) or a word. The pitch is read from the roof surfaces, else 30 degrees.

Press **Develop this mass** for levels, walls, floors and the stated roof, in one undo step. Untick the roof box to leave it off. A roof kind the footprint cannot take (a barrel on anything but a rectangle) is made as a flat roof, and a gable on an outline with no wing ends as a hip roof. Only the largest ground surface is used as the footprint, courtyards (holes) are not cut out, and textures are not read. The attributes stay on the developed building.

### What each city object comes in as

Every object comes in under an IFC class named for what it is, with its type as the object type and a property set **CadCraft_CityModel** holding its id, its type and every attribute the file gave (at most 60 rows; long values are cut at 250 characters). Open an element and Properties shows them.

- **Roads, railways, squares, waterways, bridges and tunnels** (and their parts and installations): IfcCivilElement, object type the city type.
- **Water bodies**: IfcGeographicElement, object type WATER. **Plant cover and single trees**: IfcGeographicElement, VEGETATION. **Land use**: IfcGeographicElement, LANDUSE. **Terrain** (TINRelief): IfcGeographicElement, terrain.
- **City furniture**: IfcFurnishingElement. **Building installations, constructive elements, generic objects and other construction**: IfcBuildingElementProxy with the type as object type.
- **A type the file made up** (starting with +) or one this list does not have: IfcBuildingElementProxy, and the open report names it as not known.

**Colors** come from the file's materials (the first theme): the diffuse color and transparency. One color per element: where an element's surfaces have two colors, the color of the largest area is used, and the report counts those elements. Textures are not carried over.

### Buildings: masses or surfaces

When the file has buildings, a button appears in the status line after it opens: **Buildings: As masses (to develop)** or **Buildings: Keep the surfaces**. Click it to switch; it asks first if the model has changes you would lose. The choice is remembered until you close the page, so the next city file opens the same way. As masses is described above. A building with no ground surface to read, and every building when you keep the surfaces, comes in from its semantic surfaces: one element per kind of surface under one assembly named for the building: wall surfaces as IfcWall, roof surfaces as IfcRoof, ground surfaces as IfcSlab (base slab), floor surfaces as IfcSlab (floor), the rest as proxies. These are the file's own shapes (meshes), not walls you can edit. A building whose geometry has no semantics is one proxy.

### From the command line

`cadcraft convert city.json out.ifc` writes the same IFC file without a window; `--buildings surfaces` keeps the surfaces (the default is `masses`). A JSON file that is not CityJSON is refused in words.

## The site's place

A file from CivilCraft is written in the project's own length unit and, when CivilCraft's project had a coordinate system, carries it as the project's map conversion. Developing a mass leaves that alone, so the building stays where the map says it is.

## Cost and value

Before developing a mass you can set it against your own rates: see [Development appraisal](topic:development-appraisal).

## Push and pull faces

Shape a kept mass without retyping its outline. In the Program panel, open the massing options and choose {{ui:Push and pull}} on a row.

- Pick a face: the roof, the floor, or a side. Type a distance and choose {{ui:Move the face}}: positive pulls it out, negative pushes it in. A side face moves its wall and the walls next to it follow; a change that would make the outline cross itself or leave the mass flat is refused and says why.
- For part of a side face, give where it starts along the wall, how wide, and how high (empty is the full height), then choose {{ui:Pull out a block}} (a bay or a wing joined to the mass) or {{ui:Push in a notch}}.
- Floors, gross floor area, volume and the site check (building lines, servitudes) update at once; each change is one undo step.
- In the IFC file the mass stays a swept solid while it is a single prism and becomes a faceted BREP once a block is pulled out; its bodies are kept in the property `Solid` of `CadCraft_SiteMass`, so reopening gives the same shape. Develop uses the main outline only.

### Drag a face in the 3D view

In the {{ui:Push and pull}} panel choose {{ui:Edit faces in the 3D view}}. The face under the pointer lights up.

- Drag it: the face moves square to itself, the new shape is drawn over the view, and the label beside the pointer shows the distance, height and gross floor area. A side face takes the walls next to it with it; a block standing on the face goes with it.
- For an exact distance, type it while you hold the drag, in the units the app is showing (with metres, `2.5` is 2.5 m; a unit after the number also works, as in `2.5 m`). The number goes the way you are dragging; a minus sign pushes the face in. {{key:Enter}} or letting go finishes.
- Hold {{key:Ctrl}} (the Command key on a Mac) when you start the drag, or during it, to pull a copy of the face out as a new block joined to the mass. A copy only goes outward.
- A drag that would push a face through another face, or one block into another, is refused and says why. {{key:Esc}} cancels a drag; {{key:Esc}} again ends the editing.
- Each drag is one undo step. A drag that starts off the mass turns the view as usual.

## Freeform masses

This is in the lab build (0.16). A freeform mass is a shape you edit by its faces, edges and points: setbacks, leaning sides, smooth forms. In the massing options choose {{ui:Push and pull}} on a row, then {{ui:Make freeform}} (also in Properties of a picked mass). It asks once: the mass keeps its shape but is no longer a block set by plan outline and height. One Undo brings the block back. Blocks pulled out of it are joined into one shape.

For a worked example with pictures see [Shape a setback tower from a freeform mass](topic:freeform-mass).

While you edit, a strip of tools lies over the 3D view. {{ui:Freeform}} on the row and then {{ui:Edit freeform}} opens it again.

### Picking

Choose {{ui:Faces}}, {{ui:Edges}} or {{ui:Points}}, then click. {{key:Shift}} click adds or removes one. {{key:Shift}} drag, starting beside the mass, draws a box and picks what is inside it (in Faces, only faces turned to you). A drag that starts beside the mass turns the view.

### The tools

Drag a picked item to use the tool, or type in the value box and press {{ui:Apply}} or {{key:Enter}}. Lengths are in the units the app is showing.

- {{ui:Move}}: faces move out of the face (a minus sign moves in); edges and points move along X, Y or Z, the one nearest your drag, or the one you choose under {{ui:Direction}} (a typed value with no choice moves up). A face of four or more sides that would bend is split into triangles, and you are told.
- {{ui:Extrude}}: the faces move out, with new side faces round them. Zero makes nothing.
- {{ui:Inset}}: a smaller face inside each picked face, its edges the typed distance in, with a ring of faces between. Tick {{ui:Picked faces as one region}} to treat neighboring faces as one. An inset too large for the face is refused.
- {{ui:Taper}}: the face is scaled about its middle in its own plane, so the sides lean. Type a percentage (50%) or an angle (10°; a minus angle flares out). Below 1 percent is refused.
- {{ui:Subdivide +}} and {{ui:Subdivide −}}: smooth the whole shape, level 0 to 3. The first time, the edges on the ground are made sharp, so the mass keeps its footprint. With faces picked, {{ui:Subdivide +}} instead splits only those faces into four-sided pieces, without smoothing.
- {{ui:Sharp edge}} (in Edges): keep the picked edges sharp when smoothed, or take that away. Sharp edges are drawn dark.

Each action is one undo step. {{key:Esc}} cancels a drag; {{key:Esc}} again, or {{ui:Done}}, ends the editing. A change that would open the shape or make it cross itself is refused and nothing changes. A very dense shape (more than 1,500 faces) is not searched for crossing itself.

### Figures, files and Develop

- Floors, floor area and volume follow the shape: each floor's area is the slice through the middle of that floor. The current option's floor spaces carry those areas.
- The IFC file holds the shape as a faceted BREP, which other programs read, and the editable shape in the property `Solid` of `CadCraft_SiteMass`, so reopening keeps faces, level and sharp edges.
- {{ui:Develop}} makes a wall on each upright flat rectangular face (within one degree of upright), a floor on every level and a flat roof on every flat top. Faces that lean or curve get nothing, and their number is named. No sloped or curved walls or roofs are made.
- {{ui:Elements on faces}} and {{ui:Update from mass}} (below) work the same way on a freeform mass.
- A freeform mass can be duplicated ({{ui:Duplicate}} on its row) and compared like any option.

## Elements on faces

Make walls, floors and a roof on the faces of a mass and keep the mass, so that they can follow it when it changes. Pick the mass in the 3D view and use the panel in Properties, or open the massing options and choose {{ui:Elements on faces}} on its row.

1. Tick the faces: any sides, {{ui:Floors: one on each level that cuts the mass}}, and {{ui:Roof: a flat slab on the top face}}. {{ui:Tick every face}} ticks all of them.
2. Choose the wall type, the floor type and the roof slab type.
3. Choose {{ui:Make elements}}. It is one undo step.

- Each ticked side gets one wall over the whole height of the mass, with its outer face on the face.
- Each level that cuts the mass gets a floor with the mass's outline, its top at the level. If the mass stands higher than the model's top level, levels are added for its floors.
- The roof is a floor with the use roof, standing on the top of the mass. A mass has a flat top and flat sides, so there are no sloped or curved roofs or walls here.
- A face that already has its element is left as it is.

### Update from mass

Each element remembers its mass and face; this is kept in the IFC file, so it still works after saving and opening again. After you push or pull a face (above), choose {{ui:Update from mass}}: walls move and change height, and floor and roof outlines follow. It is one undo step.

- An element you changed by hand since it was made is listed, and you are asked whether to overwrite it or keep your change.
- An element whose face or level is gone (a lower top, or a side cut into pieces) is listed and left as it is. Nothing is deleted.
- A pinned element, or a floor whose opening would fall outside the new outline, is not moved and is counted.
- {{ui:Update automatically when the mass changes}} is kept with the mass. With it ticked, pushing or pulling a face moves the elements in the same undo step; elements changed by hand are left as they are.
- Floors are not added by an update. After raising the top, tick {{ui:Floors: one on each level that cuts the mass}} again to fill the new levels.
- Faces of a block pulled out of part of a wall are not offered; the floors and roof follow the main outline.

