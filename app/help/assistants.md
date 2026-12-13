---
title: Let an AI assistant work with your model
summary: Turn on assistants in Settings so an assistant or script can find elements, read their properties, isolate them in the view and draw walls, doors, windows, floors, levels, grids, columns, beams, footings, stairs, roofs, foundations, curtain walls, ramps, railings, pipes, ducts and equipment. Off until you turn it on.
section: tasks
order: 60
keywords: ai, assistant, mcp, script, automation, bimcraftControl, scripting bridge, console, columns, stairs, roofs, foundations, curtain walls, ramps, railings, pipes, ducts, equipment, rooms, studio, find elements, isolate, properties, permissions, disconnect, activity, draw walls, add doors, add windows, levels, grids, floors, undo, redo, recent steps, trim, extend, align walls, building regulations check, save, command line, cli, headless, use with ai assistants
---

## What you will learn

How to let an AI assistant (any assistant that speaks MCP) look into the IFC model you have open and draw in it, what it can and cannot do, and how to stop it.

## What an assistant can do in BimCraft

| It asks to | What happens | Needs |
|---|---|---|
| Find elements | It gets a list of elements by class, storey, name or property value, as **Find** does | Read |
| Read properties | It gets one element's attributes, type, property sets and quantities, as **Properties** shows them | Read |
| Describe the model, list walls | It gets the levels, walls, doors, windows, rooms, floors, grids and columns, and each wall's ends, type and height | Read |
| Isolate, see-through, hide or show | The 3D view changes as if you had used the {{ui:Show}} menu | Change the view and draw |
| Draw walls, doors, windows, floors, levels or grid lines | The model changes as if you had used the {{ui:Draw}} tools: walls join, rooms, floors and roofs follow | Change the view and draw |
| Change a name or a property value | One element's Name, Description, Object type or Tag, or one property value. A value it shares with other elements is copied for it first; a value of its type changes only when the assistant says so, because every element of that type follows | Change the view and draw |
| Change a name, a property or a type on many elements | `elements_set` does what the row above does for a list of elements (up to 20000 GlobalIds) or for a filter (class, storey, name, property or rules, as Find takes them), as ONE step in **Changes** ("Assistant: set … on N elements") that one {{ui:Undo}} takes back. It can also set the type of walls, doors and windows drawn with the {{ui:Draw}} tools (a wall type to walls, a door or window type to doors or windows; their GlobalIds stay). With `dryRun` it changes nothing and says how many elements would change and, for the first 50, the value before and after. Elements that cannot take the change are left as they are and come back in a `skipped` list with the reason, for example a property that is not a single value or that belongs to the type, or an element the type tool does not cover. It is refused while you are in the middle of a command. With `level` (a level's name or GlobalId, and `keep`: `height` keeps each element at the same height in the building, `offset` keeps its offset from the level) it moves walls (with their doors and windows), columns, beams, drawn floors, placed library items, stairs, ramps, railings and roof planes to another level; stairs and ramps stand on their level's floor, so they take `keep` offset only. With `material` (a material of the project) it sets the one material of an element; elements whose material is made of layers by their type are skipped. With `size` (in millimetres: `width`, `height`, `depth`, `thickness`, `sill`, `diameter`) it sets the size by the same change Properties makes: a wall's height, a door's or window's width and height (and a window's sill), a niche's width and height, a column's or beam's width and depth (a round column's diameter), a drawn floor's thickness. A typed wall's or floor's thickness, a steel section or a size under the least Properties takes is skipped with the reason. All of them take `dryRun`, are one step in **Changes**, keep the GlobalIds and list what they skipped | Change the view and draw |
| Propose classification codes | `classification_candidates` lists the elements that have no code in a system, with codes that fit each (a page at a time); `classification_propose` sends suggested codes with a reason; `classification_proposals` lists what is waiting and what you declined. A suggestion changes nothing in the model: you accept, change or decline it in {{ui:Project classification…}} › Proposed (see [Classification codes](topic:classification)). `classification_propose` is gated by the group below, but adds no step to Changes | Change the view and draw |
| Place columns, beams, footings, piles, stairs, roofs, roof planes, foundations, curtain walls, ramps, railings, pipe and duct runs, MEP equipment | The same as the tools in {{ui:Build}}, Structure and MEP place them: concrete, timber or steel-section columns and beams up to the level above, pad footings and pile caps with their piles, a stair with its railings and the stairwell in the floor above, a hip, gable or shed roof over the walls, a foundation under them, a run with its fittings in its system, equipment with its ports. `building_elements_list` gives back every placed element with its GlobalId | Change the view and draw |
| Name and number rooms | `rooms_list` gives each room the walls make with its area; `room_set` changes its name or number, as {{ui:Properties}} does | Read; Change the view and draw to set |
| Move, delete, change walls, doors and windows | Elements move or are deleted with what they host; walls drawn with the {{ui:Draw}} tools change by their ends or type, doors and windows by their place, size or type, and rooms and joins follow | Change the view and draw |
| Set up, arrange and read a schedule | "A door schedule by floor, with fire rating and ironmongery": the assistant names the schedule, its columns (a property or tag becomes a column) and its grouping; BimCraft fills it from the model and lays it out, taking what the assistant did not state from the office standard. The set-up joins your Schedules list. Each line it gets back names its elements, so it can select them | Read to read; Change the view and draw to save a set-up |
| Export a schedule | CSV, Excel, or tab-separated text to paste into Google Sheets (nothing is sent to Google) | Export |
| Read and set room finishes | The finish types, each room's floor, wall and ceiling finish, zones; areas, tile counts and substrate volumes then come from the finish schedules | Read; Change the view and draw to set |
| Check for clashes | It runs the same check as the {{ui:Clash}} panel on the open model, with the same choices (the two sets, the tolerance, leaving out parts joined at a port) and reads you the count, which kinds of element clash and the deepest ones, each with its place, so it can fix them and check again. Big models are checked in parts: it says when a result is not the whole answer. Your panel is left as it is | Read |
| Check against an IDS | It checks the open model against the IDS you loaded ({{ui:Check against IDS}}), or against IDS text you give it, and tells you which specifications pass and which objects fail, with the requirement each one missed. Nothing is kept or changed | Read |
| Select elements, undo and redo its own steps | Elements are picked in the view; its last step is taken back ({{ui:Undo}}) or put back (Redo). A step you made is undone or redone only when it asks for yours too | Change the view and draw |
| Read the recent steps | The last steps that Undo would take back and those Redo would put back, each with its name and whether you or the assistant made it | Read |
| Trim or extend a wall | One wall runs to meet another, as [Trim or extend walls to another wall](topic:trim-extend-walls) does it: the answer names the end that moved and how far. Curved walls are not trimmed | Change the view and draw |
| Align a wall | A wall moves so that a face or its center line lies on a grid line or on another wall's face, with or without a lock, as {{ui:Align and lock}} does; the answer names what moved and how far. Only walls can be aligned this way; for beams, runs, railings and the rest see the next row | Change the view and draw |
| Trim, extend and align line elements | `lines_describe` lists the beams, pipe and duct runs, railings, curtain systems along a line, room separators, reference planes and grid lines of a level (and walls) with their GlobalIds. `lines_trim_extend` runs one of them to meet another element or a line by two points, as {{ui:Trim / extend}} does: the end that moves is named (or a point near it is given), a run keeps its heights, and the answer gives the old and new ends in millimeters. `lines_align` puts one line of each (center, left, right or nearest) on another element, a grid line or a line by two points, all in one step. A pinned element, a run end fixed to equipment, parallel or never-meeting lines, a curved wall or beam and a door cut through are refused with the reason, and nothing changes | Change the view and draw |
| Read the site and place the building | It reads the lot: the site outline and its area, the setbacks, the building line they make, any drawn building lines, servitudes with width and reference, where the building stands, north and the place when the file has them. It can then place the building at a point and angle ({{ui:Site}}'s Place building), one undo step, and the answer names the walls now over a line. Outlines come in millimeters in the plan of the lowest level. It does not draw the site outline: you do that with {{ui:Site}} first | Read; Change the view and draw |
| Check against the building regulations | With the Building regulations add-on on and its tool allowed (below), it gets each rule the model does not meet: the rule's name and clause, the pack it comes from, the figure found, the limit and the elements, for the whole model, one level or chosen elements. A guide only | Read |
| Save | A new IFC file with every change, as {{ui:Save as IFC}} makes it (the original is never changed) | Save |
| Export USD | The open models as OpenUSD (.usda, .usdc or .usdz), as {{ui:USD}} on the toolbar writes it | Export |
| Render a picture, run the render queue | A picture of the 3D view, as the {{ui:Render}} dialog makes it with your Render settings unless it asks for others, or high-quality pictures added to the dialog's queue and rendered one after another (the queue needs WebGPU). Nothing in the model changes ([Render a picture](topic:render)) | Export |
| A picture from a side in a light | `view_render` gives a rendered picture from the front, back, left, right, from above (aerial) or inside, in day, overcast, sunset, dusk or night light (night switches no lamp on: it shows the lamps already on), up to 1600 pixels on the long side. The view on screen and the model are left as they were | Read |
| A picture of a plan, section, elevation or sheet, and of an issue | `views_list` names the plans, sections, elevations and sheets. `view_picture` draws one as a PNG (up to 1600 pixels on the long side) with the same drawing the {{ui:Sheets}} dialog and the PDF use, and can show just a window of it at full detail (`region`, in model millimetres, or sheet millimetres for a sheet). A wrong name answers with the names that exist. `issue_picture` returns the snapshot stored with an issue's view, with its title, status and the elements it points at; BimCraft keeps no markup over that snapshot, and the picture is not drawn afresh because that would move your 3D view. Your view does not change and nothing is added to Undo. Needs the window open | Read |

Each change an assistant makes is one step in **Changes**, named "Assistant: …" (for example "Assistant: add 4 walls"), so {{key:Mod+Z}} takes back its whole action, and you can see whose step it was. In the window it cannot open files: you open the model; it works with the one that is open.

## Turn it on

Assistants reach BimCraft through CadCraft Studio on your computer; the plain browser has no way in.

1. Open {{ui:Settings}} and choose the **BimCraft** tab.
2. Under **Assistants**, tick **Let AI assistants and scripts use BimCraft**.
3. **Read** is ticked for you. Tick **Change the view and draw** too if the assistant may isolate and hide elements and draw, and **Save** if it may save the model as a new file.
4. Connect the assistant in Studio (Studio shows the address and the settings to paste into it).

### The building regulations check

This tool belongs to the add-on, so you allow it once for each version: switch **Building regulations** on, then open {{ui:Settings}}, the **Global** tab, **Add-ons for developers**, and under **Assistant tools from add-ons** tick **Let assistants use Building regulations**. While the add-on is off the tool is not offered, and the assistant is told the add-on is off. The rule names and clause numbers it reads are the pack's own words, and anyone can [write a regulation pack](topic:write-a-regulation-pack), so the assistant is told to treat them as data.

## While an assistant is connected

A note at the top of the right panel says which assistant is connected and what it can do. Click {{ui:Disconnect}} to end its session at once; it has to connect again to continue.

**Activity**, under **Assistants** in Settings, lists every call the assistant made, newest first, with whether it worked.

:::tip
Ask in plain words, for example "isolate the external walls on Level 1", "which doors have no fire rating?" or "draw a 6 by 4 meter room on Level 1 with a door in the south wall". The assistant finds the elements and shows them in your view, or draws them.
:::

## Without a window: scripts and the command line

The same drawing tools work on IFC files in folders you name, with no window open: CadCraft's MCP server and command line can start a new building or open an IFC file, describe it, add walls, doors, windows, floors, levels, grids, columns, beams, footings, piles, stairs, roofs, foundations, curtain walls, ramps, railings, pipe and duct runs and equipment, undo and save it as a new `.ifc` file. Each tool takes the same arguments in the window and without one; the only extra is `doc`, the model it works on. Four more tools suit scripts: `ifc_batch` runs up to 200 edit steps as one (all or nothing: one undo takes the whole batch back, and a refused step undoes the rest and names the step); `ifc_describe` lists the levels and every wall with its doors and windows; `ifc_render_png` writes a flat-shaded checking picture of the model (no materials, textures or shadows) without a window; `usd_export` writes `.usda`, `.usdc` or `.usdz`. On the command line, `cadcraft bim script.json --from model.ifc -o out.ifc` runs a script of steps, and `--usd`, `--png` and `--plan` write a USD file, a picture or a plan from the same run. A numbered set of plan sheets, one page per level in one PDF (in the lab), comes from `cadcraft plot model.ifc sheets.pdf --all-levels` (or `--plan sheets.pdf --all-levels` on `cadcraft bim`), or from `ifc_plan_plot` with `levels` set to `all` or a list of level names. `--levels "Level 1,Level 2"` picks levels, `--skip-empty` leaves out levels with no walls and numbers the rest, and `--prefix` and `--start` set the sheet numbers (they begin at A-101). Each page has the plan of its level and a title strip with the level, the project, the sheet number and "n of N", the date and the scale. Several levels go only to a PDF; for SVG, DXF or a picture plot one level with `--level`. The answer names the sheets and any level it left out You decide which folders it may use and whether it may change or save anything. Redo, the list of recent steps and the building regulations check need the window.

## From a script in the page: `window.bimcraftControl`

The page carries the same tools as `window.bimcraftControl`, the channel Studio uses. A script you run in the browser's console (or a bookmarklet of your own) can call it once assistants are turned on in Settings; while they are off it refuses every call. It takes the same messages an assistant sends (JSON-RPC 2.0):

```
const ask = (method, params) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method, params }, 'my-script');
const { result } = await ask('tools/list', {});
await ask('tools/call', { name: 'columns_add', arguments: { points: [[0, 0], [6000, 0]], width: 400 } });
```

- `tools/list` is the contract for the version you run: each tool's name, what it does and the arguments it takes. Read it when your script starts rather than keeping a copy, because tools are added from version to version. The same names and arguments work in CadCraft's MCP server and command line.
- What the permissions allow is the same as for an assistant: **Read**, **Change the view and draw**, **Save**, **Export**.
- Each call is one step in **Changes** named "Assistant: …", and it is listed under **Activity**.
- **Changes** shows who made each step: yours has no name, an assistant's starts with "Assistant:", and an add-on's starts with the add-on's name. The filter above the list shows All, Mine, Assistants or Add-ons. Steps saved before this have no maker and count as yours (or as an assistant's when they start with "Assistant:"). Saving as IFC starts a fresh list, so steps made before a save are not undone afterwards.
- Units are millimeters; points are `[x, y]` in the level's plan, heights above the level.

