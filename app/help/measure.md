---
title: Measure distances, face areas and locations in 3D
summary: Measure distances and slopes, the gap or angle between two faces, face areas, volumes, and the radius of round faces in an IFC model.
section: tasks
order: 28
keywords: slope, pitch, angle, gap, thickness, volume, radius, diameter, round, column, pipe, measurements list, saved measurements, keep measurements, copy as table, csv, measure, measurement, distance, length, dimension, area, face area, snap, corner, edge, tape, ruler, clearance, location, latitude, longitude, lat long, coordinates, georeference, map conversion, EPSG, survey, eastings, northings, WGS 84, datum
---

## What you'll do

Check a clearance, a wall length or the size of a face straight from the model, without opening the authoring program.

## Steps

1. Open an IFC model.
2. Click {{ui:Measure}} in the toolbar, or press {{key:M}}. A bar opens at the bottom of the view.
3. **A distance:** with {{ui:Distance}} chosen, click the first point, then the second. Near a corner the pointer snaps to it, near an edge onto the edge; the small label at the pointer says which. Each pair of clicks makes one measurement.
4. **A face's area:** choose {{ui:Face area}} and click a face. The whole flat face lights up and its area shows.
5. **Two faces:** choose {{ui:Two faces}}, click a flat face, then another one (of the same element or of another). See *Two faces* below.
6. **A volume:** choose {{ui:Volume}} and click an element.
7. **A radius:** choose {{ui:Radius}} and click a round face, or a round edge.
8. **Straight lines:** hold {{key:Shift}} while you pick the second point, or press {{ui:Straight}} in the bar to keep it on. The line then runs along the one axis the pointer is nearest to (in a top view, along X or Y of the plan; in other views along X, Y or Z), and the pointer label says "straight along an axis". {{key:M}} still starts and stops Measure.
9. Click {{ui:Done}} (or press {{key:Esc}}) to stop measuring. The measurements are kept in the {{ui:Measurements}} list.

## What you should see

