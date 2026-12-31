---
title: Views, view ranges and your own sheets
summary: Find every plan, elevation, section, 3D view, schedule and sheet in the project browser, set how each plan is cut and what it shows, make callouts, draw lines and hatches in one view, keep settings in view templates, and arrange sheets of your own.
section: tasks
order: 34
keywords: view template for sections, view template for elevations, ceiling plan template, 3d view template, apply template to views, copy view template, plan region, plan regions, high window, split level, mezzanine, planregion, depth cueing, fade distant lines, scope box, scope boxes, crop from, dependent view, dependent views, split view, match line, matchline, turn plan, rotate view, rotated plan, north up, true north, square to a wall, angled wing, annotations only, check annotations, fade the model, hide the model, isolate annotations, callout, callout view, callout on a section, callout on an elevation, detail frame, detail view, enlarged plan, drafting, detail lines, drafting lines, hatch, hatch region, filled region, fill pattern, reflected ceiling plan, rcp, ceiling plan, ceiling grid, light fixtures, project browser, views, view range, crop, crop region, crop view, view scale, underlay, show another level, halftone, cut plane, cut height, top, bottom, view depth, visibility, categories, hide in view, view template, templates, sheet, sheets, title block, viewport, scale, engineer scale, 1" = 20', ANSI C, ANSI D, ANSI E, order sheets, discipline order, sheet index, arrange sheets, layout, pdf, plan view settings, browser
---

## What you'll do

Work the way BIM projects are organized: every view in one list, each plan cut where you want it, the same settings for several plans through a template, and sheets you lay out yourself.

## The project browser

1. Turn on {{ui:Draw}}. The left panel has a {{ui:Project browser}} under the models.
2. It lists:
   - **Floor plans**: each level. Click one to see its plan. The slider button beside it sets its view range (below). A plan that follows a template shows the template's name.
   - **Ceiling plans**: each level's reflected ceiling plan (below).
   - **Callouts**: each callout with the view it is drawn on, and {{ui:New callout}}. **Missing** lists callouts whose view is gone.
   - **Elevations** and **Sections**: the four sides and every section line. Click one to open it as a view in the same drawing area where the plans show, the way a floor plan opens. The open one is marked as current, and a click on a plan row takes you back to the plan. The drawing set (the sheets these views are drawn on) has its own button, {{ui:Drawing set…}}, under **Sheets**. See [Edit in elevations and sections](topic:edit-in-elevations).
   - **3D views**: the views you saved with {{ui:Views}}. A view saved while a point cloud is open also keeps the cloud's crop box, and going to the view sets it again; a view saved without one leaves the box as it is (see [Show a point cloud beside the model](topic:point-clouds)). A view can also keep its own [render settings](topic:render#settings-kept-with-a-saved-view). A 3D view on a sheet that keeps render settings is drawn with its brightness and white balance; one that keeps none is drawn as before.
   - **Schedules**: click one to show it under the plan.
   - **Sheets**: the sheets you made, {{ui:New sheet}}, and {{ui:Drawing set…}} for the whole set made from the model.
   - **View templates**, with {{ui:New template}}, and **Links** (the linked models).
   - Many views? Keep them in folders of your own with {{ui:By folder}} (see Folders of your own, below).

An issue's markups drawn on a plan, section or elevation show in that view and in the sheets that place it. See [Issues and BCF files](topic:issues-bcf#draw-markups-over-an-issues-views).

## Set a plan's view range

1. Click the slider button beside a level in **Floor plans**.
2. Set the heights, above that level:
   - **Cut at**: where the plan cuts through walls, doors and windows (1200 mm, about 4 ft, unless you change it).
   - **Top**: things above the cut and under the top are drawn dashed (a high cabinet, a beam). Leave it empty for the level's height.
   - **Bottom** and **Depth below the bottom**: things lower than the cut are drawn in thin lines down to the bottom, and that far under it.
3. Under **Shown in this plan**, clear what this plan leaves out: furniture, rooms, columns and so on.
4. To leave out single elements: pick them in the plan or the 3D view, open the dialog and click {{ui:Hide the selected here}}. {{ui:Show them all}} brings them back.
5. Click {{ui:Use these settings}}.

The plan is cut again at once, and the drawing set and your sheets follow it. A point cloud's slice follows the cut height too.

A wall, column or stair that runs up through several levels is shown on those plans as its own **Show on levels** and **Drawn there as** say (see Draw walls). Sheets, print, PDF and DXF use the same plan, so they follow.

## A sheet of the elements you pick

