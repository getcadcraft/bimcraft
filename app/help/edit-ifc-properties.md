---
title: Change IFC properties and save an edited copy
summary: Change an element's name, tag, description or a property value, undo, and download a new IFC file while the original stays as it was.
section: tasks
order: 40
keywords: edit, change, properties, parameters, tag, name, rename, mark, save as, download, undo, copy, ifc, write, property sets, save sets, bring sets, another project
---

## What you'll do

Correct data in an IFC model: rename an element, fix its tag, change a property value. Then save a new IFC file with your changes. The file you opened is never touched.

## Search the properties

A wall from another program can carry hundreds of rows. Type in the search box at the top of the Properties panel and only the rows whose set, name or value hold your words stay. Several words must all match. Capital letters and accents do not matter. The matching letters are marked, the sets with no match are hidden, and a count such as 4 of 212 says how many rows are shown.

- Press Esc, or the clear button, to bring every row back.
- Press Ctrl+F (Cmd+F on a Mac) with the pointer over the panel to jump to the box.
- The text stays while you click from element to element, so you can read the same property on each one. It is not saved in the file.
- A row you find edits as any other row does.

A drawing tool with more than eight settings (Wall, for example) has the same box in its options bar. It narrows the settings and marks their names. This does not search the whole model: use Find or a schedule for that.

## What you can change

| Field | Editable |
|---|---|
| Name, Object type, Tag, Description | Yes |
| Single property values (text, numbers, Yes/No) | Yes |
| Type properties (sets marked "(type)") | Yes, and the change applies to every element of that type |
| Type, GlobalId, Line | No |
| Quantities (lengths, areas, volumes, counts) | No |
| Lists, enumerations and other multi-part values | No |
| Geometry, position, adding or deleting elements | No |

## Steps

1. Open an IFC model and click the element you want to change.
2. In the {{ui:Properties}} panel, click the value you want to change. It turns into a text box. An empty value shows as *empty*.
3. Type the new value.
4. Press {{key:Enter}}, or click somewhere else, to keep it. Press {{key:Esc}} to cancel.
5. Look at the value: it is now bold with a blue bar beside it, which marks an edited value.
6. Look at the {{ui:Changes}} section on the left: the change is listed as *element*: *field*, old value to new value.
7. Repeat for other values or other elements.
8. Click {{ui:Save as IFC}} (it shows how many changes are waiting, for example "Save as IFC (3)"), or press {{key:Mod+S}}.
9. Find "*original name* (edited).ifc" in your downloads folder.

## What you should see

The status line says "Saved *name* (edited).ifc with *n* changes (… bytes). Your original file is unchanged." The {{ui:Changes}} list empties, ready for the next round.

## Property sets of your own

A property set of your own is a named group of fields that you make once, put on many elements and fill in together. It is saved in the IFC file as an ordinary property set, so other programs read it.

1. Choose **Property sets of your own…** from the Tools menu, or click **Edit sets…** in the block at the end of {{ui:Properties}}.
2. Type a set name, for example *Handover*, and click **Add set**. Names that start with `Pset_` or `Qto_` belong to the IFC standard and are refused.
3. With the set chosen, add fields: a name, a kind (text, number, length, yes or no, or a choice with its list) and a start value. A length is typed in the display units and saved in the file's own units.
4. Select the elements (ten doors, for example) and click **Put a set on these**. Each one gets its own copy of the set with the start values. An element that has the set already keeps its values.
5. With the elements still selected, type in a field of the set in {{ui:Properties}}: all of them take the value, and one {{ui:Undo}} takes it back.
6. **Take off** removes the set chosen in the block's list from the selected elements. **Select by set** selects every element that has that set.
7. To put a set on every element of one category (every door, say) or of one type, choose it in the list in the block and click **Put the set on all of these**. It is one undo step.

In the editor you can also add a field (every element that has the set shows it), rename a field or a set (every element follows), remove a field or a set, **split** chosen fields into a new set, and **merge** two sets. To split, type the field names under **Fields to move**, separated by commas, type the new set's name in **Set name** and click **Split into a new set**. To merge, pick the other set under **Merge this set with** and click **Merge into the chosen set**. A merge is refused, with the field named, when a field of the same name has another kind in each set.

Each element keeps its own instance of the set: changing one never changes another element, even when another program shared one set between them. The list of your sets is saved in the file too, so a reopened file still knows which sets are yours. Tags, schedules and Color by property list the fields like any other property.

The spreadsheet round trip ([To a spreadsheet and back](topic:properties-panel)) has a column for each field of your sets, as `Set.Field`: change values there and bring the file back, and the report lists them like other values.

If a model from another program already has a set with the same name as one of yours, it is read as yours: its values show in the block and take part in Select by set and in bulk fills, and the file is only changed when you edit it.

Not built yet: sets on types and formulas in fields. The check in a Studio window waits for the release build.

### Use your sets in another project

In the lab build. Make the sets once, save them to a file and bring them into other projects. The file is BimCraft's own (it ends in `.ccsets.json`): it holds each set's name and its fields, with their kinds, choices and starting values. Lengths are kept in millimetres, so a project in feet shows the same real length. It holds no values from your elements and nothing is added to the IFC file.

- **Save sets to a file…** (in the editor of sets): untick the sets you do not want, then click **Save the file**. Your browser downloads `property-sets.ccsets.json`.
- **Bring sets from a file…**: choose the file. The sets in it are listed. A new one has a tick; a set your project already has by name is marked **Already there**, and you choose **Skip it** (the start choice), **Add the missing fields** or **Replace it**. Then click **Bring in**. One {{ui:Undo}} takes the whole step back.

