---
title: Documents from the model
summary: Write a specification or a description once as a template, with fields for quantities, properties and tags and calculation blocks with units, and fill it from the open IFC as a PDF, a Word document or an OpenDocument text file.
section: tasks
order: 35
keywords: calculation, calculations, calc block, formula, units, mathcad, document, documents, specification, spec, description, template, markdown, report, word, docx, opendocument, odt, open document, libreoffice, pdf, quantities, schedule, trade, door schedule, finishes, documentcad
---

## What you'll do

A template is a text in Markdown with fields in double braces. BimCraft fills the fields from the open model (counts, quantities by type, properties, your [tags](topic:tags-and-schedules)) and saves the result as a PDF, a Word document (.docx), an OpenDocument text file (.odt) or Markdown.

## Steps

1. Open an IFC model.
2. In the left panel, under {{ui:Quantities}}, open {{ui:Documents from the model}}.
3. Pick a template: {{ui:Doors and hardware}}, {{ui:Walls, linings and finishes}} or {{ui:Calculation example}}, or {{ui:Load a template (.md)…}} for your own.
4. If the template reads tags the model does not define yet, click {{ui:Add this template’s tags}}, then tag elements under {{ui:Tags}}.
5. Change the text as you like and click {{ui:Show the document}}.
6. Click {{ui:PDF}}, {{ui:Word (.docx)}} or {{ui:OpenDocument (.odt)}}. {{ui:Paper}} (A4 or Letter) sets the page of the PDF and of the .odt; the Word file is always A4. The .docx and .odt files open in a word processor, where you can go on editing them.

## What you should see

- The filled document under the buttons, with its tables.
- A list of warnings when a field cannot be read (a tag that is not defined, a property the model does not have, a block that is never closed); such a field prints as `[?…]`.
- PDF pages with the document's title and "Page 1 of 3" at the foot of each page; long tables carry over with their header row.

## Fields

| Field | Gives |
|---|---|
| `{{project}}`, `{{project description}}`, `{{file}}`, `{{date}}` | the project's name and description, the file's name, today |
| `{{count IfcDoor}}` | how many doors |
| `{{sum IfcWall NetSideArea}}` | a total, with its unit |
| `{{calc [sum IfcWall NetSideArea] * 1.1 round 1 unit m²}}` | arithmetic (`+ - * /` and brackets) over terms in square brackets: `[sum …]`, `[count …]`, and inside an each `[qty Width]`. `round n` sets the decimals, `unit` adds a unit. Something it cannot read, or a division by zero, prints `[?…]` and warns |
| `{{qty IfcWall NetSideArea by Type}}` | a table: one row per type with its count and total, and a total row |
| `{{table IfcDoor cols Mark, Type, Width, tag:Fire rating}}` | a table, one row per element |
| `{{tag Finish}}` | in a loop, the element's value; elsewhere every value used (Oak, Paint) |
| `{{tags}}` | the tag definitions as a table |
| `{{#each IfcDoor}} … {{else}} … {{/each}}` | the text once per element; the part after `{{else}}` when there are none |
| `{{#group IfcWall by Type}} … {{/group}}` | the text once per type, with `{{value}}`, `{{count}}`, `{{sum Length}}` and a plain `{{#each}}` inside |