Pick elements, right-click and choose {{ui:Sheet for the selection}}: a sheet with a plan, two elevations, a section, an angled view and a parts list of those elements alone. See [Sheet for the selection](topic:sheets#sheet-for-the-selection).

## Crop a plan, give it a scale, show another level under it

All three are in the same dialog (the slider button beside a level):

- **Scale**: the scale the plan prints at ({{ui:Print}} on the plan's bar) and comes onto a sheet at. **Fit** picks the largest standard scale that fits.
- **Crop region**: click {{ui:Draw on the plan…}}, then click one corner and the opposite corner on the plan ({{key:Esc}} stops). The plan outside the region is veiled on screen, and you can still work there; printed, on sheets and in the drawing set, the plan shows only what is inside. {{ui:Clear}} takes the crop away. {{ui:Fit}} fits the crop.
- **Underlay**: choose another level. Its walls, cut elements, doors and windows are drawn light under this plan, to line things up with the level below or above. You cannot pick them here, and they print light gray.

A view template carries the scale and the turn with the heights and categories. The crop region and the underlay always belong to the one plan.

## Crop a section or an elevation

Open the section or elevation (the pencil beside it in the project browser). Click {{ui:Crop}} in its bar: the view shows its whole drawing, the part outside the crop is veiled, and a dashed frame with eight handles lies on the crop (on the whole drawing when the view has no crop yet).

1. Drag an edge handle to move that edge, or a corner handle to move two. The figures snap to 10 mm, and an edge stops 100 mm short of the opposite one. Release to crop: the view, the sheets that show it and its graphics settings all take the new crop in one undo step ({{key:Ctrl}}+{{key:Z}} brings the old one back).
2. {{key:Esc}} during a drag drops it and writes nothing. {{key:Esc}} again turns {{ui:Crop}} off.
3. {{ui:Clear crop}} (shown when the view has a crop of its own) takes the crop off.
4. A section also has {{ui:Looks this far}}: how far behind its line it looks. Type a length; 0 means no limit. It is the same figure as the section line's depth in Properties. The four side elevations have no such box.

The frame is **locked** (no handles) when something else decides the crop. A view that follows a scope box says so in the hint and shows the box's crop; {{ui:Use a crop of its own}} keeps that rectangle as the view's own and lets the box go, in one undo step. A view template that sets the crop locks it and names the template. A linked copy shows its parent's crop. (In the lab.)

## Plan regions

A plan has one view range. A **plan region** is an outline on that plan with a view range of its own inside it: a high window the plan's cut misses, a mezzanine, a sunken bathroom.

1. Turn on {{ui:Draw}}, show a floor plan and choose **Plan region** (beside **Scope box**, or type PLANREGION).
2. Set the **Cut height**, **Top** (empty for the level's height), **Bottom** and **Depth below**. They start as the plan's own.
3. Click the corners. Click the first one again, press {{key:Enter}} or double-click to close.

Inside the outline the plan is cut and drawn at the region's heights; outside, at the plan's. To change a region, click its outline with the tool on: drag a corner or the middle square, type new heights, or {{ui:Delete region}} ({{key:Delete}}). {{ui:Copy to plans…}} adds the picked region (with none picked, all of them) to other levels' floor plans; the heights stay measured from each level's floor.

The outlines show only while the tool is on. Print, PDF, DXF, DWG and sheets draw the plan with its regions and no outline. Where two regions overlap, the one drawn last wins, and the tool says so. Rooms, dimensions, grids and notes are not changed by a region. Regions are kept with the view in the file. A callout or linked copy shows its parent's; an own copy of a plan has its own. Ceiling plans take none. (In the lab.)

**Try it: a high window.** On a level whose plan is cut at 1200 mm (3'-11"), place two windows in one wall with a **Sill** of 1600 mm (5'-3") and a height of 600 mm (2'-0"). The cut passes under both, so the wall is drawn unbroken. Choose **Plan region**, type 1800 mm (5'-11") under **Cut height**, then click four corners round one of the windows and the first corner again. That window now shows in the wall and the other does not.

## Depth cueing in elevations and sections

In an elevation or section, depth cueing draws what is further back paler, so that the nearer wall reads first.

1. Click the graphics button beside an elevation or section in the project browser. It opens **Section / elevation graphics**.
2. Tick {{ui:Depth cueing: draw what is further back paler}}.
3. Set {{ui:Starts to fade at}}, {{ui:Faintest from}} and the {{ui:Faintest shade, percent of full}}, then click {{ui:Save the sheet}}. Clear the tick to draw every line in full again.

Up to the first distance lines are full; from the second on they are at the faintest shade; in between they fade evenly. A section, or an elevation you placed, measures from its line; one of the four side elevations from the nearest face of the building. It shades the model's lines on screen, on sheets and in PDF; DXF and DWG give each faded line its gray as its color. Cut outlines, grids, level marks, notes, linked models and pictures stay as they are. Interior elevations have no depth cueing. (In the lab.)

## Turn a plan

A wing that sits at an angle can be drawn and printed square on its sheet, and a site plan can have north up, without moving the building. Only the view turns.

1. Click the slider button beside a level in **Floor plans**.
2. Under {{ui:Turn the view}}, choose:
   - {{ui:As modeled}}: not turned.
   - {{ui:North up}}: true north points up the page. The dialog says what true north is now, or that it is not set, and has a field to type or change it. True north belongs to the project: the sun, energy figures and exports read it too. When the model is placed on the map, true north comes from there and is changed under {{ui:Measure › Coordinate system}}.
   - {{ui:Angle}}: type the angle in degrees, counter-clockwise.
   - {{ui:Square to a wall}}: click {{ui:Pick a wall or line}}, then a straight wall, grid line or drafting line on the plan. The view turns the shorter way until it is level.
3. Click {{ui:Use these settings}} (picking a line saves the dialog for you).

In a turned view:

- Room names, tags, dimension text and level marks stay readable, from the bottom or from the right. Words you turned yourself, and words written along a thing, turn with the drawing.
- A mark at the top right shows true north.
- Ortho ({{key:Shift}}), angle steps, typed angles and typed `@x,y` steps follow the page. A coordinate typed without `@` is still the project coordinate.
- A rectangle you draw is square with the page.
- The {{ui:Horizontal}} and {{ui:Vertical}} choices of a dimension still measure along the project's X and Y. Use {{ui:Aligned}} for a distance along the page.
- The crop region is always a box square with the page. If you change the turn after drawing it, the box keeps its middle and its size, so check what it takes in.

The turn is saved in the file, copied by Duplicate, carried by a view template, and used when the plan is on a sheet or saved as PDF, DXF or DWG. A view template offers {{ui:As modeled}}, {{ui:North up}} and {{ui:Angle}}; pick a line and set true north in a plan's own settings. A callout turns as the plan it was made on. Sections and elevations are not turned in their view settings. To turn a view on one sheet only, see **Arrange a sheet of your own** below.

## Scope boxes

A scope box is a named box on the plan, such as **Wing A**. Plans, sections and elevations can take their crop from it, and grid lines and levels can be shown only inside it. Change the box once and everything that follows it changes.

1. Under {{ui:Scope boxes}} in the project browser, choose {{ui:New scope box}} (or, with {{ui:Draw}} on, the {{ui:Scope box}} tool). Click one corner, then the opposite corner.
2. Under {{ui:Scope boxes}} in the project browser, open the new box and give it a name. There you also set its width, depth and angle, its lowest and highest level, and tick the grid lines and levels that are shown only inside it.
3. To crop a plan to the box, open the plan's view range and choose the box under {{ui:Crop from}}. {{ui:Its own crop region}} goes back to a crop of its own.
4. Click the box's outline on the plan to pick it. Drag a corner to resize it, the middle to move it, or the handle above to turn it.
5. To crop a section or an elevation to the box (the open view's {{ui:Crop}} shows it locked, and {{ui:Use a crop of its own}} lets go of it), click the graphics button beside it in the project browser and choose the box under {{ui:Crop from}}. The box's sides set the view's left and right, and its lowest and highest levels set its bottom and top (both on one level: that storey). How far the view looks stays the view's own. A section line that does not cross the box keeps its own crop, and the settings say so.
6. A grid line can be set on its own too: pick it and choose the box under {{ui:Show in}} in {{ui:Properties}}.

A grid line shown in a box stops at its edge, on the levels between the box's lowest and highest. In a section or elevation that crops from a box, grid lines and level marks shown in a box stop at it too; grid lines appear on its sheets and in the exports, not in the open section or elevation view. A plan turned to another angle than the box takes the upright rectangle around it, and so does a section or elevation that looks at the box at an angle (not yet checked on angled boxes or curved walls). Sheets, the PDF and the set's DWG and DXF export show these crops. Scope boxes are saved in the IFC file. (In the lab.)

## Dependent views

A dependent view is part of one plan, section or elevation: it keeps that view's scale, settings and annotations and follows them when they change. Only its crop region is its own. Use dependent views to put a large view on several sheets. For a worked example, see [Put one floor on several sheets](topic:split-a-floor-across-sheets).

- Make one: press {{ui:Duplicate}} beside a plan in the project browser and choose {{ui:Dependent}}. It is listed under its parent.
- Split a plan: press the split button beside it. Choose {{ui:A grid of equal parts}} and say how many parts across and down (for example 2 and 1), or choose {{ui:Scope boxes (one view for each ticked box)}}.
- Where two parts of a grid split meet, both plans show a match line that names the other one, and names its sheet once it is placed on one. The whole plan shows the line with both names. Sheets, the PDF and the set's DWG and DXF export carry the match lines.
- In a dependent view's settings you can draw its crop region (plans), drag its frame in the open view or type it (sections and elevations), take it from a scope box, or choose {{ui:Make it a normal view}}.
- Sections and elevations work the same way: {{ui:Duplicate}} and {{ui:Dependent}}, or the split button beside them, which cuts the view into equal parts along it, or makes one part for each ticked scope box. Their dependents are drawn on sheets (place them like any view); the parent view shows where they meet. (In the lab.)

## A level's ceiling plan

Every level has a reflected ceiling plan beside its floor plan: the plan seen from below, for laying out ceilings and what hangs from them.

1. Click the level under **Ceiling plans** in the browser, or choose {{ui:Ceiling plan}} beside the level on the plan's bar.
2. The walls are cut at 2300 mm (about 7'-6"). What lies above that cut and under the level's height is drawn: ceilings with their grid and a height tag (`CLG 2438`), lights, beams. Doors, windows and what lies below the cut are left out.
3. To make a ceiling, use {{ui:Ceiling}} as on the floor plan, then pick it and choose its **Pattern** in Properties. See [Rooms, floors, ceilings and roofs](topic:floors-and-roofs).
4. To hang a light from it, place the item from the library while the ceiling plan is shown: it goes in **At the ceiling**. See [Place equipment and furniture from the library](topic:place-from-library).
5. The slider button beside a ceiling plan sets its cut and top, scale, turn, categories, crop region and underlay, as for a floor plan. A ceiling plan takes a view template of its own kind (see **Templates for the other kinds of view** below).

It is drawn the same way round as the floor plan (a reflected plan, not a mirror image). A ceiling lower than the cut is not drawn: lower the cut for that level's ceiling plan. Ceiling plans go on your own sheets like plans; the drawing set does not add them by itself.

## Make a callout

A callout shows part of a plan, section or elevation larger, at its own scale, as a view of its own: a kitchen, a stair, the eaves.

1. Show the plan, ceiling plan or callout it belongs to.
2. Choose {{ui:Annotate}} › {{ui:Callout}} on the plan's bar (or {{ui:New callout}} in the browser), then click one corner of the area and the opposite corner. {{key:Esc}} stops.
3. The callout is made at 1:20 (1/2" = 1'-0" in feet and inches). Its rectangle and a round tag are drawn on the plan.
4. Click the tag with {{ui:Select}}, or the callout in the browser, to open it: the plan shows only that area, at the callout's scale. The bar says {{ui:Callout:}} and its name; {{ui:Up}} goes back to the view it is drawn on.
5. The slider button beside it (in the browser or on the bar) renames it, changes its scale, draws its rectangle again or deletes it.
6. To rename it on the plan, double-click its tag with {{ui:Select}} and type the name there ({{key:Enter}} keeps it, {{key:Esc}} leaves it as it was; {{key:F2}} works too). A name another callout already has is refused.
7. To detail what is in it on its own, open its slider button and choose {{ui:Save as a detail file}}. Every element that reaches into the rectangle, from just under the level to just over the next one, goes into a new IFC file with its types, materials and openings, at the same coordinates as in the model. Elements go whole (a wall keeps its full length), and the model is not changed.

A callout shows what its view shows: the same cut, the same categories, a ceiling plan's ceilings. A callout of a callout works the same way. Put a callout on a sheet like a plan; its tag then says where it is (`1 / A-501`: the first view on sheet A-501), and `–` while it is on no sheet. The reference follows when the sheet is renumbered or the view is moved or taken off. A callout on several sheets names the first by sheet number; rest the pointer on its tag to read them all. It is drawn on screen, in print and PDF, in DXF and DWG and on sheets. To draw the name alone, turn off **Sheet reference on callouts** in the plan's view settings, or in a floor plan's view template (a ceiling plan keeps its own tick, with a template or without); it is on for every plan, so plans you already have get the line under each tag. (In the lab.) {{ui:Print}} in a callout prints just that area at its scale.

**Section and elevation marks** say the same once their view is on a sheet: a section head reads its letter with `3 / A301` under it (the third view on sheet A301), and an elevation marker carries it beside its circle. The mark follows when the view moves to another sheet and drops the reference when the view is taken off. A view placed on several sheets shows the first of them. (In the lab.)

### On a section or elevation

1. Open the section or elevation.
2. Choose {{ui:Callout}} in the view's bar (or {{ui:New callout}} in the browser), then drag a rectangle round the part. Give it a name and a scale ({{ui:Name}}, {{ui:Scale}}; 1:10, or 1" = 1'-0" in feet and inches, is offered) and choose {{ui:Use these settings}}.
3. The frame and its tag are drawn on that view. With {{ui:Select}}, drag the frame's edge to move it, or a grip to resize it (click the edge first to show the grips); {{key:Delete}} removes it. Each is one undo step.
4. Click the tag, or the callout in the browser, to open it. It opens as a view of its own, with that view's detail level, cut priority and look. Notes, dimensions, tags, lines and hatches you add there belong to the callout. A callout can be drawn inside it.
5. To detail what is in it on its own, open its slider button in the browser and choose {{ui:Save as a detail file}}. What reaches into the frame within 600 mm (2 ft) of the section's cut, on either side of it, goes into a new IFC file; from an elevation, what lies within 600 mm (2 ft) behind the nearest face in the frame. Elements go whole, at the same coordinates as in the model, and the model is not changed.

**Show a detail file in the callout.** Work the junction out in the detail file: open it in BimCraft or in another program, add the parts, save it as IFC. Then open the callout's slider button in the project and choose {{ui:Show a detail file…}} (.ifc or .ifczip, up to 50 MB). The callout then draws the file's section, or the face seen from an elevation, in place of the model's: on screen, on sheets, in PDF, SVG, DXF and DWG. The project keeps only that drawing, so the building model gets none of the detail's elements and schedules do not count them.

- The callout keeps its notes, dimensions, lines and hatches, its grids and level marks. On sheets, and in files made from them, walls drawn with BimCraft's tools show their layers when the section's detail level is medium or fine; other parts are drawn in outline with a plain gray cut. The view on screen fills every cut plain, as in any section. What a view hides or colors in the model does not change the file's drawing.
- The drawing is made once. After a change to the detail, choose {{ui:Show a detail file…}} again. The dialog and the hint line name the file and the day it was read. When the section, its depth or its level has moved since, or the callout's frame has changed so that part of it is empty, they say so and the sheet carries the same line. A frame moved right off the drawing shows the model there.
- The detail must sit at the model's own coordinates, as a file made with {{ui:Save as a detail file}} does. A file with nothing inside the frame is refused.
- Callouts drawn inside this one, and duplicates that follow it, show the same file. The section it is drawn on, 3D views and callouts on plans still show the model.
- {{ui:Show the model again}} goes back to the model's drawing. Both are one undo step. An older version of BimCraft shows the model there and keeps the drawing in the file. (In the lab.)

The frame and tag are part of the section or elevation wherever it is placed: on its sheets, in PDF, SVG, DXF and DWG, the tag 5 mm in radius on paper as on plans. The tag reads the callout's name and, under it, the place and number of the sheet that draws the callout (`1 / A-501`), or `–`. Put the callout on a sheet from the sheet's view list like a plan; the sheet draws only the framed part. A copy of a section or elevation made with Duplicate view does not draw these frames. For a worked example see [Draw a detail from a section](topic:draw-a-detail-from-a-section). To draw the name alone, untick **Sheet reference on callouts** in the view's settings, or in a view template for sections or elevations. The frame stays at its place in the view: if you move a jog of a section afterwards, check that the frame still holds the part you meant. A section that is deleted takes its callouts with it (you are asked first when you delete it in a plan). An older version of BimCraft opens the file and leaves these callouts out. (In the lab.)

Deleting a callout also deletes the callouts drawn inside it, and the lines and hatches drawn in them (you are asked first when there are callouts inside it). If the level a callout is drawn on is deleted, the callout stays under **Missing** until you delete it, and the sheets it is on report it as missing.

## Draw lines and hatches in one view

Drafting is 2D work that belongs to one view only: notes in lines, a hatched area of concrete or earth, a filled region. It is never in the 3D view and never in another plan.

1. Show the floor plan, ceiling plan or callout to draw in.
2. Choose from {{ui:Annotate}} on the plan's bar:
   - {{ui:Line}}: click where it starts and where it ends. The next line starts where the last one ended; {{key:Enter}} starts afresh.
   - {{ui:Polyline}}: click its points; {{key:Enter}} or a double-click ends it, a click on its first point closes it.
   - {{ui:Rectangle}}: two opposite corners.
   - {{ui:Hatch region}}: choose the **Pattern** (Solid, Diagonal, Cross-hatch, Concrete, Insulation, Earth) and its scale on the bar, then click the corners; {{key:Enter}}, a double-click or a click on the first corner closes it. With {{ui:Fill a room}} ticked, one click in a room hatches its outline.
3. Points snap as walls do; {{key:Shift}} keeps a line square, and you can type a length as for walls. {{key:Backspace}} takes back the last point.

Pick a line or a hatch with {{ui:Select}} on the plan. Properties changes a hatch's pattern and scale and has {{ui:Move…}} (click the point to move from, then where it goes). {{key:Delete}} deletes it. Each line, hatch and change is one step.

Lines and hatches print with the plan, go onto your sheets with it and are in the drawing set. Clear **Annotations** in a view range to leave them out of that view.

For a detail with no model behind it, with masking regions and reuse between projects, see [Drafting views](topic:drafting-views).

## Stairs in a view

A plan's settings have **Stairs in this view**: outline, simple, full or by scale, with tread numbers and a break line. See the topic Stairs and railings, How stairs are drawn in a view.

## Check the annotations of a view

Before you issue a plan you can put the model out of the way for a minute and look at what is written on it: every door has its tag, no dimension is doubled, the note is where it should be.

1. Turn on {{ui:Draw}} and show the floor plan, ceiling plan, callout, elevation or section.
2. Next to the view's kind, choose **Annotations only**: **Model faded** draws walls, doors, fills and lines in one light gray and leaves annotations in full; **Model hidden** draws no model at all. Grid heads and the marks of sections, elevations and callouts stay in both. A banner on the plan says "Annotations only" and has **Switch off**.
3. Choose a kind to look at one thing: **All annotations**, **Only dimensions**, **Only tags** (room tags), **Only notes** or **Only marks**.
4. Hold {{key:Shift}} and drag across the plan to take the dimensions and notes in the box; a click takes one. Only annotations are taken while the switch is on. {{key:Delete}} deletes them, and {{key:Mod+Z}} brings them back.

The switch is for this session and this view only. It is not saved in the file, in a copy of the view or in a view template, and it does not change what the view leaves out: **Switch off** gives back the plan exactly as it was. A view that leaves out annotations in its range says so on the banner; **Show them for the check** shows them until you switch off, without changing the view's settings.

In an elevation or a section the same control and banner are that view's own: level lines count as marks, and the notes and dimensions written in the view stay with them. Hold {{key:Shift}} and drag to take the dimensions, notes and level lines in the box; {{key:Delete}} removes the dimensions and notes in one step (a level is deleted in the Levels panel). The door and window tools still find the walls while the switch is on.

{{ui:Print}} prints the floor or ceiling plan, and with the switch on for it asks first: **Print as shown** or **Print the full view**. As shown with the model faded prints the model in the same light gray, without pictures or a pen table; annotations print as usual. Sheets, which are how an elevation or a section is printed, always use the full view. Detail lines are drawn with the model, so Model faded grays them and Model hidden takes them out.

### Halftone or see-through for some elements

In a plan, a ceiling plan, a section or an elevation you can draw picked elements, or a whole category, in light gray (halftone) or fainter (see-through), for that view alone. The model and the other views do not change.

1. In a plan, pick the elements, right-click, and choose **Display in this view: Halftone**, **See-through** (you type a strength from 0, full, to 100, nothing) or **Back to normal**. In a section or an elevation, right-click the element itself. You can also pick one element and set **This view** in Properties: **Normal**, **Halftone** or **See-through** with its strength.
2. For a category, open the view's settings (the slider button beside the view's name) and, under **Display in this view**, tick **Halftone** or type a **See-through** strength beside the category. The line below says how many elements have a setting of their own; **Back to normal for all** clears them.

An element's own setting wins over its category's, so a chair set to **Back to normal** draws in full even when furniture is see-through. A view template carries the category settings, not the picked elements. A ceiling plan's template carries its category settings in the same way, and so does an elevation's or section's. Print, PDF and sheets draw the same (see-through prints as a lighter tint). In a plan a wall that is halftone or see-through is drawn flat, without its layers; a section keeps the layers, drawn in gray or fainter. Duplicate view keeps the settings. In a section or elevation an element with a setting takes no color of a color scheme. Linked models are not covered. A duplicated plan's own settings and callouts cannot be changed from the view yet.

The 3D view has no Annotations only.

## Give a view a look

A plan, elevation or section can show **White model** or **Pastel by kind**, its own or the 3D view's: open the Color tab and choose from **Look in <view>**. The look is saved with the view in the model, a duplicated view takes it along, and sheets and the PDF show it. See [Color elements by a property](topic:color-by-property).

## Keep the settings in a view template

In the ribbon layouts, {{ui:View}} > {{ui:Visibility/Graphics}} opens the settings of the plan, ceiling plan, elevation or section in front, and {{ui:View Templates}} opens them at the template choice. In the 3D view the first opens the filters on the Color tab and the second shows the templates in the Project browser. (In the lab.)

1. Click {{ui:New template}} in the browser, or {{ui:Save as a template…}} in a plan's view range (that plan then uses it).
2. Give it a name, set the heights and categories, and click {{ui:Save the template}}.
3. In any plan's view range, choose the template. The plan takes its heights and categories; change the template to change every plan that uses it. Elements you hid one by one stay hidden in their own plan.
4. Click a template in the browser to change, rename or delete it. Deleting one leaves its plans with its settings as their own.
5. A template can also set the **Line style** (ruled or hand-drawn, see Pens per view) of the plans that use it. Leave it at **Each view's own** and each plan keeps its choice.

### Templates for the other kinds of view

Ceiling plans, elevations, sections and 3D views have templates too. Each kind has its own: a section template goes onto sections only.

1. Set the view up the way you want it. Open its settings: the slider button beside a ceiling plan, elevation, section or 3D view in the browser (a saved 3D view also has the button in the {{ui:Views}} panel).
2. Click {{ui:New template from this view}} and name it. The view follows the new template.
3. In the settings of another view of the same kind, choose it under {{ui:View template}}, then {{ui:Follow the template}} or {{ui:Copy once}}. A following view shows the template's values: those settings are locked and marked "Set by the template" with its name. Copy once writes the values into the view and leaves it free.
4. Click the template in the browser to change it: every view that follows it changes. {{ui:Apply to views…}} puts it on several views in one step.
5. {{ui:Delete template}} asks what the following views keep: {{ui:Keep the template’s settings}}, or {{ui:Use each view’s own settings}} (what each had before it followed).

A template also keeps a view's color and hide **filters** (see **Filters** in [Color elements by a property](topic:color-by-property)): save them in the template from the view's Filters list, and every view that follows it shows them, locked; {{ui:Copy once}} copies them into the view.

What each kind carries:

| Kind | Settings |
|---|---|
| Ceiling plan | cut, top, scale, detail, categories shown and their halftone or see-through, turn, underlay, line style, look |
| Elevation | detail, scale, crop, depth cueing, category halftone or see-through, design options, phase view, line style, look |
| Section | the same as an elevation, and whether cut elements take priority |
| 3D view | look and time of day, phase view, exploded view, design options, point cloud crop box |

A template with no crop, line style or look leaves each view its own. Elements you hid or set one by one, and the camera of a 3D view, always belong to the one view. A 3D view shows its template when you open it. Each of these steps is one {{ui:Undo}}. The templates are saved in the file and go into a project template.

## Renovation phases in views

The Phases section (under Quantities) marks elements as existing, to demolish or new. Its **Show** box then picks what you see: **Everything**, **The result (no demolition)**, **What comes out** or **As surveyed (existing and demolition)**. The plan, an open section or elevation and the 3D view all follow it.

**Other phases** says what happens to the elements the chosen view leaves out: **Hide** them, or draw them **Pale** (a thin light grey line, no fill). Elements to demolish are drawn dashed. Two views always keep some pale lines as context, whichever you pick: **As surveyed** shows the new work pale, and **What comes out** shows what stays pale. Choosing a phase view does not undo what you have hidden or isolated, or a section box.

### A plan, section or elevation on a sheet

Select it in the sheet editor and set **Phase view**, and **Other phases pale** if you want it. Each placed view keeps its own choice, so one sheet can hold the existing plan, the demolition plan and the new-work plan side by side, and the printed sheet and its PDF draw each one as set. A section or elevation can also keep a phase view of its own, in its view settings. A view template carries the phase view for the plans that use it. A saved 3D view placed on a sheet is drawn with the phase view it was saved with. **Save as DWG or DXF** writes the phase view too: the other phases pale (thin gray outlines on layer `A-PALE`, no fill) and what comes out dashed in the demolition pen on layer `A-WALL-PHAS`, in plans, sections and elevations.

The choices are stored in the model and survive Save as IFC and open; an older BimCraft opens the model and ignores them. Phases are drawn pale or dashed for walls, doors and windows in plans, and for every element in sections and elevations. Not covered: linked models with their own phases, and more than the three phases.

## Arrange a sheet of your own

A view drawn by hand (Line style) is drawn that way on the sheet and in its PDF. A room's elevations take the style of their level's plan.

1. Click {{ui:New sheet}}. Type its number and title and choose the paper.
2. Click {{ui:Add}} beside a plan, ceiling plan, callout, elevation, section or schedule. It lands in the middle of the sheet.
3. Drag it where it goes. With it chosen, pick a **Scale**, or leave it on the plan's own scale (when the plan has one), else the scale that fits a third of the sheet. {{ui:Take off the sheet}} removes it.
   - **Turn on this sheet (°)** turns this one placed view, with its crop, by the angle you type (counter-clockwise); the two arrow buttons turn it 90° at a time. The title, scale and scale bar stay level under it. Only this sheet changes: the view itself and the same view on other sheets stay as they are. Schedules are not turned. The PDF shows the turn, and so do the DWG or DXF files a [sheet set](topic:sheets) publishes for each sheet: the view is turned there too and its title stays level. A plan written in shared coordinates is left where the survey puts it. The one DWG or DXF of the whole drawing set is made from the model, not from your sheets, so it is not turned. (In the lab.)
4. Click {{ui:Save the sheet}}. It is listed under **Sheets**; click it to change it later.
5. {{ui:Download as PDF}} saves that sheet as one page.

**Engineer scales and ANSI paper.** In the lab. In an inch project the scale list offers the engineer scales after the architect ones: 1" = 10', 20', 30', 40', 50', 60' and 100'. You can also type one, as `1" = 20'` or `1 in = 20 ft`. The paper list has ANSI C (17 × 22 in), D (22 × 34 in) and E (34 × 44 in); ANSI A and B are the Letter and Tabloid papers. The automatic scale still picks from the architect scales, so choose an engineer scale yourself.

### Order sheets by number or discipline

In the lab.

1. In the Project browser, on the **Sheets** group, click {{ui:Order sheets by…}}.
2. Pick **As made**, **Number** or **Discipline**. **As made** is the usual order and changes nothing: your own sheets run by number, and the sheets made from the model stay in the order they are built.
3. For Discipline, the letters at the start of each sheet number decide: G, C, L, S, A, I, F, P, M, E, then any other letter, then numbers with no letter; within a discipline, by number. Edit the list of letters to suit your office.
4. Click {{ui:Save}}.

The sheet list, the sheet index and the drawing set follow it, and the setting is saved with the project. In the drawing set window, **Set** chooses between the sheets made from the model and the sheets you arranged; with Number or Discipline it opens on yours. Each of your sheets prints on its own paper.

### Folders of your own

A project with many views can keep them together in folders you name: the permit set, the kitchen views, phase 2. A folder can hold any kind of view, and the lists by kind stay as they are.

- Switch the top of the Project browser between {{ui:By kind}} and {{ui:By folder}}. The choice is kept in this browser. By folder shows your folders first, then **Not in a folder** with the other views, listed by kind.
- {{ui:New folder}} (or right-click) asks for a name of 1 to 60 characters. Folders go **three levels deep** at most and a project holds up to 200.
- **Drag** a view row onto a folder to put it in. A view sits in one folder at most. Drag onto another view in a folder to put it before or after that one, and drag a folder to reorder or nest it. Drag a view onto **Not in a folder** to take it out.
- **Right-click** a view row (in By kind too) for {{ui:Move to folder}}: the folder it is in is ticked. The same menu has {{ui:Move up}} and {{ui:Move down}}; {{key:Alt+Up}} and {{key:Alt+Down}} do that from the keyboard.
- **Rename** a folder in place with {{key:F2}} or from its menu. **Delete** a folder asks first and says that its views stay: they go back to **Not in a folder**, and a view is never deleted with its folder. Undo brings the folder back with what was in it.
- A folder's menu has {{ui:Open all views}} (with view tabs on, a tab each; without them the first opens and the status line names the rest) and {{ui:Place all on a new sheet}}, which opens a new sheet with the folder's views on it. These include the views in its sub-folders.
- A view you duplicate lands in the same folder as the view it was made from. A view you delete leaves its folder.
- Folders are tree items with an expanded state: use the arrow keys to move between rows, Right and Left to open and close a folder.
- Folders are kept in the project file with the views, so they come back when you open it, and older files open with no folders. They are for views only; sheets and folders that fill themselves by a rule are not built yet.

### Schemes: group views by property

A project with two hundred views is easier to read when the Project browser groups them the way your office thinks: by level, by discipline, or only what is not yet on a sheet. A **scheme** is a saved name for such a grouping.

- Under {{ui:By kind}} and {{ui:By folder}} there is a button for each scheme, and {{ui:Edit schemes…}}. Choose a scheme to regroup the list at once; choose it again, or {{ui:By kind}} or {{ui:By folder}}, to go back. The choice is kept in this browser. Headings fold and open, and say how many views are under them.
- A scheme groups by up to three properties: **kind**, **level**, **scale**, **discipline**, **stage**, **sheet** (the sheet a view is on) and **tag**. Levels run by elevation and scales by size; the rest by name, with numbers in natural order (2 before 10). A view with no value goes under **(none)**, last.
- A scheme sorts the views inside the headings by name, sheet number, scale or level, and can list all views, only the views on a sheet, only the views not on a sheet, or only the views where a property equals a value you type.
- Discipline, stage and tag are yours to set. **Right-click** a view row and choose {{ui:Set discipline}}, {{ui:Set tag}} or {{ui:Set stage}}: a window lists the views, with the one you clicked ticked, so you can set several at once. Pick a discipline from the list (Architecture, Structure, Mechanical, Electrical, Plumbing, Site) or type your own. An empty value clears it. Older projects start with all three blank.
- {{ui:Edit schemes…}} lists the schemes, with {{ui:New}}, {{ui:Copy}} and {{ui:Delete}}; change the name by typing, choose the three group-by pickers, the sort and the filter, and read the live count of views that match. {{ui:Save and use}} keeps it.
- **Right-click a sheet row** in the Sheets list for the same three commands. The window lists the sheets, with the one you clicked ticked; tick more to set several at once. The values are kept on the sheet in the project, and one undo takes them all off together. A scheme grouped by discipline, stage or tag then groups the sheets too.
- A new project already has **By level** and **By discipline, then kind**, with no question; an older project that has no schemes is offered them once.
- Under a scheme the rows work as they always do: open, rename, right-click and drag onto a sheet. Dragging a view from one heading to another is not offered, because the heading comes from the property: set the property instead.
- The Sheets list follows the scheme too, by the properties a sheet has (discipline, tag, stage and the sheet number's prefix up to the first separator); a property a sheet lacks is skipped.
- Schemes, and the discipline, stage and tag of each view, are kept in the project file. Folders are not touched. Not built: schemes for the model tree, and schemes shared between projects.

### Open a view placed on a sheet

- **Double-click** a placed view in the sheet editor (or choose it and press Enter) to open it. A drag moves it and never opens it.
- **Right-click** it for {{ui:Open view}} or {{ui:Open all views of this sheet}}. In the Project Browser, the small button on a sheet's row, {{ui:Open its views}}, does the same.
- With view tabs on, each view opens in a tab of its own; without them the first opens and the status line names the others.
- A placed schedule opens the schedule. A title block, a picture or a note block has no view, and the status line says so.
- The sheet editor closes to show the view: sheet changes you had not saved are not kept (use {{ui:Activate}}, below, to keep them). Opening a view changes nothing in the model and adds no undo step.
- **On sheet**: an open view that is placed on a sheet shows {{ui:On sheet A-101}} above it (several sheets: a short list). Click it to open that sheet; the view's frame flashes.

A sheet of your own can also carry general notes you write yourself, a symbol legend and a keynote legend that wraps: see [Elevations, sections and sheets](topic:sheets).

### Work on the model through a view on a sheet (in the lab build)

1. In the sheet editor, click a placed plan, ceiling plan, section or elevation and choose {{ui:Activate}} (also in its right-click menu). A double-click and {{key:Enter}} still open the view in its own window.
2. The sheet stays behind, pale, and the view itself is laid over its place on the sheet at the same scale, turn and crop. Tools, snaps, {{ui:Properties}} and Undo work as they do in the view's own window, because it is that view. A plan turned on the sheet is shown turned. The view cannot be zoomed or panned while it is in its place.
3. Go back with {{ui:Deactivate}} on the pale sheet, with {{key:Esc}} when no tool is running and nothing is picked, or by double-clicking beside the view. The sheet editor returns with the changes you had not saved, and draws its views again from the model.
4. Saving the project while a view is active saves the sheet too.

Schedules, legends, drawing views and 3D views cannot be activated: use {{ui:Open view}} for those.

### Crop a view on the sheet (in the lab build)

Click a placed view, choose {{ui:Crop}} and drag a handle on its edge or corner. The part you keep stays where it was on the sheet, at the same scale, and the sheet, the PDF, printing and the sheet sets show only that part. {{ui:Reset crop}} brings the whole view back.

This crop belongs to one placed view on one sheet. The view's own crop (above) changes the view everywhere and is applied first; the crop on the sheet leaves the view's window and its other placements whole. Schedules and 3D views are not cropped this way.

### Viewport types (in the lab build)

{{ui:Viewport type}} on a placed view says what is drawn round it: {{ui:Title with line}} (the default, as before), {{ui:Title only}}, {{ui:No title}} or {{ui:Framed}}. {{ui:Edit types}} adds your own, each with or without the title, line, scale and frame, and renames, changes or deletes them; changes apply at once to every view that uses the type. A type used on a sheet cannot be deleted. The types are kept with the project. An older BimCraft opens the sheet but draws every view as {{ui:Title with line}} and uncropped, and saving the sheet there drops the crop and type.

## Same positions on every sheet

When a set of sheets should line up as you leaf through them, save where the views sit and apply it to the others.

1. Open a sheet and put its views where you want them. Choose {{ui:Save positions}}, give it a name and pick the anchor point: the centre, the top left or the bottom left of each view. The anchor is taken from the drawing's outline, never from its title, so a long title does not shift a plan. One place is saved for each view, in the order they are listed on the sheet, measured from the corner inside the border, so sheets of different sizes share positions.
2. On another sheet choose {{ui:Apply positions}}, pick the saved name and apply it: view 1 moves so its anchor sits on place 1, view 2 on place 2, and so on. Views beyond the saved places stay where they are; fewer views than places is fine.
3. In the Project Browser, {{ui:Apply positions}} in the Sheets group lets you tick several sheets and apply to all of them in one Undo step. The result line says how many views moved, how many locked views were skipped and which sheets have a view that now falls off the sheet (it is still moved).
4. Right-click a placed view for {{ui:Move to saved position}} (one place of one saved name) and {{ui:Lock position}}. A locked view shows a small lock mark while you edit the sheet, cannot be dragged or nudged, and is skipped by Apply positions. Unlock position frees it.
5. Rename or delete saved positions in the Apply positions list. The positions and locks are saved with the project; older projects open unchanged and older versions ignore them. The printed sheet and the PDF show the views exactly where the editor does.

## What you should see

- Plans cut at your heights, with what is above the cut dashed and what you cleared left out.
- A cropped plan veiled outside its region on screen and cut to it on paper, at the scale you gave it.
- Plans that crop from a scope box, and dependent plans with their match lines.
- A turned plan square on the screen, the sheet and the PDF, with its words readable.
- A ceiling plan with the ceilings' grids and height tags, and the lights at the ceiling.
- Callouts with their rectangle and tag on the plan, each opening at its own scale.
- Lines and hatches only in the view you drew them in.
- Your sheets drawn again from the model every time you open them, so they always match it. A view whose level or section line was deleted is reported, not drawn.
- Every change here is one step: {{key:Mod+Z}} takes it back.

:::note
All of this is kept in the IFC file as property sets other programs leave alone: each level's view range and ceiling plan on the level, the templates, callouts and your sheets on the project. Lines and hatches are IFC annotations in their level, so other programs see them as 2D curves and hatched areas (their own drawing of each pattern), though not which view they belong to.
:::

:::tip
Other BIM programs call the cut a view range or cut plane, templates view templates or view settings, drafting lines detail lines, and hatch regions filled regions. The ideas are the same; the view settings do not travel to them.
:::

A plan can show the sun's ground shadow for a date and time: see [Sun shadows and the sun path](topic:sun-shadows). A view placed on a sheet can keep a named sun of its own, picked under {{ui:Sun}}.

A plan can show one option of each set of [design options](topic:design-options); the choice is in the view's properties and is kept with the view.
