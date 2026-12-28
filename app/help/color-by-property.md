---
title: Color elements by a property
summary: Paint every element by the value of one property, such as its class, type, storey, material, fire rating or cost, read the legend, click a value to show only those elements, and save the colors as a scheme to use on other models.
section: tasks
order: 26
keywords: white model, pastel, ready look, color, colour, color by, legend, smart view, appearance, property, type, material, fire rating, filter, isolate, theme, values, scheme, color scheme, save colors, reuse, team, json, swatch
---

## What you'll do

See at a glance how a property is spread over the model: which walls are external, which materials are used where, which elements have no fire rating. Every element takes the color of its value, and the legend says what each color means and how many elements have it.

## Steps

1. Open an IFC model.
2. Click the {{ui:Color}} tab on the right.
3. Choose a property in the list. The first ones belong to every element ({{ui:Class}}, {{ui:Type}}, {{ui:Storey}}, {{ui:Material}}, {{ui:Name}}…); the rest come from the model's property sets and quantity sets, under the set's name. The number after each one is how many elements have it.
4. Read the legend: a color, the value and how many elements have it.
5. Click a value to show only those elements. Hold {{key:Mod}} and click to add more values. Press {{key:Shift+H}} to show everything again.
6. Click {{ui:Off}} to go back to the model's own colors.

## What you should see

- Up to seven values each get their own color, the most common value first. More values than that share one gray, listed as **other values**.
- A number with many different values is split into six equal ranges, from light (low) to dark (high).
- Elements without the property are a pale gray, listed as **No value**, so the colored ones stand out.
- The colors change with Paper and Model, and stay while you edit the model.
- A type's property counts for every element of that type; when an element has its own value for the same property, its own value wins.

## Change colors and keep them as a scheme

- Click a value's swatch in the legend to choose another color for it. The model is repainted at once.
- {{ui:Save scheme}} downloads the colors as a small `.json` file named after the property, for example `Class colors.json`.
- On another model, or on a teammate's computer, click {{ui:Open scheme…}} and choose that file. Every value in the scheme gets its color, so the same fire rating or system is the same color in every model.
- A value the scheme does not have is painted gray and listed as "not in the scheme"; values in the scheme that this model does not have stay listed with 0, so you can see the whole scheme.
- A scheme keeps its colors in both themes. Choosing a property in the list starts from the automatic colors again.

## Common mistakes

- **"This model has no … values".** The scheme was saved for a property this model does not have (another property set name, for example). Open a scheme made for this kind of model, or choose a property in the list.

- **A property is missing from the list.** No element with a shape in the model has it. Properties of storeys and spaces themselves are not listed.
- **Everything is the same color.** Every element has the same value, or none: look at the legend's counts.

## Ready looks: White model and Pastel by kind

The top of the Property list holds two ready looks, before the properties.

- **White model.** Every element is one color, white on Paper and a light gray on Model so it stays visible. Tick **Keep glass** (on to start) and windows and curtain walls keep their see-through look; untick it and they turn white too.
- **Pastel by kind.** Soft colors by kind: walls, floors and slabs, roofs, doors, windows, stairs and railings, furniture, structure, services, site and other. The legend lists the kinds with counts; click one to show only those elements, Shift+H brings them back.

Change a color with its swatch and **Save scheme** keeps the look with your colors; **Open scheme…** applies it in another model. An older build refuses such a file with "not a BimCraft color scheme". **Off** brings the model's own colors back.

The look shows in the 3D view, in plan views, in elevations and sections (on screen and on sheets), and in a sheet's PDF. In a plan, the fill of walls, cut elements and symbols that have a fill takes the look's color; outlines, pen weights, text, dimensions, room labels and the selection color stay as they are. A wall drawn with its layers shows the look's one color instead of the layers' own fills (the layer lines stay). Things the plan draws as lines only stay lines. White model in a plan gives white fills with the dark cut outline. Changing a color, the theme, a scheme or **Off** repaints the open plan at once; with **Off** the plan is as before.