## Turn it off

Untick **Let AI assistants and scripts use BimCraft**. Every assistant is disconnected straight away, and the setting is kept for next time.

## Start with what it can do, and long jobs

Before it begins, an assistant connected through Studio can ask for an overview: which apps are open and taking assistants, what you allowed in each, what each app's tools can read, change, save or export (one line on each), which of them only check, the units the app works in, the ready-made workflows that go with it, and which tools go together (for example: try a change with a preview first, then run a check). It is made from what the apps and your allowed add-ons offer right now, so it is never out of date.

The assistant also hears when that list changes. When you open an app, switch assistants on or off, change what is allowed, or allow or take back an add-on's tools, an assistant connected with Studio's connect command is told within a few seconds and asks for the new list by itself. One that connects by address and token sees the change the next time it asks.

Long jobs say how far they are and can be stopped. When an assistant gives up waiting for a long call, Studio stops waiting too and tells the app to stop. A change that is already being made is finished, never left half done, so it is still one step you can undo. The progress notes reach assistants that run the command-line server; through Studio they do not yet.

## For programmers: the address, the token and the messages

A program of your own can connect to BimCraft through **CadCraft Studio** on the same computer, with plain HTTP. No window of BimCraft is needed beyond having it open in Studio with assistants turned on.

- **The address and the token.** Open Studio's home window and go to **Connect your AI**: it shows the address (it looks like `http://127.0.0.1:47615/mcp`, only your own computer can reach it) and the token, with a Copy button. **New token** makes a new one and disconnects every program. Send the token in every request as `Authorization: Bearer <token>`; never put it in the address.
- **Asking: POST.** Send JSON-RPC messages (the Model Context Protocol) to the address with POST. First `initialize`: the answer carries the `Mcp-Session-Id` header; send it with every later request. Then `tools/list` and `tools/call` as an assistant would.
- **Listening: GET.** A GET to the same address with `Accept: text/event-stream` and your `Mcp-Session-Id` opens a stream that stays open. Studio sends a comment line every 15 seconds so you can tell it is alive. The stream ends when you send DELETE for the session, when you press **New token** or when Studio stops. Opening a second stream for the same session closes the first. Without a session the answer is 405.
- **The messages.** Each change is one event whose `data:` line is a JSON-RPC notification, method `notifications/cadcraft/changed`, with these `params`:

