---
title: Open an IFC model and look around in 3D
summary: Open an IFC file, orbit, pan and zoom, and use Fit, Top, Front and Side to get your bearings.
section: tasks
order: 10
keywords: ifc, 3d, orbit, pan, zoom, fit, top view, front view, side view, navigate, viewcube, camera, opening receipt, import report, fixed shape
---

## What you'll do

Open an IFC model, move around it in 3D and jump to the standard views. About five minutes.

You need an `.ifc` file. Most BIM programs export one; in Revit it is **File > Export > IFC**. See [Get a project file into 3D through IFC](topic:rvt-to-ifc).

## Steps

1. Click {{ui:Choose a file}} (or the drop area at the top left).
2. Choose your `.ifc` file and confirm.
3. Wait for the status line to finish. It shows "Starting the IFC engine…" the first time, then "Reading the model…" and "Building geometry: … of … elements".
4. Look at the model: it opens in a three-quarter view, fitted to the screen.
5. Click {{ui:Top}} in the toolbar above the model to look straight down.
6. Click {{ui:Front}} to look at the front, then {{ui:Side}} to look from the side.
7. Click {{ui:Fit}}, or press {{key:F}}, to go back to the three-quarter view of the whole model.

## What you should see

- The model in the middle, with thin dark edges for a drawing-like look.
- The {{ui:File}} panel on the left: the file name, size, IFC schema (for example IFC2X3 or IFC4), project name, phase, the program it was exported from, author, export date, and element and triangle counts.
- The {{ui:Storeys}} and {{ui:Elements}} lists under it.
- The status line: "Opened *file name*: *n* elements in *s* s".

## The opening receipt

This is in the lab build.

When you open a model that has walls BimCraft did not write, a small panel called {{ui:Opening receipt}} shows how its walls and openings arrived. It appears by itself, just after the model has opened. A model whose walls were all written by BimCraft does not show it by itself. There is no setting to change this, and the receipt changes no settings.

Close it with {{ui:Close}}, or press {{key:Esc}} while you are working in the panel. To see it again, for any model:

- In the PRO-cad1 Ribbon layout, open the {{ui:File}} tab and choose {{ui:Opening receipt}}.
- In a layout with a menu bar, choose {{ui:File}} › {{ui:Opening receipt}}.
- In the classic layout, click the {{ui:Opening receipt}} button below the {{ui:Model tree}} in the left panel. If you do not see it, click the {{ui:Model tree}} heading to open that part of the panel.

1. Read the three wall numbers, then the four opening numbers.
2. Click a number. It selects those elements in the 3D view and the tree, and names up to 30 of them under the row.
3. To keep the result, click {{ui:Save as text}} or {{ui:Save as CSV}}.

