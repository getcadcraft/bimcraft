---
title: Show a point cloud beside the model
summary: Open a laser scan (LAS, LAZ, E57, PLY, PCD, PTX, PTS or XYZ) in the 3D view on its own or with an IFC model, color it, cut a thin slice through it, measure to its points, and hand it to the drafting app to trace as-built lines.
section: tasks
order: 27
keywords: gaussian splat, splat, spz, ksplat, point cloud, laser scan, scan, lidar, las, laz, e57, ply, pcd, ptx, xyz, pts, as-built, as built, survey, registration, slice, plan cut, snap, measure, trace, scan to bim, crop box, clip box, clipping, crop point cloud, section box
---

## What you'll do

Look at a laser scan of a building next to its model: check that what was built matches the design, measure between scanned points, and cut a thin slice to read walls, doors and columns from.

## Steps

1. Open the cloud: {{ui:Open}} a `.las`, `.laz`, `.e57`, `.ply`, `.pcd`, `.ptx`, `.pts` or `.xyz` file, or drop it on the page (see the topic on point cloud formats for what each one brings, and what to export from a scanner's own software). With a model open, the cloud joins the model in the 3D view; opening a cloud never closes the model or its unsaved changes. Without a model, the cloud opens on its own.
2. The cloud bar appears under the toolbar. It says how many points show and how many the file has.
3. Choose {{ui:Color by}}: the file's own colors (when the scanner stored them), {{ui:Height}}, {{ui:Intensity}}, {{ui:Class}} (LiDAR classes such as ground, vegetation and building) or {{ui:One color}}. {{ui:Size}} makes the points bigger or smaller.
4. Click {{ui:Plan}} under {{ui:Slice}} to keep only a thin band 1.2 m above the lowest point, seen from the top: walls, door openings and columns read like a floor plan. {{ui:Front}} and {{ui:Side}} cut upright bands for elevations and sections. Move the band with {{ui:At}}, and change {{ui:Thickness}} (meters). {{ui:Off}} shows the whole cloud again.
5. Click {{ui:Measure}} in the toolbar. The pointer snaps to the cloud's points (the label says "point cloud"), so you can measure from wall to wall in the slice, or from a model element to the scan. A model corner or edge within reach still wins.
6. With {{ui:Measure}} › {{ui:Location}}, a cloud point gives its latitude and longitude from the cloud's own coordinate system, when the file names one.
7. {{ui:Hide}} hides the cloud for a moment; {{ui:Remove}} takes it out. {{ui:Show}} › {{ui:Point cloud}} hides or shows the bar.

## When the plan shows the side of the building

Some scans are written with another axis pointing up (many PLY files use Y), so the plan view shows a side view. In the cloud bar, set {{ui:Up in the file}} to the axis that is really up (usually {{ui:Y}}). Then use {{ui:Turn 90° left}} or {{ui:Turn 90° right}} to turn the scan about the vertical. Under {{ui:Angle and tilt}} you can type any angle, tip a slightly off-level scan front to back or side to side, and {{ui:Reset turn}}. Slices, snapping, measuring, the plan's slice, walls proposed from the scan and the scan comparison all use the turned scan. The file is not changed; the turn is remembered for that file name in this browser. An alignment made with the plan's Scan menu is reset when you turn, so align again afterwards. {{ui:Trace in CadCraft}} and {{ui:Make terrain}} still receive the file as it is.

With the Point clouds add-on (needed for Scan to BIM), the same choices are in its panel under {{ui:Which way is up}}.

## Where the cloud goes

{{ui:Place}} in the bar says how the cloud lines up with the model:

- **Model coordinates**: the cloud's numbers are the model's own (a scan registered to the design's coordinates).
- **Map coordinates**: the model has a map conversion (IfcMapConversion) and the cloud is in the same projected system: the cloud is placed through it. If the two name different systems, the status line says so.
- **Centered on the model**: when neither puts the cloud near the model, its middle goes on the model's middle and its lowest point on the model's floor. Pick another choice to override it.

When the file does not say its units, BimCraft reads meters and offers {{ui:Units}} in the bar.

### Move the cloud and keep its place

{{ui:Move}} in the bar moves and turns the cloud beside its up axis and tilt. Type {{ui:X}}, {{ui:Y}}, {{ui:Z}} (how far its middle moves from where {{ui:Place}} puts it) and {{ui:Turn°}}, choose what the turn goes round, and click {{ui:Apply}}; or use {{ui:By two points}}: click a point on the cloud and then where it goes, twice. With a model open the move is a step of {{ui:Undo}}, and the place (with the up axis, angle and tilt) is kept in the model you edit when you save it. Opening that model again and then the same scan puts the scan back; a scan that changed since is named as changed.

## Crop the cloud to a box

A box round the scan hides every point outside it, so you can look at one room or one plant area. The box is not drawn into the model. It is kept in the project file with the scan's name, so another computer that opens the file and the same scan gets the box, and every change to it is a step of the main {{ui:Undo}} and {{ui:Redo}}.

1. In the bar, click {{ui:Crop box}}. A box is made round the whole cloud, with a grip on each face and a ring on the ground.
2. Drag a face grip to move that face; the points beyond it go. Drag the knob on the ring to turn the box about the vertical. Under {{ui:Box numbers}}, type the length, width and height, the middle, and the turn instead.
3. Select elements in the model and click {{ui:Fit to selection}}: the box wraps them with a small margin. {{ui:Fit to cloud}} goes back round the whole scan.
4. {{ui:Hide inside}} shows the opposite: everything except what is in the box (to look past a wall of clutter). Clear {{ui:On}} to see the whole cloud without losing the box.
5. {{ui:Undo}} steps back one change; each drag, typed number or button is one step. {{ui:Reset}} takes the box away.

Measure never snaps to a hidden point. A slice and a box together keep what is in both, and the plan's slice (the dots at the cut height) is cut by the box too. The box lives in the model's coordinates, so it stays put if you turn the scan or choose another Place. Each saved 3D view keeps its own box (see Views); a box an older version kept in this browser is moved into the project file the first time you open the scan. The box is kept for each scan under a stable id made from its file name, size and header bounds, so two different scans that share a file name keep their own boxes. A plan on a sheet, in the sheet preview and in the PDF shows the scan's slice at that plan's cut height as dots, cut by the box (Show the slice must be on). A saved 3D view placed on a sheet is drawn with the box it kept, whatever box you are working with now. One scan is open at a time. The box turns about the vertical only.

## Trace the as-built lines

Click {{ui:Trace in CadCraft}} to hand the cloud to the drafting app in a new tab. It opens there under the drawing, where a plan slice and object snap let you draw the walls over the scan. See the CadCraft topic on point clouds.

## Open a Gaussian splat capture

A Gaussian splat capture (`.splat`, `.spz`, `.ksplat`, or a PLY written in the splat layout) is a scene made of soft colored ellipses, not of dots. With the add-on on, the {{ui:Open a splat capture}} field in the {{ui:Point clouds}} tab draws the capture as true splats: closed colored surfaces that you can orbit. Open a model first, so the 3D view exists.

- It is listed in the {{ui:Point clouds}} tab under {{ui:Gaussian splat captures}} with its count, for example "4,704 splats". {{ui:Hide}} and {{ui:Show}} act on the whole capture, {{ui:Zoom to the cloud}} frames it, and {{ui:Remove}} takes it out.
- Captures carry no unit. BimCraft asks (meters, feet or US survey feet) when the file does not say. The capture is turned upright and stood on the floor of the open model, over its middle, so it is drawn beside the building; a wall in front of the capture hides it, and the capture in front of a wall covers it by its opacity. Move, turn about the vertical and scale are in the same section, with {{ui:Reset the place}}.
- {{ui:Show as points}} draws the same capture as plain colored points of the tab's point size. If the view cannot draw splats, the capture opens as points and the tab says why.
- The section cut and the section box cut a capture: a splat is cut as a whole, by its center.
- A capture of more than 1,000,000 splats is thinned evenly to that budget (250,000 on a phone) and the tab says "Showing 1,000,000 of 3,000,000 splats". Splats with a zero size, a zero rotation or a value that is not a number are left out and counted.
- BimCraft keeps the link and the place in this browser (not in the IFC file) and the capture's own file in this browser's storage; if it is gone, the tab says so. {{ui:Remove}} takes the capture out.
- A capture takes placement, hiding, framing and cuts. Cleaning, classes, surfaces, snapping and the tape work on scans, not on a splat capture.
- A glass pane or a faded object in front of a capture does not tint it: splats are drawn after the model's transparent parts, so the capture shows on top of such a pane.
- Not drawn: color that changes with the viewing direction (only the base color is used). Splats are blended in the order of the eye; very close captures can show a little popping while the order is made again.

## How many points

A scan can hold hundreds of millions of points. BimCraft reads every point once and keeps an even share of them to draw: {{ui:Show}} in the bar sets how many (1, 2, 5 or 10 million). More points need more memory and a faster graphics card. Counts per LiDAR class are of every point in the file.

:::note
Files are read on this computer; nothing is uploaded. LAS 1.0–1.4 and LAZ are read (LAZ files up to 1 GB, held in memory while they are read); E57 files up to 6 million points and 512 MB for now (larger scans: export LAS or LAZ); PLY, PCD and PTX in full; text clouds are `x y z`, with color (`r g b`) and intensity columns when they are there.
:::

## Several scans

Scans taken from different positions can be registered into one frame, refined with ICP and exported as one LAS or E57: see [Register several scans into one](topic:register-scans).