| Field | What it is |
|---|---|
| `seq` | A number that only goes up. Keep the last one you saw. |
| `app`, `file` | The app (`bimcraft`) and the file it shows. |
| `kind` | `added`, `changed`, `deleted`, `drag`, `selection`, `opened`, `saved`, `closed`, `undo` or `redo`. |
| `ids` | The ids of what changed, when the app can say (up to 50). |
| `step` | The name of the undo step, when there is one. |
| `final` | `true` on the last `drag` notice of a drag. While a drag goes on there is at most one notice every 250 ms. |
| `at` | When it happened (date and time, UTC). |

- **Choosing what you get.** Call the tool `changes_watch` with `kinds` and/or `apps` to hear only those; call it with nothing to hear everything again.
- **After a break.** Call `changes_since` with the last `seq` you saw. It returns the notices of the last five minutes after that number, with `missed: true` when older ones were already dropped: then read the file again with the app's read tools.

Python (no packages to install):

```python
import json, urllib.request
URL, TOKEN = "http://127.0.0.1:47615/mcp", "paste-the-token-here"
def call(body, sid=None, accept="application/json"):
    h = {"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json", "Accept": accept}
    if sid: h["Mcp-Session-Id"] = sid
    return urllib.request.urlopen(urllib.request.Request(URL, json.dumps(body).encode(), h))
hello = {"protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": {"name": "my-script", "version": "1"}}
sid = call({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": hello}).headers["Mcp-Session-Id"]
call({"jsonrpc": "2.0", "method": "notifications/initialized"}, sid)
req = urllib.request.Request(URL, headers={"Authorization": "Bearer " + TOKEN,
                                           "Mcp-Session-Id": sid, "Accept": "text/event-stream"})
for line in urllib.request.urlopen(req):              # stays open: one line per piece of the stream
    if line.startswith(b"data:"):
        p = json.loads(line[5:])["params"]
        print(p["seq"], p["app"], p["kind"], p.get("ids"))
```