In an elevation or section each face you see takes the color of its kind, painted from far to near under the drawing's lines, and the cut keeps its dark outline with the look's one color inside it. Windows with **Keep glass** stay unfilled. A view of more than 40,000 triangles shows no face colors (its cut and lines are drawn as before).

### A look for each view

Under the property list the Color tab has **Look in <view>** for the view in front (a plan, or an elevation or section open in the plan pane; the same chooser is in an elevation's or section's bar). Choose **Same as 3D** (the default: the view follows the 3D look), **Off (model colors)**, **White model** or **Pastel by kind**. A plan can be white while 3D is Pastel. A view's own look uses the standard colors; colors you change in the legend belong to the 3D look.

The look of each view, and the 3D look with the colors you changed, are saved in the model file and come back when you open it. Choosing a look therefore counts as a change to the model (it can be undone, and the model is rebuilt as after any edit). A duplicated view (own copy) takes the look along; a linked copy shows its source's. Sheets and the PDF show each view's look. Under the working style "prints as the screen shows" they print it as shown; under a pen table the fill keeps the look's color and the lines and text go through the table. Plan DXF and DWG export are not changed.

The loads of each room can be colored on a number scale from the Daylight tab: see [Estimate heating and cooling loads](topic:heating-and-cooling-loads). The scale shows on the plan, in 3D and on a sheet.

A view template for a ceiling plan, elevation, section or 3D view keeps the view's look, so every view that follows it is drawn that way (see [Views, view ranges and your own sheets](topic:views-and-sheets)). A color scheme by property is not part of a template.

## Filters: rules that color or hide elements in one view

Under the look chooser the Color tab has **Filters in <view>** for the view in front (the 3D view when no plan, elevation or section is open; an elevation's or section's bar has the same list). A filter is a rule: a property (the same list as Color by property), a test, a value, and what to do: a color, or **Hidden**.

1. Click {{ui:Add a filter}}. Choose the property, the test ({{ui:is}}, {{ui:is not}}, {{ui:contains}}, {{ui:is greater than}}, {{ui:is less than}} or {{ui:has no value}}) and the value. Text tests ignore capitals; greater and less compare numbers.
2. Pick a color, or tick **Hidden** to leave the matching elements out of this view.
3. The rules are checked from the top: the first rule that is on and matches an element decides. Use the arrows to change the order; the check box turns a rule on or off. The small list under the rules says how many elements each rule hits.

A filter belongs to its view: the other views are not changed. It is drawn in plans, ceiling plans, sections, elevations and the 3D view, on a sheet and in the PDF of the plan. **Which color wins:** a filter's color is drawn over the view's own look (**Look in <view>**) and over the session's Color by property or the 3D look; elements no rule matches keep those. A **Hidden** rule takes the element out of the plan, and out of the lines, cut and faces of a section or elevation (what stands behind it is not shown in its place); in the 3D view it is hidden apart from Hide and Isolate, which still work as before.

Each change to the filters is one step in Undo. They are saved in the model file under the view, are kept by Duplicate view, and are ignored by older builds of the app (the elements then show as before).

**Filters and view templates.** In a view's Filters list choose a template and click {{ui:Save filters in template}}: the template keeps the rules. A view that follows that template shows them locked ("These filters come from the view template"); change them in the template. {{ui:Copy once}} on a locked list, or {{ui:Copy once}} when you apply the template, writes the rules into the view as its own. If you delete a template and keep its settings, the views keep the filters. The 3D view takes a template with {{ui:Follow template}}. Filters of a saved 3D view and of the plan PDF written by Export (the plan PDF from Print and the sheets are covered) are not covered yet.

## Status, cost and dates

To color by work status, cost or dates on a chosen day, from a file or from the model, use {{ui:Tools}} › {{ui:Status and cost…}}: see [Status, cost and dates from another system](topic:4d-schedule#status-cost-and-dates-from-another-system).

## Next

- [Mark load-bearing elements and show only the structure](topic:load-bearing-and-structure-view)
- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [Find your way with the model tree](topic:model-tree)

See also [Looks and moods in the 3D view](topic:looks-and-moods): Toon, Sketch, Clay and more, and the light of day, evening and night.