- A line between the two points with its length on it, and in the bar the length with how far it goes along X, Y and Z (in the model's axes, Z up), all in the {{ui:Units}} chosen on the toolbar.
- Under every distance, its **slope** from the horizontal: degrees, percent and a ratio (1 in n). A pair of points one above the other says "vertical", a level pair 0°.
- A face's area in square meters, on the face and in the bar.
- Labels stay on their measurements while you orbit, pan and zoom.
- The first time the pointer reaches a very detailed element (20,000 triangles or more, such as a scanned surface), its corners and edges are worked out in the background. Until they are ready the label says "face" and the view keeps answering; then the pointer snaps, without being moved. A click does not wait for this: it snaps to the corner or edge as always, though the page may hold for a moment.
- While you measure, clicks do not pick elements. A section plane or box still cuts the model, and you can measure what it shows, cut faces included.

## Two faces

- **Faces that are parallel** (within 0.5°) give the **gap** between them, measured square to the faces, as a line from your first click to the other face. Two opposite sides of a wall give its thickness.
- **Faces that are not parallel** give the **angle** between them, drawn as an arc, and the straight distance between your two clicks. The angle is taken on the side you clicked: a wall face and a 30° roof give 120° when you click the roof inside the wall line, and 60° when you click its overhang.
- {{key:Esc}} drops the first face.

## Volume

The volume is worked out from the shape that is drawn, openings left out, and shown with the element's name, in cubic meters or, with feet and inches, cubic feet. A shape with a hole in its surface (an imported open surface, for example) says **not a closed body** and gives no number. When a section cuts the element, the whole element is still measured and the label says so.

## Radius and diameter

Click the curved side of a column, a pipe or any other round face. The faces that carry on smoothly from the one you clicked are fitted with a cylinder, else with a ball; the radius and diameter show, with the fitted circle through your click and a cross at its center. A round edge, such as the rim of a column's top, gives the same. A flat or irregular face says **Not a round face**. A round shape drawn with very few flat sides (six or less) is not taken for round.

## The Measurements list

Every measurement you make (a distance, a face area, a gap, an angle, a volume, a radius, a location, a measurement between run ends, and a finished chain of [Measure on the plan](topic:measure-on-the-plan)) is added to a list. Open it with {{ui:Measurements}} on the measure bar, or from the menus where Measure is ({{ui:Measurements list}}).

Each row has a number, the kind, the value in your units, the X, Y and Z differences of a distance, the names of the elements and levels where they are known, and a name of your own (click it to type one).

- **Show:** click a row to mark that measurement in the view. Click the row again, or press {{ui:Go}}, to turn the view to it. Clicking a measurement or its label in the view marks its row. The arrow keys move through the rows.
- **Delete:** the trash button on a row, or the {{key:Delete}} key. {{ui:Clear all}} removes every row; it asks first when there are more than five. {{ui:Clear}} on the measure bar does the same: it empties the list, not only the picture.
- **Copy:** the copy button on a row puts its value on the clipboard (for a location, the whole location). {{ui:Copy as table}} puts all rows on the clipboard, or the selected ones when you have picked several with {{key:Ctrl}} or {{key:Shift}}. The table is separated by tabs and has a heading row, so it pastes into a spreadsheet; numbers have a point and no unit inside the cell, and the unit has its own column. {{ui:Save as CSV}} writes the same table to a file.
- **In the view:** the measurements are drawn while Measure is on, while the list is open, or when {{ui:Show in the view}} is ticked.

**The list is saved with the project.** Each change to it is one step you can undo, and it counts as a change to save. Opening another file shows that file's own list. A program that does not know the list leaves the rest of the model as it is. When a model cannot be changed, the list says it is not saved and lasts until the model is closed. With several models open, the list is kept in the first one, and each row names the model it was taken on.

If an element a measurement was taken on has since been moved, changed or deleted, its row says **Taken on an earlier state of the model**. The value stays as it was; nothing is measured again by itself. A very detailed face (more than 3,000 triangles) is kept as its area and middle point, without its outline.

## Between the ends of runs

To join two runs or check a fall, choose {{ui:Run ends}} in the measure bar (or Tools › Run ends, or type `RUNENDS`). The pointer then snaps to the center of the open end of a pipe, a duct, a cable tray or a conduit, or to the center of a connection on a piece of equipment; the label says "run end". Click one end, then another.

The bar and the list give the distance from center to center, the difference along X, Y and Z, and the **height difference** on its own line (which end is higher). They also name the two ends with their run, system and size, and add a note when the two ends are not the same kind, shape or size, for example a round end against a rectangular one.

- Runs drawn in BimCraft use their routing: the ends are the two ends of the center line, at the center of the section, and only an end with nothing joined to it counts. A connection on equipment counts whether it is joined or not.
- In a model opened from a file, a pipe, duct, cable tray or cable segment that is a plain straight shape (a circle, rectangle or ellipse extruded along its axis) has its two end centers. A bent, flexible or free-form piece has no run end here (no guess is made); Distance still works on it.
- Clear, Done and the Measurements list work as for the other measurements. Not here: the length along the route, or a fitting proposed for the gap.

## Where a point is on the earth

Click {{ui:Location}} in the measure bar, then click a point on the model (it snaps to corners and edges as distances do). The bar shows:

- the **latitude and longitude**, in decimal degrees and in degrees, minutes and seconds, in WGS 84 to start;
- the **map coordinates** (eastings and northings, written in the {{ui:Units}} chosen on the toolbar) in the model's own map system, for example `EPSG:28356`;
- the **height** and the vertical datum the file names, and the file's **own datum** (for example GDA94).

{{ui:Copy}} puts it all on the clipboard in one line. Change the system the latitude and longitude are in under {{ui:Settings}} › {{ui:BimCraft}} › {{ui:Location}}: WGS 84 (as GPS and web maps), the file's own datum, or another common one such as ETRS89 or NAD83.

This needs a georeferenced model: one exported with map coordinates (a map conversion to a projected system with an EPSG code). A model that only has a site latitude and longitude gets an approximate position, worked out from the site's point and its true north, and the bar says so. With several models open, each point uses the georeference of its own model.

:::note
Moving between datums (for example GDA94 to WGS 84) is done without grid files, so it is good to a few meters; the status line says how good. The map coordinates themselves are exact.
:::

## Common mistakes

- **"…has no georeference".** The file has no map conversion and no site latitude and longitude. Export it again with its coordinate system set (shared coordinates / survey point in the authoring tool).
- **Map coordinates but no latitude and longitude.** The file names its map system without an EPSG code, or with one that is not in the list; the status line says which.

- **The point lands on the face, not the corner.** Snapping looks at the element under the pointer. Move closer to the corner, or zoom in.
- **The area is smaller than expected.** Openings are left out, and a face that bends is several faces: click each.
- **{{key:Esc}} stopped measuring.** The first {{key:Esc}} drops a half-made distance; the second stops.

## Next

- [Cut an IFC model with a section plane](topic:section-plane)
- [Hide, isolate and see through elements](topic:hide-and-isolate)