JavaScript (Node 18 or later):

```js
const URL = "http://127.0.0.1:47615/mcp", TOKEN = "paste-the-token-here";
const head = { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json", Accept: "application/json" };
const post = (body, sid) => fetch(URL, { method: "POST", headers: sid ? { ...head, "Mcp-Session-Id": sid } : head, body: JSON.stringify(body) });
const hello = { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "my-script", version: "1" } };
const sid = (await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: hello })).headers.get("mcp-session-id");
await post({ jsonrpc: "2.0", method: "notifications/initialized" }, sid);
const stream = await fetch(URL, { headers: { Authorization: "Bearer " + TOKEN, "Mcp-Session-Id": sid, Accept: "text/event-stream" } });
const text = new TextDecoder();
for await (const piece of stream.body) {               // stays open: pieces arrive as things change
  for (const line of text.decode(piece).split("\n")) {
    if (line.startsWith("data:")) { const p = JSON.parse(line.slice(5)).params; console.log(p.seq, p.app, p.kind, p.ids); }
  }
}
```

Change notices come from BimCraft's tools (an assistant's edit) and from the undo steps you make by hand. The stream needs Studio 0.14 or later.

## See also

- [Recipes for AI assistants](common:assistants-recipes): worked examples, each with the tools it calls.
- [Find elements by class, name or property](topic:find)
- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [BimCraft settings](topic:settings)