**Add the missing fields** and **Replace it** also change the elements that have the set: new fields arrive with their start value. **Replace it** removes the fields that are not in the file, with their values on those elements; a choice that is no longer on the list goes back to the start value.

A file that is not a property sets file, one from a newer version, or one with a name that cannot be used is refused and nothing changes. A set with a field whose kind differs from your field of the same name is skipped, and the field is named.

### Shared parameter files

In the lab build. A shared parameter file is a text file, tab separated, that lists parameter groups and parameters so that offices and projects use the same names and ids. BimCraft reads it into property sets of your own and writes it from them.

- **Read a shared parameter file…** (in the editor of sets, or drop the file on that window; also a command of the Tools menu and the command line). The groups and parameters are shown with a tick each. Where a set already has a field of the same name you choose **Keep mine** (the start choice) or **Take the file's**. Then click **Read the ticked parameters**: each group becomes a set and each parameter a field, and one {{ui:Undo}} takes the whole step back. The file may be UTF-16 (the usual) or UTF-8; older files with fewer columns are read too.
- A field keeps the parameter's id, datatype word, category, description and its three flags. TEXT, INTEGER, NUMBER, LENGTH and YESNO become text, number, length and yes or no fields. Every other word (AREA, VOLUME, ANGLE, URL, MATERIAL, CURRENCY and the rest) is a text field here, and the word is kept for writing. Taking the file's field with another kind converts the values on elements where they can be read and puts the start value where they cannot.
- **Write a shared parameter file…**: tick the sets and click **Write the file**. Your browser downloads `shared-parameters.txt` (UTF-16). A field that came from a file keeps its id; a new one gets a random id that is saved in the project, so the next file has the same one. A choice field is written as TEXT without its choices, and values on elements are not written.
- A family can take these parameters ([The family editor](topic:family-editor)), and a schedule column names them like any other property.
- Limits: a file of up to 2 MB, 500 groups and 5000 parameters. A group whose name starts with `Pset_` or `Qto_` cannot become a set of your own, because those names belong to the standard's own sets; it is shown and left out. A file that is not a shared parameter file is refused and nothing changes.

### A worked example: handover data on doors

In the lab build. Make a new building, draw one wall and place ten doors in it (see [Doors and windows](topic:doors-and-windows)). Then:

1. Select one of the doors and click **Edit sets…** in the block at the end of {{ui:Properties}}. Add the set *Handover* with three fields: *Installer* (text), *Warranty years* (number, start value 2) and *Checked* (yes or no). Close the editor.
2. Select all ten doors and click **Put a set on these**.
3. With the ten still selected, type *Ana* in **Installer** and press {{key:Tab}}. All ten have it.
4. Select four of the doors and set **Checked** to **Yes**. Then open the Color tab and choose *Checked* under *Handover*: the four checked doors take one color and the other six another. See [Color by property](topic:color-by-property).

## Many elements at once

To change values on many elements, send them to a spreadsheet and bring the file back, with a report before anything is written (in the lab build, classic style): see [To a spreadsheet and back](topic:properties-panel).

## Kinds of values

- **Text**: anything you type is kept as is. Clearing Name, Object type, Tag or Description removes the value.
- **Numbers**: type a plain number, such as `2.4` or `1200`, in the file's own units. No unit symbols. Anything else shows "Use a number."
- **Whole numbers** (counts, integers): "Use a whole number." if you type a decimal.
- **Yes/No**: the value becomes a menu with Yes and No.

Each value keeps its IFC type, so a number stays a number and other programs read it correctly.

## Undo

1. Click {{ui:Undo}} in the {{ui:Changes}} section, or press {{key:Mod+Z}} while you are not typing in a field.
2. Repeat to undo more. Each undo removes the newest change.

You cannot undo past a save: after saving, the list starts again. The saved file keeps everything.

## Why your edit changes only one element

Exporters save space by sharing data. One property set may be shared by twenty doors, and one value ("Fire rating: 60 min") may be listed in ninety sets. If BimCraft simply changed the shared value, every element that shares it would change too.

So BimCraft copies before it writes:

- If the property set you edit is shared with other elements, your element gets its own copy of the set, and only the copy changes.
- If the value is shared with other sets, your set gets its own copy of the value.

The neighbors keep their old data. This is called *copy-on-write*. It adds a few small entries to the file, which every IFC program reads normally.

**Type properties are the exception on purpose.** A set marked "(type)" belongs to the element's type, and in IFC every element of that type reads it from there. Changing it changes the type, so every element of the type shows the new value. The {{ui:Changes}} list marks such edits with "(type)". See [Change a type property for every element of a type](topic:type-vs-instance).

## Warnings before you lose work

- Opening another file while you have unsaved changes asks "You have *n* unsaved changes to *file*. Discard them?" Click Cancel to keep working, then save.
- Closing or reloading the tab with unsaved changes makes the browser ask whether to leave.

## Common mistakes

- **Typing units.** `2400 mm` is refused. Type `2400`.
- **Changing a type property when you meant one element.** Look for the "(type)" note before you type. If you want one element to differ, change an instance property or its Tag or Name instead.
- **Expecting the original file to change.** Saving always downloads a new file. Replace the original yourself if that is what you want, and keep a copy.
- **Pressing {{key:Mod+S}} with no changes.** BimCraft only saves when there is something to save; otherwise the browser's own "Save page" may open. Close it.
- **Saving twice and expecting two small files.** Each save holds every edit since you opened the model.
- **Expecting edits to go back into a project file.** BimCraft writes IFC only. Bring the edited IFC into your authoring program the way you import any IFC.