| Walls | What it means |
|---|---|
| {{ui:Can be edited as walls}} | Walls drawn with BimCraft, and imported walls you have made editable. The drawing tools change their length, thickness and place |
| {{ui:Fixed shape}} | Shown as the shape the file holds, and listed in the schedules. You can copy, cut, paste and delete them and edit their properties; the drawing tools do not change their length or thickness, or move them until you [make them editable](topic:open-ifc-model#make-an-imported-wall-editable) |
| {{ui:No shape}} | Nothing is drawn for them. They stay in the file when you save it |

Under {{ui:Fixed shape}} the receipt counts what the file still states: how many have both a center line and a layer thickness, how many have no center line or no layer thickness, and how many have a faceted or clipped body. One wall can be in several of these.

| Openings | What it means |
|---|---|
| {{ui:Cut a wall and hold a door or window}} | The file links the opening to its wall and to the door or window in it |
| {{ui:Cut a wall, no door or window}} | An empty opening. This can be intended, such as a passage |
| {{ui:Belong to no wall}} | The file does not say what the opening cuts |
| {{ui:Cut something other than a wall}} | A hole in a floor or roof, for example. Not a fault |

Openings have no shape of their own in the 3D view, so their numbers select the doors and windows in them, or the elements they cut. Doors and windows are counted as {{ui:In an opening}} or {{ui:In no opening}}.

{{ui:Save as text}} saves the counts. {{ui:Save as CSV}} saves one line for each wall, opening, door and window, with its number in the file, its GlobalId, name, kind and group.

**What it does not judge.** The counts come from what the file states: no shapes are compared and nothing is guessed. The receipt does not say whether the design is right, does not cover slabs, roofs, stairs or services, repairs nothing, and is not saved in the model.

## Make an imported wall editable

This is in the lab build.

A straight wall from another program can become a BimCraft wall, so the drawing tools work on it. It keeps its place, shape, name, GlobalId, property sets, type and material, level, and its openings with their doors and windows.

1. Pick one or more walls that are a fixed shape. In the {{ui:Opening receipt}}, the number beside {{ui:Fixed shape}} picks them all.
2. In {{ui:Properties}}, click {{ui:Make editable}} for the picked walls, or {{ui:All on this level}}. Both are also on the right-click menu and in the command list.
3. Walls that cannot be turned without changing their shape are listed under {{ui:Walls left as they were}}, each with its reason. They are not changed.

One {{ui:Undo}} puts them all back. Save as IFC to keep the result.

**Sloped, stepped and gable tops.** A wall the file writes as an upright body cut by one or more flat planes, or as its side outline pushed through its thickness, is made editable too. Its top (and a stepped base) becomes the wall's own profile: open [Edit profile](topic:wall-shape#edit-the-profile) to see and change the points. A step is shown as two points 0.5 mm apart.

A wall stays as it is when:

- the file states no straight center line or no layer thickness for it;
- its body is faceted, is cut by a solid, or does not stand upright;
- its top is cut in a way that changes its outline on the plan, takes away its underside, or slopes or steps across its thickness;
- its body does not match its center line and layer thickness within 1 mm;
- its ends at a corner would be cut differently by BimCraft's joins (try it together with the walls it joins);
- one of its openings is not a plain rectangle right through the wall;
- it is pinned, is made of separate parts, or shares its wall type with walls of other layers.

Good to know:

- Where a corner or end of the imported wall does not match BimCraft's automatic join, {{ui:Join at start}} or {{ui:Join at end}} is turned off for that end, so the shape does not change. Turn it on again in {{ui:Properties}} if you want the join.
- Its height is a fixed height, not tied to a level above. Choose a top level in {{ui:Properties}} if you want that.
- Changing the thickness changes the thickest layer and gives the wall a type of its own name with the new thickness.
- Its doors and windows move with the wall and keep their own shapes. BimCraft's door and window sizes and hinges do not apply to them.

### Floors

A flat floor slab from another program can be made editable the same way. {{ui:Make editable}} in {{ui:Properties}}, on the right-click menu and in the command list works on the walls and floors you picked together, and {{ui:All on this level}} takes both. The floor keeps its place, name, GlobalId, property sets, type, material and level. It becomes a BimCraft floor drawn by outline: {{ui:Properties}} shows its thickness, its corners get grips you can drag, and its holes stay.

A slab is taken when its body is one outline pushed straight up or down, the outline has straight edges only (a rectangle, or a polyline with or without inner outlines), and it lies flat. An opening that goes right through it, and each inner outline, becomes a hole of the floor. The top stays where it was, and the thickness and corners are the file's own. The same shape or not at all: nothing is rounded, simplified or moved.

A floor stays as it is, with its reason listed under {{ui:Walls and floors left as they were}}, when:

- it is not a floor slab (a roof or a landing, for example);
- it slopes, or an edge of its outline is curved;
- its body is cut by a solid, is not one extrusion of an outline, or has no body;
- one of its openings does not go right through it, or is not a plain outline;
- its outline cannot be kept to within 1 mm, or crosses itself;
- it is pinned, is made of separate parts, or does not stand on a level.

Only files from our own test have been tried so far, not files of other programs.

### Beams and columns

A straight beam or an upright column from another program can be made editable the same way, with the walls and floors you picked or with {{ui:All on this level}}, in the same single step. It becomes a BimCraft [beam](topic:beams) or [column](topic:grids-and-columns): {{ui:Properties}} shows its type and size (and, for steel, the section's name), and a beam gets its grips on the plan (change a column's size in {{ui:Properties}}). It keeps its GlobalId, name, property sets, level and material. Its type becomes a BimCraft type of its size, and the property sets of the old type stay on the element. {{ui:Reference}} in the common property set becomes the name of that type.

A member is taken when its body is one straight extrusion, written directly or as one repeated (mapped) shape that is not scaled, sheared or mirrored, and its cross-section is a rectangle, a circle (columns only) or a steel shape whose sizes match a section of the steel catalog within 0.5 mm. A beam may rise up to 45 degrees; its ends are square to it. After writing it, BimCraft measures its box, volume and center of volume again: a difference over 1 mm or 0.1 percent takes that one element back.

A material name that says steel or timber makes it a steel or timber member. Any other name gives concrete for a rectangle or circle; the name itself is kept, and the list says so when it does not name concrete either.

A beam or column stays as it is, listed under {{ui:Elements left as they were}} by name with its reason, when:

- it leans (a column), rises more than 45 degrees (a beam), or its section is rolled;
- it is tapered, cut at a plane or by a solid, faceted, made of several pieces, or has an opening;
- its cross-section is another outline, a round beam, or a steel size that is not in the catalog (the sizes are given);
- it is pinned, is made of separate parts, or does not stand on a level;
- its repeated shape is scaled, sheared or mirrored, or it is written as a standard-case member;
- its shape would not stay the same, for example a steel section written without its corner radius.

On a project that cuts beams back at columns, a converted beam is set to keep its ends as they came. Only files from our own test have been tried so far, not files of other programs; beams with end cuts and columns over several levels have not been tried.

### Offered when the file opens

When a file from another program opens, a line near the bottom of the 3D view says how many walls, floors, beams and columns of it can be made editable, with {{ui:Make editable}} and a cross. {{ui:Make editable}} turns them all, on every level, in one step; the elements left as they were are listed with their reasons. One {{ui:Undo}} puts all of them back. The line is shown once for each opened file, never blocks anything, and does not take the keyboard. A file BimCraft saved shows no line, because nothing in it is a fixed shape the tools can take. The count stops at 2,000 elements and then says "2,000 or more".

Turn the line off with {{ui:Offer to make imported walls, floors, beams and columns editable}} in Settings, under {{ui:When a model opens}}. {{ui:Make editable}} in {{ui:Properties}} works either way. The setting only decides whether the line is shown.

## Large models with repeated elements

This is in the lab build.

When a large model holds many detailed elements of the same shape (the same fitting or piece of furniture placed again and again), BimCraft keeps the shape once and draws it at each place. The model opens sooner and takes less memory. You pick, hide, isolate and section the elements one by one, as before. A smaller model is drawn as it always was. The properties of all elements are read when a panel first needs them (color by property, filters, Phases), so on a very large model that panel takes a moment the first time. Keeping a shape once is automatic; there is no setting for it.

On a very large model you can have copies that would show only a few pixels large left out while you orbit, pan or zoom. In Settings, set {{ui:Skip small parts while the view moves}} to under 4 or under 8 pixels. It is off to start. The parts are drawn again as soon as the view stands still.

Measuring, walking, {{ui:Color}} by a property, the exploded view and renders need every triangle. The first time you use one, BimCraft builds them, and the model then uses as much memory as before until you open it again.

## Moving around

:::mouse
| To | Do this |
|---|---|
| Orbit | Drag with the left button |
| Pan | Drag with the right button, or hold {{key:Shift}} (or {{key:Mod}}) and drag with the left button |
| Zoom | Scroll the wheel, or drag with the middle button |
| See everything | Press {{key:F}} or click {{ui:Fit}} |
:::

:::mac mouse
On a trackpad: drag with one finger pressed to orbit; hold {{key:Shift}} or {{key:Mod}} and drag to pan; scroll with two fingers or pinch to zoom. A two-finger click is a right-click, and you can drag with it to pan, but {{key:Shift}} and drag is easier.
:::

:::touch
| To | Do this |
|---|---|
| Orbit | Drag with one finger |
| Zoom | Pinch with two fingers |
| Pan | Move two fingers together |
| See everything | Tap {{ui:Fit}} |
:::

Orbiting always turns around a point in the middle of the model. Panning moves that point, so after a long pan the orbit may feel off-center: click {{ui:Fit}} to reset it.

## Shaded, edges or wireframe

Three small buttons just above the view cube pick how the model is drawn: {{ui:Shaded}}, {{ui:Shaded with edges}} (the default) and {{ui:Wireframe}}. They are also commands (View in the menus and the Customize list), so they can have keys of your own. {{ui:Plan}}, {{ui:Split}} and {{ui:3D}} are in the {{ui:View}} row of the toolbar.

## Common mistakes

- **Expecting named views.** BimCraft has four fixed views ({{ui:Fit}}, {{ui:Top}}, {{ui:Front}}, {{ui:Side}}), the view cube in the bottom-right corner and free orbit. It does not save views.
- **Looking for plans and sections.** There are no 2D plans or section boxes in this build. Cut the model with one {{ui:Section}} plane ([Cut an IFC model with a section plane](topic:section-plane)), or turn storeys off: [Show and hide storeys, spaces and edges](topic:storeys-and-spaces).
- **Opening a project file and expecting 3D.** A project file opens as a file card. Export IFC first.
- **Unzipping an `.ifczip` first.** In the lab build it opens as it is: see [Files BimCraft opens and saves](topic:files).
- **A very large model makes the tab slow or crash.** See [Browsers, devices and memory](topic:platforms).

## Next

[Pick an element and read its properties](topic:inspect-element).

To change a file before you pass it on (move it to the origin, keep one storey, remove property sets): [IFC fix-ups](topic:ifc-fix-ups).
