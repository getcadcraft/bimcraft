---
title: Check a model against a client's IDS, or write one
summary: Load the .ids file you were given and see every element that does not meet it in Problems, before you deliver the IFC.
section: tasks
order: 33
keywords: ids, write ids, new ids, edit requirements, save .ids, information delivery specification, buildingsmart, requirements, delivery, check, validation, qa, eir, bep, property, classification, material, procurement
---

## What you'll do

An IDS (Information Delivery Specification, a buildingSMART standard) is the list of what an IFC must contain: which classes, which properties with which values, classifications, materials, where things belong. Clients and public procurement send one with the job. BimCraft checks the open IFC model against it and lists every element that falls short.

## Steps

1. Open an IFC model.
2. Open {{ui:Check against an IDS}} in the left panel, under {{ui:Model checks}}, or choose {{ui:Check against IDS…}} from the menu of your menu style.
3. Click {{ui:Load an .ids file…}} and pick the file. Nothing is uploaded.
4. Read the result: each specification with {{ui:Pass}} or {{ui:Fail}} and how many elements it applies to.
5. Under each specification, the objects it applies to are listed, failed ones first. Click one to pick it in the model and zoom to it. A failed object shows the requirement it misses and what was found.
6. Or open Problems ({{key:Ctrl+Shift+M}}) and click a failure.

## Filter the results

Four filters above the list work together. They change what is listed, never the check.

- {{ui:Specification}}: all of them or one.
- {{ui:Result}}: all, {{ui:Failed}} or {{ui:Passed}}.
- {{ui:Requirement}}: class, attribute, property, classification, material or part of. A failed object stays when the requirement it failed is of that kind; a passed one when its specification asks for that kind.
- {{ui:Find}}: part of a name, class, GlobalId or requirement.

The counts follow the filters. A long list is shown a page at a time ({{ui:Show more}}). The check keeps the first 20,000 failing objects of a specification; if there are more, the panel says how many are not listed.

## See it in the model

Click {{ui:Color in model}}. Objects that fail any specification turn red, objects that pass turn green, all others grey, in 3D and in the plan. Failing wins over passing. With a filter on, only the listed objects keep their color. A key under the button gives the counts. Objects without a shape of their own (types, materials, some assemblies) are listed but not painted.

{{ui:Clear colors}} puts back what was there before; the colors also come off when you stop checking or close the panel. They are for looking only: they are not saved with the model. They are not applied while {{ui:Color by}}, Compare or 4D colors the model. An issue you write by hand while they are on may take them into its view; {{ui:Make issues}} takes them off while it works.

## Save a report

Next to {{ui:Save report}}, click {{ui:HTML}}, {{ui:XLSX}} or {{ui:PDF}}. All three carry the model's name, the IDS and its details, the date, the summary, a table of the specifications and the failing objects of each. Passed objects are counted, not listed.

- HTML is one file that opens in any browser and prints.
- XLSX has the sheets Summary, Specifications and Failures (one row for each requirement an object misses).
- PDF lists up to 20,000 rows per specification and says if more are in the XLSX.

The filters in force are applied and named at the top. Tick {{ui:Save everything (ignore the filters)}} for the whole result. An assistant can save the same report with its IDS check if you allow it to export.

## Worked example: find the doors with no fire rating

This uses the sample house, so you can repeat it exactly. You end with the failing doors marked in the model and a report to send.

1. On the start screen, click {{ui:Try a sample file}}.
2. Open the {{ui:Model}} tab on the left, open {{ui:Check against an IDS}} under {{ui:Model checks}}, and click {{ui:New IDS}}. Type a {{ui:Title}}.
3. Add two specifications. The first: {{ui:Name}} "Walls have a name", {{ui:Class}} IFCWALL, and under {{ui:What they must have}} an {{ui:attribute}} line with Name as the {{ui:Attribute}}. The second: "Doors have a fire rating", {{ui:Class}} IFCDOOR, and a {{ui:property}} line with Pset_DoorCommon and FireRating. Click {{ui:Use for this model}}, then close the window. The walls specification passes with 13 walls; the doors one fails with 7 doors.
4. Set {{ui:Result}} to {{ui:Failed}}. Only the seven doors stay in the list, each with the property it misses. Click one to pick it and zoom to it.
5. Set {{ui:Result}} back to all and click {{ui:Color in model}}. The seven doors are red, the 13 walls green and everything else grey.
6. Set {{ui:Result}} to {{ui:Failed}} again, then click {{ui:PDF}}, {{ui:XLSX}} or {{ui:HTML}} next to {{ui:Save report}}. Only the doors keep their color, and the report names the filter.

