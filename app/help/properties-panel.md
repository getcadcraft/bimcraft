---
title: Properties panel fields
summary: What every field in the Properties panel and the File, Drawing and Folder panels means, and which ones you can change.
section: reference
order: 30
keywords: properties, fields, attributes, globalid, guid, copy, copy value, copy all, csv, clipboard, spreadsheet, xlsx, export properties, import properties, bulk edit, serial number, tag, object type, line, express id, property set, pset, quantities, schema, file panel
---

## An IFC element

The top of the {{ui:Properties}} panel shows the element's kind without the "Ifc" prefix (for example "Door", "WallStandardCase", "FurnishingElement") and its name, or "Unnamed".

| Field | Meaning | Editable |
|---|---|---|
| Name | The element's name, often the family and type name from the exporter | Yes |
| Type | The name of the element's type, when it has one | No |
| Object type | A free-text type description some exporters fill | Yes |
| Tag | The element's tag or mark; many exporters write the element ID here | Yes |
| Description | Free text | Yes |
| GlobalId | The element's permanent 22-character IFC identifier, the same in every export of the same element | No |
| Line | The element's line number (`#1234`) in this IFC file. It changes between exports | No |

Below come the **property sets**, sorted by name:

- Each set opens and closes when you click its name. The first three are open.
- A set marked "(type)" belongs to the element's type: "Type property: a change here applies to every element of this type."
- Quantity sets (lengths, areas, volumes, counts, weights) are read-only.
- Lists and enumerated values are shown, read-only.
- Yes/No values show as **Yes** or **No**.
- Numbers are rounded to four decimals for display. Lengths (a length property or a quantity's length) show in the {{ui:Units}} chosen on the toolbar, with the unit beside them, and you can type a new one in that unit or with another unit mark (2.4 m, 8'-0"): BimCraft writes the file's own number back. Other numbers show as the file has them.
- An empty value shows as *empty*. An edited value is bold with a blue bar beside it.

## The element number

Every element has a short number, six digits from 100001 up, to say over the phone and to find again. It shows at the top of {{ui:Properties}} as **Element number**, with the copy button beside it.

- The number is given once and never changes: moving, renaming or editing an element keeps it. A copy gets a new number, a deleted number is never handed out again, and Undo of a delete brings the element back with its number.
- It is kept in the IFC file in a property set of its own, `CadCraft_ElementNumber` (the project's counter is in `CadCraft_ElementNumbers`), so it is saved with the model. It is not the Mark (the IFC Tag) and it is read only: type over it and the next change numbers the element again.
- To find an element, open **Find**, type the number (with or without `#`, for example `#100001`) in the Element number box and press Enter: the element is selected and Properties shows it. The change list and issues show the number beside the element's name.
- Tags and schedules can use it as a field: tick **Element number** in a tag schedule, and the walls schedule has an Element number column. The spreadsheet export has it as the column `CadCraft_ElementNumber.Number`, read only when the file comes back.
- A model made by another program is numbered when you open it. Opening alone does not mark the file changed: the numbers are saved with your next save.
- A linked model keeps its own numbers, so two linked models can show the same number.

## Property sets of your own

At the end of {{ui:Properties}} there is a block **Property sets of your own**. With one or more elements selected it has **Put a set on these**, **Take off**, **Select by set** and **Edit sets…**, and a list of categories and types with **Put the set on all of these**; a field of a set the elements carry is a box you type in, and with several elements selected one edit fills all of them in one undo step. A box that says *(different)* means the elements differ. The full steps are in [Property sets of your own](topic:edit-ifc-properties). The editor of sets also reads and writes a shared parameter text file.

## Copy a value

Every value in {{ui:Properties}} has a small copy button beside it: click it to put that value on the clipboard exactly as shown, for example a GlobalId, a serial number or any property set value. Copying never starts an edit.

At the top, {{ui:Copy all}} copies every value of the element as text, set by set, and {{ui:Copy as CSV}} copies them as rows of group, property and value to paste into a spreadsheet; empty values are kept so every field has a row. This works the same for an element of another open model; when more than one model is open, the CSV starts with a Model column naming its file.

## To a spreadsheet and back

Fill in fire ratings, marks or supplier names for many elements in a spreadsheet, then bring the file back. This is in the lab build, and works on an IFC model or a building you drew.

The two buttons are in BimCraft's classic style. The PRO-cad1 Ribbon style does not show them: to use them, open {{ui:Settings}}, choose the {{ui:Global}} tab, and under {{ui:Interface style}} click {{ui:Pick a style}} and take the first choice, the classic style (help topic: Pick an interface style). Finish any running command first. You can switch back the same way afterwards.

1. Pick the elements (four doors, say) and click {{ui:Properties to spreadsheet}} at the top of {{ui:Properties}}. With nothing picked, choose a kind from the list, such as Doors or Rooms.
2. Choose {{ui:Excel workbook (.xlsx)}} or {{ui:CSV file (.csv)}} and click {{ui:Download}}.
3. In the file, each element is one row: GlobalId, Kind, Name, Mark, Type, Storey, then one column for each property, headed `Set.Property`, for example `Pset_DoorCommon.FireRating`. The second row says what each column takes: `text`, `number`, `yes-no` or `read only`.
4. Change cells and save the file. Keep the GlobalId column: it is the only way a row finds its element. Columns and rows may be moved or deleted.
5. Click {{ui:Properties from spreadsheet}} and pick the file. A report counts what will change, what is the same and what is skipped, lists every change as now and becomes, and groups the skipped cells by reason. {{ui:Save report}} keeps it as a CSV file.
6. Click {{ui:Apply}}. The changed elements are selected, and one {{ui:Undo}} takes every value back.

What the import does:

- Name, Mark and single property values can change. GlobalId, Kind, Type, Storey, quantities, lists and the building tools' own `CadCraft_` sets cannot; `CadCraft_Tags` can, within each tag's rules.
- An empty cell never deletes a value.
- A property the element does not have yet is added to the set the column names. A column of your own such as `Hardware.Set` makes a set called Hardware. A column heading with no dot is skipped.
- A value the element takes from its type is written to the element itself, so the other elements of that type keep theirs.
- Doors, windows, walls and slabs always get `FireRating` and `AcousticRating` columns, ready to fill.
- Numbers are the file's own numbers (lengths in the file's length unit), not the units shown on screen. Yes/no cells take TRUE, FALSE, yes, no, 1 or 0.
- A spreadsheet program may turn `007` into 7 or `1/2` into a date. Format those columns as text before you type. BimCraft writes a text property exactly as the cell reads, without spaces at either end.
- At most 400 property columns and 20000 elements are written; the dialog names any columns left out. The report on screen shows the first 500 changes and counts the rest; the saved report has them all.
- Text longer than 255 characters is skipped for Name, Mark and ordinary text properties.
- Rows do not make new elements, nothing here changes shapes or positions, and there is no live link to the file: bring it back each time.

For example, with four doors marked D1 to D4: send them out, type `EI30` in the `Pset_DoorCommon.FireRating` cells of D1 and D2, change the Mark cell of D4 to `D-04`, save, and bring the file back. The report counts 3 changes; {{ui:Apply}} writes them, and one {{ui:Undo}} takes all three back.

## Status, cost and dates from a file

Elements given values from a status file carry them under `CadCraft_WorkStatus` (Status, Cost, Start, Finish, Source, ReadOn): see [Status, cost and dates from another system](topic:4d-schedule#status-cost-and-dates-from-another-system).

## Level and material

Under the name of any pick, Properties has a **Level and material** block. It works on every element you have picked, one or many.

- **Level**: choose a level and **Move**. **Keep height** leaves each element where it is in the building, and its offset from the new level changes; **Keep offset** keeps its offset from its level, so it moves up or down with the level. Walls (their doors and windows go with them), columns, beams, drawn floors, placed items, railings and roof planes can move. Stairs and ramps stand on their level's floor, so they take **Keep offset** only. A door or window picked alone, a pinned element, an element already on that level or one that cannot move is left as it is, and the status line names the reason. One {{ui:Undo}} takes the whole move back; GlobalIds stay.
- **Material**: choose a material of the project and **Set**. The element gets that one material and its colour. Elements whose material is made of layers by their type (walls, typed floors) are skipped: change their type.

The same changes are open to a connected assistant for many elements at once; see Assistants.

## The File panel (IFC)

| Field | Meaning |
|---|---|
| File, Size | The file you opened |
| Schema | The IFC version, such as IFC2X3 or IFC4 |
| Project | The project's name and long name |
| Phase | The project phase, if the exporter wrote one |
| Exported from | The exporting program, from the file header |
| Author | The author in the file header |
| Exported | The date and time in the file header |
| Elements | How many elements with a shape were drawn |
| Triangles | How many triangles their shapes make; a measure of how heavy the model is |

## The File panel (project and family files)

| Field | Meaning |
|---|---|
| Kind | Project, Project template, Family or Family template |
| Saved in | The release that last saved the file |
| Build | The exact build of that release |
| Read | How much of the file BimCraft read, out of its size |

## The Drawing panel (DWG and DXF)

| Field | Meaning |
|---|---|
| Format | The release the drawing was saved as, with its format code, such as AC1032 |
| Units | The drawing's insertion units, when set |
| Entities | How many objects were read |
| Layers | How many layers |
| Sheets | How many sheets (layouts), or None |
| Linked drawings | How many of its linked drawings were found and loaded |
| Equipment | How many tagged equipment items are on sheets |

## The Folder panel

| Field | Meaning |
|---|---|
| Folder, Files, Size | The folder you opened, how many files it holds and their total size |
| Models | Project and family files, each with its backups counted once |
| CAD drawings, IFC models | How many of each |
| Problems | How many model copies are incomplete or unreadable, or None |
