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

These looks paint the 3D view. Plans, sections, elevations, sheets and the PDF do not take them yet, and the look is not kept per view or in the saved file yet.

## Next

- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [Find your way with the model tree](topic:model-tree)