Inside `{{#each}}`: `{{name}}`, `{{type}}`, `{{storey}}`, `{{class}}`, `{{material}}`, `{{mark}}` (the IFC Tag), `{{guid}}`, `{{n}}` (1, 2, 3 …), `{{prop Pset_DoorCommon.FireRating}}`, `{{qty Width}}` (the element's own, with its unit).

A class may be several (`IfcDoor|IfcWindow`) or every element (`*`). Narrow any of them with `where`: `{{#each IfcDoor where Fire rating >= 60}}`, `{{count IfcWall where Wall finish hasnot}}`. The tests are `=`, `!=`, `~` (contains), `>`, `<`, `>=`, `<=`, `has` and `hasnot`; join several with `and`; put a value with spaces in "quotes". `sort Name` orders a loop.

## Calculations in a document

A calculation block works out figures, with units, from the model and from numbers you type, and prints them as a table in the document, the PDF and the Word file. It uses the same engine as the {{ui:Calculations}} panel, so the units and the functions are the same.

```
{{#calc Paint estimate}}
# a line starting with # is a note
wall_area = [sum IfcWall NetSideArea]
coats = 2
coverage = 10 m^2/L
litres = wall_area * coats / coverage to L
tins = ceil(litres / 5 L)
{{/calc}}
```

- Each line is a **name**, an equals sign and a **formula**. A formula can use the names above it, numbers with units (`6 m`, `10 m^2/L`, `5 kN/m`), `+ - * / ^`, brackets, `to` to show the answer in another unit, and functions such as `sqrt`, `min`, `max`, `round`, `ceil`, `floor`, `if`.
- **Terms in square brackets read the model**: `[count IfcDoor]`, `[sum IfcWall NetSideArea]`, with `where` as anywhere (`[count IfcDoor where Fire rating >= 60]`), and inside an `{{#each}}` the element's own `[qty Width]`. A quantity comes in with the unit the file uses. A `{{count IfcDoor}}` or `{{sum …}}` field inside the block is filled first and works too.
- The table has the name, the formula as you wrote it and the result with its unit. Adding meters to kilonewtons, a name that does not exist or a quantity the model does not have prints `[?…]` in that row and appears in the warnings; the other rows still work.
- The title after `{{#calc` is optional and is printed above the table. A block never changes the model.

The template {{ui:Calculation example}} has a paint estimate, door hardware and a per-door block you can change.

Not built yet: reading the rows of your saved {{ui:Calculations}} sheets from a document, a total across the per-element rows of an each, and charts of the results.

## The same document in several languages

Write the template once, keep its titles and standing texts in a **text pack**, and get the document in each language of the pack.

1. Pick {{ui:Room data sheet, two languages}}, or your own template, then {{ui:Load a text pack (.json)…}} under the template buttons.
2. Choose the {{ui:Language}}: one of the pack's languages, or {{ui:All languages}}. All languages makes one PDF or Word file with each language starting on a new page, in the order of the pack; a Markdown file has the parts one after the other under the language's name.
3. The list under the preview names each text that has no translation; its place in the document shows `[?text name]`.

A text pack is a JSON file:

```
{
  "format": "cadcraft-text-pack",
  "version": 1,
  "name": "Door sheet",
  "languages": ["en", "es"],
  "texts": {
    "title": { "en": "Door schedule", "es": "Lista de puertas" },
    "note":  { "en": "Check **on site**.", "es": "Comprobar **en obra**." }
  }
}
```

- In the template, `{{text title}}` prints the text called `title` in the chosen language. A name has letters, digits, dot, dash or underscore. A pack holds at most 2,000 names and 400,000 characters.
- A text is Markdown, so it can hold **bold**; a blank line in it starts a new paragraph. Braces inside a text are printed as they are: a text cannot hold fields.
- When a language is chosen, `{{date}}` and the numbers of the fields are written the way of that language (for Spanish, a decimal comma).
- **Not translated:** the field words, what comes from the model (names, types, tags), the headings and totals that `{{table}}`, `{{qty … by …}}`, `{{schedule …}}` and `{{specification}}` print, calculation blocks, and the page number at the foot of a PDF. Where you want translated headings, write the table yourself with `{{text …}}` in its header row and `{{#each}}` for its rows.
- The Spanish of the example pack is a sample: have it reviewed before you use it.
- {{ui:Keep in this browser}} keeps the loaded pack with the template; pick that template again and the pack comes with it. {{ui:Download the text pack}} gives the file back, and {{ui:Remove}} stops using it.
- Packs are not part of the Library's document templates: {{ui:From the Library…}} brings text only.
- A PDF uses the standard PDF fonts (Western European letters); for other scripts save a Word file.

## Schedules and the specification in a document

`{{schedule doors}}` prints a model schedule as a table, in your office layout: `doors`, `windows`, `walls`, `rooms`, `floors`, `roomfinishes`, `wallfinishes`, `zonefinishes`, `finishtotals`, `layers`, or the name of a set-up you saved in Schedules. `{{specification}}` prints the project's specification. The templates **Working drawing schedules** and **Specification** use them. In the preview, click a figure of such a schedule to select the elements it came from. See [Lay out, save and export a schedule](topic:schedule-layouts) and [Write the specification from the model](topic:specification).

## Good to know

- A field names a built-in (Name, Type, Storey, Class, Material, Mark), a tag (`tag:Fire rating`, or its name), a property (`Pset_WallCommon.FireRating`) or just a property's name (`NetSideArea`, `Width`): a bare name reads each element's own set, quantity sets first, so `Width` on a door is the door's width, not a wall's thickness. Inside `where`, a bare name reads the set most of the chosen elements have.
- Quantities are what the file's quantity sets say (BimCraft writes them for what it draws); units come from the file's unit settings.
- The field words (`count`, `sum`, `qty`, `by`, `cols`, `where`, `each`, `group`, `text` …) stay in English in every language. The example templates are written in English; {{ui:Room data sheet, two languages}} takes its titles and standing texts from a text pack, and you can write a document in your own language the same way.
- Text from the model never becomes formatting: a name with a `*` or `|` in it prints as it is.
- Keep a template you changed with {{ui:Keep in this browser}} (only this browser has it) or {{ui:Download the template}}.
- PDF text uses the standard PDF fonts: a character outside Western European text prints as "?" and the status line says how many.
- Templates per trade live in the Library (kind Document template). In Documents from the model, choose From the Library…, pick one, and its text and the tags it reads come in; edit it as you like. Publishing your own template to the Library is the same upload as any other item.
