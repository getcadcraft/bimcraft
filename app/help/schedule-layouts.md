---
title: Lay out, save and export a schedule
summary: Group a schedule, give it subtotals and totals, add columns read from a property or worked out by a formula, type or paste into its cells, save it as a set-up in the file, and export it as a spreadsheet workbook (.xlsx), as text to paste into an online sheet, or as CSV. The office standard fills in what a schedule does not state.
section: tasks
order: 21
keywords: filter schedule, is one of, is not one of, list of values, furniture schedule, material, width, thickness, formula column, calculated column, edit schedule, type in schedule, paste into schedule, change marks, schedule layout, group by, subtotal, total, headings, office standard, default policies, set-up, door schedule by floor, fire rating, ironmongery, xlsx, workbook, online sheet, paste, csv, export, spreadsheet, elements, select from schedule, figure
---

## What you'll do

Turn a plain schedule into the one your office issues: grouped by level, type or room, with subtotals and a total, with the columns you need, under its own name. Then send it to a spreadsheet. Every row and every figure still knows the elements it came from.

## Steps

1. Turn {{ui:Draw}} on and open **Schedules** in the left panel. Pick a schedule, for example **Doors**.
2. Above the table, choose **Group by** (a column of the schedule, such as Level or Type, or **No grouping**) and **Totals** (**No totals**, **One total**, or **Subtotals and a total**). **As set** leaves the choice to the saved set-up or to the office standard.
3. To add a column that is read from the elements, type a property or tag name under the table (for example `FireRating`, `Pset_DoorCommon.FireRating` or the name of a tag such as `Ironmongery`) and click **Add column**. BimCraft reads the element's own property sets first, then its type's. When no element has a value yet it says so; the column fills by itself once a value is set.
   **Group by a classification system:** when the project uses a classification system, **Group by** lists one more line for each system, after the columns (for example "Classification: Uniclass"). Choose it and the Doors, Windows, Walls by type and Rooms schedules are grouped by code at once; the setting that shows codes as columns need not be on. Each heading reads the code and its title, with the rows of that code and a subtotal under it; elements with no code come last under "No code". A wall type whose walls carry different codes appears under each code with the count, length and areas of its own walls only, so nothing is counted twice and the grand total is the same as before. The choice is kept in a saved set-up by the system, not by its name. A set-up whose system the project no longer has is shown without that grouping. **No grouping** gives the schedule back as it was.
4. Type a name (for example "Door schedule by floor") and click **Save as a set-up**. The set-up is kept in the building file and joins the Schedules list under its name. It follows every change of the model. **Remove this set-up** takes it out again. Both are one step in Undo.

## List only some rows

Under the heading line, open {{ui:Filter}} and click {{ui:Add a filter}}.

1. Choose the column, for example **Type**.
2. Choose the rule: {{ui:is one of}} lists only the rows whose value is in your list; {{ui:is not one of}} lists all the others.
3. Tick values among those present in the column, or type one in {{ui:Type a value}} and click {{ui:Add value}}. Each value is one entry, so a value with a comma in it stays whole.

Values are compared as the cell shows them, with capitals as written; in a column of numbers, numbers are compared (`900` and `900.0` are the same). A filter with no value does nothing. With two or more filters a row must pass all of them. Groups, subtotals, totals and the count line are of the listed rows, and a line under the schedule says what was filtered. Excel, the clipboard and CSV take the listed rows. To keep the filter with the file and show it on a drawing sheet, save the schedule as a set-up (step 4). A version of BimCraft without filters opens such a set-up and lists every row, and saving the set-up again there drops the filter.

## Columns worked out by a formula

