---
title: Write an add-on for BimCraft
summary: For add-on authors - where the add-on API is described, the calls BimCraft gives an add-on (the model, edits, pipes and ducts, equipment, fixtures, electrical devices, line sets, assistant tools), developer mode for unsigned add-ons, and how a person allows an add-on's assistant tools.
section: reference
order: 38
keywords: add-on, addon, api, developer, developer mode, unsigned, signed, sdk, plugin, extension, equipment, fixtures, devices, line set, mep, tools, assistant tools, grant, permission, revoke, host imports, stable api, 1.6
---

## Where to read

- **The add-on guide and template**: the folder, `addon.json`, testing, packing, review and signing are in the public guide at `https://github.com/getcadcraft/addons` (`docs/GUIDE.md`), with a small working add-on to copy.
- **BimCraft's own calls**: this topic, and the comment at the top of `addons/bimcraft-api.js` and `addons/bimcraft-api-more.js` in BimCraft's code (`https://github.com/getcadcraft/bimcraft`, folder `app/`).
- Comments in the code sometimes name CadCraft's design notes (for example "ADDONS-SPEC § 5.7"). Those notes are internal and not published; everything an author needs is in the guide, the headers and this topic.

## Use the API, not the app's modules

Everything below is on the `api` object your add-on's `activate(api)` gets. Ask for the version you need in `addon.json` (`"api": "1.6"` for the calls marked 1.6; the analysis calls are 1.7; `app` is 1.8). Importing BimCraft's own modules (a `host:` import or a path into the app) is not part of the API: those modules change from version to version.

| Area | Calls | Since |
|---|---|---|
| The open model | `model.current`, `properties`, `selection`, `select`, `frame`, `onChange`, `read(fn)`, `write(label, fn)`, `levels`, `rooms`, `roomPlans`, `walls`, `triangles` | 1.0 to 1.5 |
| Names and properties | `edit.setAttribute`, `edit.setProperty` | 1.0 |
| Pipes and ducts | `mep.runs`, `ports`, `placeRun`, `setRunSizes`, `setRunInstruments`, `spools`, `equipment`, `addPorts` | 1.1 to 1.5 |
| Equipment | `mep.equipmentKinds()`, `mep.placeEquipment({ storey, kind, values, x, y, z, rot, tag })`, `mep.changeEquipment(guid, changes)`, `mep.removeEquipment([guid])` | 1.6 |
| Refrigerant line sets | `mep.lineSetFor(kW)`, `mep.placeLineSet(guidA, guidB)`: the liquid and gas runs between two split or VRF units or refnet joints on one level, fixed to their ports | 1.6 |
| Plumbing fixtures | `fixtures.kinds()`, `fixtures.families()`, `fixtures.list()`, `fixtures.place({ storey, family, values, x, y, rot })` | 1.6 |
| Electrical devices | `elec.kinds()`, `elec.devices()`, `elec.placeDevices([{ storey, kind, at, wall, height, angle, circuit, load, tag }])`, `elec.changeDevice(guid, changes)`, `elec.removeDevices([guid])` | 1.6 |
| Structural analysis | `analysis.read()` (the analysis settings and the steel members the analysis reads, with their axis ends in world mm), `analysis.provideLoads(owner, cases)` (node loads as cases; a case with the same id is replaced, nothing else is touched; one step). Check `typeof api.analysis` | 1.7 |
| Assistant tools | `tools.add({ name, title, description, group, inputSchema, run })`, `tools.granted()` | 1.6 |
| Draw tools | `draw.tools()`, `draw.run(name, args)`, `draw.made()`, `draw.remove(guids)`: needs the `draw` permission | 1.1 |
| Views, sheets, schedules, exports | `app.tools()`, `app.run(name, args)`, `app.made()`, `app.remove(ids)`, `app.saveTarget({ name, mime })`: see Views, sheets and files below | 1.8 |
| Commands, panels, files, rules, defaults | `commands`, `props.section`, `ui.panelTab`, `files.importer` and `exporter`, `rules.provide`, `defaults.provide`, `problems.source` | 1.0 to 1.5 |
| Design checks findings | `designChecks.provide({ id, label, check() })`, `changed()`, `open()`: `check()` returns `{ note?, notSeen?, findings: [{ id, level, title, why, figures?, guids?, fix?, basis? }] }`. `basis` is `{ kind: 'clause' \| 'method' \| 'ours', text, doc?, clause? }`: what the finding rests on, in the person's language. Name the document and the clause; do not quote the standard. A finding with no `basis` is shown as "Basis not given". Check `typeof api.designChecks` | 1.6 (`basis`: 0.14, no version change) |
| A building method in New building | `wizard.provide({ id, name, summary, picture?, start(ctx) })`: needs the manifest permission `wizard`; `start` runs after the building is made and opened (an addition inside 1.6: check `typeof api.wizard`) | 1.6 |