## Write your own IDS

Under {{ui:Check against an IDS}}, {{ui:New IDS}} opens an empty form, and {{ui:Edit}} opens the IDS you loaded. The window can stay open while you work with Problems and the model.

Worked example: every door must have a fire rating from a list of values.

1. Open a model, then click {{ui:New IDS}}. Type a {{ui:Title}}.
2. Under {{ui:Specifications}} click {{ui:Add}}. Give it the {{ui:Name}} "Doors have a fire rating".
3. Under {{ui:Which elements}}, in {{ui:Class}}, type IFCDOOR.
4. Under {{ui:What they must have}}, choose {{ui:property}} and click {{ui:Add line}}. Type Pset_DoorCommon as the {{ui:Property set}} and FireRating as the {{ui:Property}}. Leave the {{ui:Data type}} IFCLABEL.
5. In {{ui:Value}} choose {{ui:one of}} and type the values, one per line: 30 and 60.
6. Read the line under the name: how many doors apply, pass and fail. The failing doors are listed there and in Problems. The check runs again after every change.
7. Click {{ui:Save as .ids}} to send the file, or {{ui:Use for this model}} to keep it with the model as {{ui:Load an .ids file…}} does (one step you can undo).

A line can ask for a class and predefined type, an attribute, a property, a classification, a material, or what the element is part of. A value can be {{ui:any value}}, {{ui:exactly}} one, {{ui:one of}} a list, a {{ui:pattern}} or a number range ({{ui:between}}). A requirement can be {{ui:required}}, {{ui:optional}} or {{ui:prohibited}}. Numbers are in SI units, so a length is in meters. A pattern or a list checks text the way the IDS standard says: case counts.

- Until you save or use it, the draft is kept in this browser, so a reload does not lose it. Nothing is written into the IFC before {{ui:Use for this model}}.
- The file is written as IDS 1.0, also when the file you opened was an older draft version (0.9). Comments and the layout of the original file are not kept, and lines are saved in the order the standard asks.
- Not there: editing the link ({{ui:uri}}) of a line, the milestone and copyright fields, a length limit on a text value (one already in a file is kept), and a picker for property names.

## Turn failures into issues

Click {{ui:Make issues}} under the result to write one issue for each failing specification into the {{ui:Issues}} tab, with all its failing elements (the filters do not narrow it) and a view of them, ready to assign and save as BCF. Running it again updates the same issues. See [Issues and BCF files](topic:issues-bcf#make-issues-from-a-check).

## What you should see

- One warning per element and requirement it misses, with the specification's name, what the IDS asks for and what the element has.
- A required specification that nothing in the model matches is one warning of its own.
- The check report (in Problems) starts with the IDS: its title, version, author and each specification's applicable, passed and failed counts.

## Good to know

- The IFC keeps only a reference to the IDS (its name, title, version and a hash), not the IDS itself: a client's IDS may be confidential, and the IFC goes to other people. The IDS stays in this browser beside the model, so when you open the saved IFC here again it is checked again. Loading or forgetting the IDS is one step you can undo.
- Opened on another computer or in another browser, Problems shows a note that the IDS was not found: load it again to re-check.
- To send the IDS along with the IFC, turn on {{ui:Keep the IDS inside the IFC}} in Settings, on the BimCraft tab, before you load it.
- Every edit, undo and redo is checked again a moment later.
- Values are compared the IDS way: text exactly (case counts), numbers in SI units with a small tolerance (lengths in meters, so a model in millimeters is converted first).
- A specification written for another IFC version (say IFC2X3 when the model is IFC4) is still checked; the result says so.
- If the IDS file has faults an IDS audit would flag, the dialog lists them; the specifications they are in fail.
- You can accept a failure with a reason, like any problem. It stays accepted while the element's values stay the same.

- Patterns in the IDS are read as the whole value. A `^` at the start and a `$` at the end are taken as "the whole value" too, as most IDS files mean them.

## Next

- [Check a model for common problems](topic:model-checks)
- [Change a wall or door](topic:change-a-wall-or-door)