A value that a door, window or wall type works out itself is added as a property column by its name, and a formula here can use it: see [Values a type works out](topic:tags-and-schedules#values-a-type-works-out).

Under the property columns, **Formula columns** adds a column that is worked out for each line, for example the glazed area of each door.

1. Type a column name (for example `Area`) and a formula (for example `width * height`), then click **Add formula**. While you type, the line under the boxes says what is wrong with the formula, if anything.
2. Click **Save as a set-up** to keep the formula columns in the building file. In a saved set-up, adding or removing a formula is saved at once, as one step in Undo. Click a formula in the list to put it back in the boxes and change it; **×** removes it.

A formula can use:

| | |
|---|---|
| Names | the columns of the schedule (the panel lists the names), property columns you have added, and formula columns above this one. A name with spaces goes in square brackets: `[Fire rating]` |
| Arithmetic | `+ - * / ^` and brackets |
| Tests | `= <> < <= > >=`, and `if(test, a, b)`, for example `if(width < 0.8, "narrow", "ok")` |
| Functions | `min`, `max`, `round(x, places)`, `abs` |
| Text | in quotes: `"narrow"` |

**Units are carried through.** A length times a length is an area, an area times a length a volume, a length divided by a length a plain number. You can add, subtract and compare only things of the same kind; otherwise the panel says so, for example "adds a length to an area". The result has to be a number, a length, an area or a volume.

**A plain number next to a length** (`width < 0.8`, `width + 0.05`) is read in the unit the panel names when you write the formula: millimetres, centimetres, metres, inches or feet. That unit is kept with the formula, so it works out the same if you later show the model in other units. You can also write the unit: `800 * mm`, `3 * ft`, `2 * inch`.

Lengths, areas, volumes and counts are added up in subtotals and totals. Formula columns go into the CSV, the Excel workbook (as numbers) and onto drawing sheets: a saved set-up with formula columns is listed with the schedules in the sheet editor. A cell that cannot be worked out says why in short: `units?`, `÷0`, `not a number` or `error`.

## Type in the schedule

Where a line stands for one element, some cells can be typed in, and the change is the same as in Properties: the same checks, one step in Undo.

| Cell | In |
|---|---|
| Mark | Doors, Windows |
| Width, Height; Sill for windows | Doors, Windows |
| Name and number | Rooms |
| A property column | any schedule, on a line for one element |

- Double-click a cell, or move to it and press **F2** or **Enter**. **Enter** saves, **Esc** leaves it as it was, **Tab** and **Shift+Tab** go to the next cell that can be typed in. The arrow keys move between cells when you are not typing.
- Lengths are typed in the units the model is shown in.
- A property value that comes from the element's type is marked in the cell's tooltip: typing there gives this element its own value and leaves the type alone. A property no element has yet is written to the standard set where there is one (`FireRating` of a door goes to `Pset_DoorCommon`), else to `CadCraft_Properties`.
- **Paste:** copy cells in a spreadsheet, click the first cell to fill and press Ctrl+V (⌘V). The cells fill downwards and to the right, only where typing is allowed; the whole paste is one step in Undo, and a message says how many cells changed and why any were skipped.
- A cell that cannot be typed in says why in its tooltip: a subtotal or a line for several elements, a figure worked out from the model, or something that is changed in Properties (such as the type).

## Materials and sizes

The {{ui:Material}} and size cells of a schedule can be typed in too. They are written the same way as in Find's table ([Work on what you found as a table](topic:find#work-on-what-you-found-as-a-table)), so the plan, the 3D view, the schedules and the table always agree.

| Schedule | Typed here |
|---|---|
| Doors, Windows | Material; Width, Height and Sill as above |
| Walls by type | Thickness, Material |
| Floors | Thickness, Material |
| Columns, Beams | Material, Width, Depth |
| Furniture | Width, Depth, Height, Material |

- A line that stands for several elements (walls by type, columns, beams, furniture) changes all of them. BimCraft first says how many and asks.
- A material or size that belongs to a type can be shared by elements the line does not stand for, also ones the schedule does not show. BimCraft says how many, and offers to change every element of the type or only the ones on the line.
- A gray cell cannot be typed in; point at it to see why, for example a wall made of layers (change the layers in its type), a steel section, or a column's height (it follows its levels).
- On Columns and Beams, a typed material renames the element's material. Weight and volume are still worked out from the structural section.
- One {{ui:Undo}} takes back a typed cell or a paste. A copy of a schedule on a sheet is not typed in: it follows the schedule.

## The furniture schedule

Pick **Furniture** in the Schedules list. It lists the placed furniture and casework, one line for each name, type, level, width, depth, height and material that are the same, with a **Count**. Furniture from a library item or from a model made in another program is listed too; its sizes are those of the smallest rectangle round it in plan and its height, and cannot be typed in. The schedule is placed on sheets and exported like the others.

## Click a figure to select what it came from

Click any row, or any single figure, to select the elements behind it in the plan and in 3D:

- a row selects the elements of that row;
- a subtotal or a total selects everything it adds up, a group heading its group;
- a figure with elements of its own selects those: the **Deductions** of a wall type select its doors and windows, the wall area of a room its walls.

The same works in a document made from the model: in the preview, click a figure of a schedule.

## Export

- **Download Excel** saves an .xlsx workbook. Lengths, areas, volumes and counts are real numbers in the unit the column shows (feet and inches stay text). A second sheet, **Elements**, lists for each line the GlobalIds of the elements behind it.
- **Copy for Google Sheets** puts the schedule on your clipboard as tab-separated text. In a Google Sheet, click cell A1 and paste. **Open a new Google Sheet** opens `sheets.new`, Google's own address for an empty sheet, in your own Google account. BimCraft does not sign in to Google and sends nothing there: the paste is yours.
- **Download CSV** saves the table as it is laid out on screen.

## The office standard

An office can say once how its schedules are laid out. Switch on the **Default Policies** add-on ([Default Policies](topic:default-policies)) and set, in **Settings › Global › Default Policies › Schedule layout (the office standard)**:

| Policy | What it does |
|---|---|
| Group schedules by | Level, Type, Room or no grouping, for every schedule that has such a column |
| Totals in schedules | No totals, one total at the end, or a subtotal under each group and a total |
| Schedule title | A pattern, for example `{project}: {schedule}` |
| Column headings | As written, IN CAPITALS or With Capitals |

The standard applies to every schedule, whoever sets it up: the plain schedules in the panel, a saved set-up, a schedule an assistant sets up, the exports and the schedules in a document. A set-up that states its own grouping, totals or title keeps them; the standard fills in the rest. The panel says which parts the office standard set. The policies travel in the Default Policies file with the others.

## Good to know

- A set-up names its source schedule and its columns; it holds no numbers. The numbers are read from the model each time.
- Lists that are not rows of elements (the wall assemblies and the material legend) have no layout and no export here.
- An assistant can do all of this for you: see [Let an AI assistant work with your model](topic:assistants).

Curtains and blinds, with the rod, fabric widths, tape, hooks and blind sizes for each window, are a schedule too: see [Curtains and blinds for each window](topic:curtains-and-blinds).
