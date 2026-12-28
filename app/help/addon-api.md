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

- `"views"`: `plan_view_set`, `sheet_list`, `sheet_add`, `sheet_view_place`, `sheet_view_remove`, `sheet_paper_set`, `section_add`, `callout_add`, `sheet_field_set`, `sheet_delete`, `schedule_list`, `schedule_read`, `views_list`, `view_picture`, `view_active`, `issue_picture`.
- `"export"`: `sheets_export_pdf`, `schedule_export`, `usd_export`, `render_still`, `render_queue`, `model_save`, and `saveTarget`.

The picture, render, USD and save tools are the window's own, so they are listed only where the window has them.

`run` checks the arguments against the tool's schema. `sheets_export_pdf` and `schedule_export` do not download: the answer has `files: [{ name, mime, data }]`. `saveTarget` asks the person for a file (call it from a click) and returns `{ name, how, write(data) }`, or null when they cancel; `write` replaces the file's content each time (where the browser has no save dialog it downloads). `made()` lists the sheets your add-on made and `remove(ids)` takes away only those. Each change is one step in {{ui:Changes}} under your add-on's name.

## Developer mode: try an add-on CadCraft has not signed

Add-ons from the Library are signed by CadCraft. To try your own before it is reviewed:

1. Open {{ui:Settings}}, then **Add-ons**.
2. Under **Developer mode**, tick **Also load add-ons that CadCraft has not signed**, and reload BimCraft.
3. Add your package from the browser's console on BimCraft's page: `await ccAddons.installPackage({ manifest, files: { 'addon.json': '…', 'main.js': '…' } })`, then reload. It is listed with the word "unsigned". Untick the box (and reload) to stop loading unsigned add-ons.

An unsigned add-on runs with the page's full access to your models and files, so switch developer mode on only for add-ons you write or trust, and off again when you are done. Builds from an app store never load unsigned add-ons.

## Write it in TypeScript

This is in the lab build. The types of the add-on API are in `https://getcadcraft.com/assets/scripts/addon-api.d.ts`: one interface for every app (`BimcraftAddonApi`, `PartcraftAddonApi`, `AddonApi` for the calls all apps share and so on), and the manifest. The guide's `template-ts/` folder is a starter add-on that uses them: `npm run check` lists type errors as `file:line:col message`, `npm test` tries it without the app, and `npm run pack` turns it into JavaScript and makes the zip. A packed add-on is plain JavaScript like any other.

While you develop, BimCraft can load the `.ts` files themselves. It needs **developer mode** (above) and a package that is not signed:

```js
await ccAddons.installPackage({ manifest: { ...manifest, entry: 'main.ts' }, files: { 'main.ts': '…', 'lib/more.ts': '…' } });
```

Reload after adding it. The TypeScript compiler is downloaded at that moment, and only then. Type errors do not stop the add-on: they are listed under its name in {{ui:Settings}}, then **Add-ons**, as `file:line message` (the first 20). Outside developer mode a `.ts` add-on is refused: TypeScript add-ons are packed to JavaScript before they are added.

## Assistant tools from an add-on

An add-on can offer tools to the assistants and scripts a person allows in Settings › Assistants (see [Let an AI assistant work with your model](topic:assistants)). Each tool is named `addon_<your id>_<name>`.

- Nothing is offered until the person allows it: {{ui:Settings}} › **Add-ons** › **Assistant tools from add-ons** lists every add-on that offers tools, with the tool names, and a box to tick for each.
- The choice is kept in this browser, for that add-on and that version. When the add-on is updated, or its package changes between signed and unsigned, it is not offered again until the person ticks it again.
- Unticking takes the tools away at once. Switching the add-on off takes them away too.
- Settings › Assistants still decides whether assistants may connect at all and what they may do (**Read**, **Change the view and draw**, **Save**, **Export**): an edit tool from an add-on needs **Change the view and draw** like any other.
- `tools.granted()` tells your add-on whether the person has allowed its tools, so it can say so in its own panel.

## Return a card

A tool can answer with a `card` beside its other values. The Ask box draws it under the tool step: the person sees it, and the model reads the rest of the result without it. Needs add-on API 1.9; an older host hands the card to the assistant as plain values.

```js
return { faces: 6, card: {
  title: 'Exact build',                       // needed
  rows: [['Exact solid', 'Yes']],             // name and value
  table: { head: ['Counted', 'Number'], body: [['Faces', '6']] },
  picture: { mime: 'image/png', data: base64 },
} };
```