`model.write(label, fn)` is one undo step. BimCraft adds your add-on's name from its manifest (cut to 40 characters) to the step and marks it as an add-on's, so Changes and Undo show it and the filter finds it; an add-on cannot set or change that. The marking is for BimCraft's list only and does not change the API version.

Lengths are millimeters; `x`, `y` and `at` are in the level's plan, heights above the level; `storey` is a level's GlobalId (`model.levels()` lists them). Every call that changes the model is **one step** in {{ui:Changes}}, named after your add-on ("MEP maker: pump"), and makes exactly what the person's own tool makes, so {{key:Mod+Z}} takes it back. A call with a wrong argument throws an error that says what it takes and changes nothing.

## Views, sheets and files

`api.app` (1.8) is the app's commands beside drawing, as tools with a name and a JSON schema. Put `"views"`, `"export"` or both in `permissions`; `tools()` lists only what they allow.

- `"views"`: `plan_view_set`, `sheet_list`, `sheet_add`, `sheet_view_place`, `sheet_field_set`, `sheet_delete`, `schedule_list`, `schedule_read`, `views_list`, `view_picture`, `view_active`, `issue_picture`.
- `"export"`: `sheets_export_pdf`, `schedule_export`, `usd_export`, `render_still`, `render_queue`, `model_save`, and `saveTarget`.

The picture, render, USD and save tools are the window's own, so they are listed only where the window has them.

`run` checks the arguments against the tool's schema. `sheets_export_pdf` and `schedule_export` do not download: the answer has `files: [{ name, mime, data }]`. `saveTarget` asks the person for a file (call it from a click) and returns `{ name, how, write(data) }`, or null when they cancel; `write` replaces the file's content each time (where the browser has no save dialog it downloads). `made()` lists the sheets your add-on made and `remove(ids)` takes away only those. Each change is one step in {{ui:Changes}} under your add-on's name.

## Developer mode: try an add-on CadCraft has not signed

Add-ons from the Library are signed by CadCraft. To try your own before it is reviewed:

1. Open {{ui:Settings}}, then **Add-ons**.
2. Under **Developer mode**, tick **Also load add-ons that CadCraft has not signed**, and reload BimCraft.
3. Add your package from the browser's console on BimCraft's page: `await ccAddons.installPackage({ manifest, files: { 'addon.json': '…', 'main.js': '…' } })`, then reload. It is listed with the word "unsigned". Untick the box (and reload) to stop loading unsigned add-ons.

An unsigned add-on runs with the page's full access to your models and files, so switch developer mode on only for add-ons you write or trust, and off again when you are done. Builds from an app store never load unsigned add-ons.

## Assistant tools from an add-on

An add-on can offer tools to the assistants and scripts a person allows in Settings › Assistants (see [Let an AI assistant work with your model](topic:assistants)). Each tool is named `addon_<your id>_<name>`.

- Nothing is offered until the person allows it: {{ui:Settings}} › **Add-ons** › **Assistant tools from add-ons** lists every add-on that offers tools, with the tool names, and a box to tick for each.
- The choice is kept in this browser, for that add-on and that version. When the add-on is updated, or its package changes between signed and unsigned, it is not offered again until the person ticks it again.
- Unticking takes the tools away at once. Switching the add-on off takes them away too.
- Settings › Assistants still decides whether assistants may connect at all and what they may do (**Read**, **Change the view and draw**, **Save**, **Export**): an edit tool from an add-on needs **Change the view and draw** like any other.
- `tools.granted()` tells your add-on whether the person has allowed its tools, so it can say so in its own panel.

## See also

- [Add a render engine with an add-on](topic:render-engine-addons)
- [Add-ons in your file](topic:add-ons-in-your-file)
- [Let an AI assistant work with your model](topic:assistants)