- Text only: give numbers as strings. Markup is shown as the characters typed, and any other field (links, buttons, HTML) is dropped.
- At most: title 80 characters, 12 rows, a table of 6 columns by 20 lines, 60 characters in a cell, one PNG or JPEG picture up to 300 KB of base64, one card for each result. A card over a limit is cut, and says so.
- The box names your add-on on the card. A card's picture is kept only while the page is open.
- Use your language file (`api.t`) for the words on the card.

## Ask the person's assistant

An add-on whose manifest lists `assistant` in `permissions` can put a question to the assistant the person set up for the Ask box, with `api.assistant.ask(text)`. Call it only when the person presses a button for it. The question shows in the Ask box history and runs under the same permissions and limits.

```js
const r = await api.assistant.ask('What should I check before I send this out?');
if (r.state === 'answer') show(r.text);
else if (r.state === 'waiting') r.onAnswer((a) => show(a.text || a.message));
else if (r.state === 'none') show('No assistant is set up.');
else show(r.message);
```

`waiting` means a connected AI app has not picked the question up yet. The answer is plain text: show it as text, never as HTML. A question longer than `api.assistant.limit` (2,000 characters) is cut. Ask `typeof api.assistant?.ask === 'function'` first, so your add-on still works in an older version.

## Walk games

An add-on whose manifest lists `walk` in `permissions` gets `api.walk`: a game played inside [Walk](topic:walk-games). Add `live` to share it in a session. Feature-test `typeof api.walk?.game === 'function'`. Places are plan millimeters `[x, y]` on the game's level.

`api.walk.look({ time, fog, fittings, flashlight })` sets the light, fog, light fittings and flashlight of the view and returns the state: see [Set it from a script](topic:walk#set-it-from-a-script).

`api.walk.game({ id, name, howToPlay, setup(walk), onEvent(event, walk), end(walk) })` lists the game under {{ui:Games}} on the Walk bar and returns a function that takes it away. `setup` runs when the game starts; `end` may return the result as words. Only the host's window runs them. Also on `api.walk`: `walk.on(type, fn)` (`walkstart`, `walkend` and the events below) and `walk.walker()` (where this person stands and who they are).

| Event | When |
|---|---|
| `start` · `end` | the game started or ended (`why`, `result`, `winners`) |
| `tick` | the game clock moved, at most 10 times a second (`time` in seconds) |
| `enter` · `leave` | a walker entered or left a room (`who`, `room`) |
| `near` | a walker or character came within reach of a thing (0.6 m) or a walker within reach of a character (0.9 m): `who`, `thing` or `character` |
| `use` | a walker pressed {{key:F}} facing a thing or character |

The `walk` object the functions get (and the same calls on `api.walk` while the game runs):

| Call | What it does |
|---|---|
| `walk.walkers()` · `walk.who(id)` · `walk.time()` · `walk.random()` | everyone walking `[{id, name, at, room}]`, one of them or a character, the game time, a random number |
| `walk.places.rooms()` | `[{id, name, point}]`, a free point in each room |
| `walk.places.roomAt(p)` · `walk.places.freePoint(room)` | the room of a point; a free point (any room when none is given) |
| `walk.places.way(a, b)` | `{ok, length, path}` through the doors |
| `walk.things.put({shape, color, label, at})` | a marker: `key`, `flag`, `ring` or `box`; returns its id (at most 40) |
| `walk.things.remove(id)` · `walk.things.light(id, on)` · `walk.things.list()` | take it away, light it up, list them |
| `walk.characters.add({name, color, height, speed, at, behavior, settings})` | a character; height in mm, speed in mm a second; returns its id (at most 8) |
| `walk.characters.behave(id, behavior, settings)` | `stand`, `wander`, `round` (`points`, repeated), `goto` (`point`), `chase` (`target`, else the nearest walker), `flee` |
| `walk.characters.speed(id, v)` · `walk.characters.remove(id)` · `walk.characters.get(id)` · `walk.characters.list()` | change, remove, read (`at`, `room`, `behavior`, `arrived`, `frozen`) |
| `walk.board.set(id, points)` · `walk.board.add(id, points)` · `walk.board.get(id)` | the score board, for a walker or a character |
| `walk.clock.down(seconds)` · `walk.clock.up()` · `walk.clock.seconds()` | a clock that counts down (the game ends at 0) or up |
| `walk.freeze(id, seconds)` · `walk.frozen(id)` | hold a walker or character still |
| `walk.say(line)` · `walk.end(result)` | a line for everyone; end the game |

## See also

- [Add a render engine with an add-on](topic:render-engine-addons)
- [Add-ons in your file](topic:add-ons-in-your-file)
- [Let an AI assistant work with your model](topic:assistants)
