---
title: Let an AI assistant work with your model
summary: Turn on assistants in Settings so an assistant or script can find elements, read their properties, isolate them in the view and draw walls, doors, windows, floors, levels, grids, columns, beams, footings, stairs, roofs, foundations, curtain walls, ramps, railings, pipes, ducts and equipment. Off until you turn it on.
section: tasks
order: 60
keywords: ai, assistant, sheets, paper size, section, enlarged plan, mcp, script, automation, bimcraftControl, scripting bridge, console, columns, stairs, roofs, foundations, curtain walls, ramps, railings, pipes, ducts, equipment, rooms, studio, find elements, isolate, properties, permissions, disconnect, activity, draw walls, add doors, add windows, levels, grids, floors, undo, redo, recent steps, trim, extend, align walls, building regulations check, save, command line, cli, headless, use with ai assistants, kept suggestions, drafts, reopen, closed the app, come back later, show the plan in the chat, viewer, plan_show, drawing_show, 3D, show the house in 3D, model_show, rotate, hide roof, section cut, measure, ask box, thinking depth, auto, low, medium, high
---

## What you will learn

How to let an AI assistant (any assistant that speaks MCP) look into the IFC model you have open and draw in it, what it can and cannot do, and how to stop it.

## What an assistant can do in BimCraft

| It asks to | What happens | Needs |
|---|---|---|
| Find elements | It gets a list of elements by class, storey, name or property value, as **Find** does | Read |
| Read properties | It gets one element's attributes, type, property sets and quantities, as **Properties** shows them | Read |
| Describe the model, list walls | It gets the levels, walls, doors, windows, rooms, floors, grids and columns, and each wall's ends, type and height | Read |
| Light the 3D view | (In the lab.) `view_look` sets day, evening or night, fog, which light fittings are on and the flashlight, and says what is set. The model is not changed. See [Walk through a model](topic:walk#set-it-from-a-script) | Edit |
| See which view is open | (In the lab.) `view_active` says which view you have open: a floor plan or ceiling plan with its level, scale, view range and crop (in the split layout also the 3D view beside it), a section, elevation, drafting view or sheet by name, or the 3D view with its camera (eye, target, up, perspective or parallel), section box or section plane, and the GlobalIds of the elements you hid or isolated. Lengths are in millimeters: plan figures in the level's plan, 3D figures in the axes of the model (Z up). In a plan it also lists the classes and elements hidden in that view; in 3D, the levels switched off. A list holds up to 1000 GlobalIds (the count says how many there are), and elements of a linked model are not listed. It only reads; nothing on screen moves. Ask, for example, "what am I looking at?" or "name the walls I have isolated" | Read |
| Look at the view | (In the lab.) `view_screenshot` returns a picture of the view in front: the 3D view as shown, or the plan, section or elevation drawn as it prints. A sheet, a schedule at full size, a ceiling plan, a callout, a drafting view or an unrolled elevation gives no picture. It needs the window; nothing moves | Read |
| Isolate, see-through, hide or show | The 3D view changes as if you had used the {{ui:Show}} menu | Change the view and draw |
| Draw walls, doors, windows, floors, levels or grid lines | The model changes as if you had used the {{ui:Draw}} tools: walls join, rooms, floors and roofs follow | Change the view and draw |
| Change a name or a property value | One element's Name, Description, Object type or Tag, or one property value. A value it shares with other elements is copied for it first; a value of its type changes only when the assistant says so, because every element of that type follows | Change the view and draw |
| Change a name, a property or a type on many elements | `elements_set` does what the row above does for a list of elements (up to 20000 GlobalIds) or for a filter (class, storey, name, property or rules, as Find takes them), as ONE step in **Changes** ("Assistant: set … on N elements") that one {{ui:Undo}} takes back. It can also set the type of walls, doors and windows drawn with the {{ui:Draw}} tools (a wall type to walls, a door or window type to doors or windows; their GlobalIds stay). With `dryRun` it changes nothing and says how many elements would change and, for the first 50, the value before and after. Elements that cannot take the change are left as they are and come back in a `skipped` list with the reason, for example a property that is not a single value or that belongs to the type, or an element the type tool does not cover. It is refused while you are in the middle of a command. With `level` (a level's name or GlobalId, and `keep`: `height` keeps each element at the same height in the building, `offset` keeps its offset from the level) it moves walls (with their doors and windows), columns, beams, drawn floors, placed library items, stairs, ramps, railings and roof planes to another level; stairs and ramps stand on their level's floor, so they take `keep` offset only. With `material` (a material of the project) it sets the one material of an element; elements whose material is made of layers by their type are skipped. With `size` (in millimetres: `width`, `height`, `depth`, `thickness`, `sill`, `diameter`) it sets the size by the same change Properties makes: a wall's height, a door's or window's width and height (and a window's sill), a niche's width and height, a column's or beam's width and depth (a round column's diameter), a drawn floor's thickness. A typed wall's or floor's thickness, a steel section or a size under the least Properties takes is skipped with the reason. All of them take `dryRun`, are one step in **Changes**, keep the GlobalIds and list what they skipped | Change the view and draw |
| Add a missing property | `property_add` adds one property the element does not have yet, with its value, to a property set it names (made when the element has none). A set shared with other elements is copied for this element first. It is refused for a property the element or its type already has a value for (`element_set` changes those); a line of the element's own with no value is filled, also when the type has a value. It is refused too for sets whose names start with CadCraft (spaces and punctuation aside), which are kept for BimCraft's own. What the {{ui:Assets}} tab shows (maker, model, serial number, dates, service life and so on) is written as that tab writes it, with dates as year-month-day and the service life in years | Change the view and draw |
| List an element's documents | `documents_list` gives the documents linked to an element and to its type: title, web address or file name, and kind, with the type's marked. Nothing is opened | Read |
| Link or unlink a document | `document_add` links a web address or a file name to one element, with a title and a kind; unless the element is a room, level, building or site, it is then listed on the {{ui:Assets}} tab with it. `document_remove` takes one of the element's own links off (its type's links stay). No file is opened, downloaded or deleted | Change the view and draw |
| Propose classification codes | `classification_candidates` lists the elements that have no code in a system, with codes that fit each (a page at a time); `classification_propose` sends suggested codes with a reason; `classification_proposals` lists what is waiting and what you declined. A suggestion changes nothing in the model: you accept, change or decline it in {{ui:Project classification…}} › Proposed (see [Classification codes](topic:classification)). `classification_propose` is gated by the group below, but adds no step to Changes | Change the view and draw |
| Place columns, beams, footings, piles, stairs, roofs, roof planes, foundations, curtain walls, ramps, railings, pipe and duct runs, MEP equipment | The same as the tools in {{ui:Build}}, Structure and MEP place them: concrete, timber or steel-section columns and beams up to the level above, pad footings and pile caps with their piles, a stair with its railings and the stairwell in the floor above, a hip, gable or shed roof over the walls (with gutters and downpipes along its eaves when `gutters` is given), a foundation under them, a run with its fittings in its system, equipment with its ports. `building_elements_list` gives back every placed element with its GlobalId | Change the view and draw |
| Put a picture or a scanned PDF page under a level's plan | A PNG, JPG or PDF page lands under the plan at the scale given (1:N with dpi, or two points and their distance), as one undo step; the model description lists the pictures. A browser tab outside Studio cannot read files by path | Change the view and draw |
| Make and change your own sheets | (In the lab.) It makes a plan view and a sheet, places plans, ceiling plans, elevations, sections, drafting views and schedules on it, fills title block words and deletes a sheet (`sheet_list`, `plan_view_set`, `sheet_add`, `sheet_view_place`, `sheet_field_set`, `sheet_delete`). `sheet_paper_set` changes the paper and which way it lies, and names the views that then reach past the drawing area (it does not move them); `sheet_view_remove` takes one view off a sheet and keeps the view. `sheet_legend` puts a sheet's legend of symbols, line styles and hatches on it, changes its columns or place, or takes it off (see [Symbol legend](topic:sheets#symbol-legend)). A schedule key the model does not have is refused with the list of those it does. 3D and unrolled views are placed by you in the sheet editor | Read; Change the view and draw to change |
| Cut a section, enlarge a room | (In the lab.) `section_add` draws a section line through a wall, door, window, column or room, across the whole level; `callout_add` makes an enlarged plan of one room. Each returns the view, ready to place on a sheet. `sheet_for_elements` makes a whole sheet of the elements you name (their GlobalIds) and nothing else: plan, two elevations, section, angled view, sizes and a parts list, on the paper and at the scale asked for | Change the view and draw |
| Lay out rooms from a list | (In the lab.) `rooms_layout` takes rooms with areas or inside sizes and places outer and inner walls, a door into every room, a front door and the room names, as one undo step, and answers with what was asked against what was given. With `preview: true` it places nothing. See [Lay out rooms from a list](topic:lay-out-rooms-from-a-list) | Change the view and draw |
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
| Trim, extend and align line elements | `lines_describe` lists the beams, pipe and duct runs, railings, curtain systems along a line, room separators, reference planes and grid lines of a level (and walls) with their GlobalIds. `lines_trim_extend` runs one of them to meet another element or a line by two points, as {{ui:Trim / extend}} does: the end that moves is named (or a point near it is given), a run keeps its heights, and the answer gives the old and new ends in millimeters. `lines_align` puts one line of each (center, left, right or nearest) on another element, a grid line or a line by two points, all in one step. A pipe or duct run or a railing with corners keeps its corners and heights: only the end that meets moves, and `lines_align` takes `leg` (the leg of the path that lies on the reference: a number, "first" or "longest") and moves the whole path. A wall of a linked model can be what an element meets (its GlobalId from `link_walls_list` as `to`), but it is never changed: asking to trim or align it is refused, naming the linked model. A pinned element, a run end fixed to equipment, parallel or never-meeting lines, a curved wall or beam and a door cut through are refused with the reason, and nothing changes | Change the view and draw |
| Read a linked model | (In the lab.) `link_rooms_list` gives the rooms of the loaded links with number and long name; `link_element_properties` the property sets and quantities of one element of a link; `link_openings_list` its doors and windows with size, place in your model, wall and storey; `link_room_boundaries` what bounds a room and which side is outside, when the file records it. Ask, for example, "which doors in the architect's model are narrower than 900 mm?". See [Read a linked model from a script](topic:linked-models-for-services#read-a-linked-model-from-a-script) | Read |
| Read the site and place the building | It reads the lot: the site outline and its area, the setbacks, the building line they make, any drawn building lines, servitudes with width and reference, where the building stands, north and the place when the file has them. It can then place the building at a point and angle ({{ui:Site}}'s Place building), one undo step, and the answer names the walls now over a line. Outlines come in millimeters in the plan of the lowest level. It does not draw the site outline: you do that with {{ui:Site}} first | Read; Change the view and draw |
| Check against the building regulations | With the Building regulations add-on on and its tool allowed (below), it gets each rule the model does not meet: the rule's name and clause, the pack it comes from, the figure found, the limit and the elements, for the whole model, one level or chosen elements. A guide only. A finding about a door or ramp also has its name, level and point on the plan | Read |
| Size heating and chilled water pipes | `hydronic_check`: flows, proposed sizes, the index run, the pump duty and balancing for the heating or chilled water pipes. See [Size heating and chilled water pipes](topic:mep-calculations#size-heating-and-chilled-water-pipes) | Read |
| Occupancy per room | `occupancy_check`: for a saved occupant scenario, each room's people against the limit on floor area per person and against what its doors let out, each finding with a point inside the room. See [Occupancy](topic:people-in-the-building#occupancy) | Read |
| Save | A new IFC file with every change, as {{ui:Save as IFC}} makes it (the original is never changed) | Save |
| Export USD | The open models as OpenUSD (.usda, .usdc or .usdz), as {{ui:USD}} on the toolbar writes it | Export |
| Render a picture, run the render queue | A picture of the 3D view, as the {{ui:Render}} dialog makes it with your Render settings unless it asks for others, or high-quality pictures added to the dialog's queue and rendered one after another (the queue needs WebGPU). Nothing in the model changes ([Render a picture](topic:render)). `render_still` takes a saved view by its name (`scene`): the 3D view goes to it, and a view that keeps [render settings](topic:render#settings-kept-with-a-saved-view) is rendered with them; `walks_list` says which views do | Export |
| Long renders without waiting | `render_still` with `wait: false` answers at once with a job. `render_status` says how far it is (passes, time left) and `render_result` gives the finished picture or stops the job. A path-traced picture waits and runs in the {{ui:Render queue}}, where you see it too with the dialog set to High quality; without WebGPU, or with the quick renderer, a time limit, EXR or a render file, it is kept in memory until you close the page (the last 8 finished ones). A file path or a download is given to `render_result`, not to the call that starts the render. A render the assistant waits for can be cancelled, and is not started while a background render of the assistant's waits or runs | Export |
| A picture from a side in a light | `view_render` gives a rendered picture from the front, back, left, right, from above (aerial) or inside, in day, overcast, sunset, dusk or night light (night switches no lamp on: it shows the lamps already on), up to 1600 pixels on the long side. The view on screen and the model are left as they were | Read |
| A picture of the view in front | (In the lab.) `view_screenshot` answers with a PNG of the 3D view, or of the plan, section or elevation you have open (up to 1600 pixels on the long side). The check by sight uses it. A sheet, a schedule, a ceiling plan, a callout or a drafting view in front answers with an error instead. Nothing on screen moves. Needs the window open | Read |
| A picture of a plan, section, elevation or sheet, and of an issue | `views_list` names the plans, sections, elevations and sheets. `view_picture` draws one as a PNG (up to 1600 pixels on the long side) with the same drawing the {{ui:Sheets}} dialog and the PDF use, and can show just a window of it at full detail (`region`, in model millimetres, or sheet millimetres for a sheet). A wrong name answers with the names that exist. `issue_picture` returns the snapshot stored with an issue's view, with its title, status and the elements it points at; BimCraft keeps no markup over that snapshot, and the picture is not drawn afresh because that would move your 3D view. Your view does not change and nothing is added to Undo. Needs the window open | Read |

**Save one size of a family (in the lab).** `families_list` names the families of the open model with their sizes and values, and `family_export` saves one size as a GLB file or a STEP file made of flat faces (needs Export). Without a window the same two tools work on a model opened with `ifc_open` or `ifc_new`, and the command line has `cadcraft convert <model.ifc or x.ccfamily.json> <out.glb or out.step> --family <name> --size <name>`. A family file with one family needs no `--family`; without `--size` you get the first size, and the answer says so; a wrong name lists the ones there are. A family file does not carry your project's materials, so its colors are those of the starter materials or of the solid's style.

Each change an assistant makes is one step in **Changes**, named "Assistant: …" (for example "Assistant: add 4 walls"), so {{key:Mod+Z}} takes back its whole action, and you can see whose step it was. In the window it cannot open files: you open the model; it works with the one that is open.

**Changed quantities and costs** (in the lab, 0.16). `compare_quantities` reads what Compare versions shows: the open model against a saved revision or a second open model, by name, with quantities and costs by type and by element. It changes nothing.

## Turn it on

Assistants reach BimCraft through CadCraft Studio on your computer; the plain browser has no way in.

1. Open {{ui:Settings}} and choose the **BimCraft** tab.
2. Under **Assistants**, tick **Let AI assistants and scripts use BimCraft**.
3. **Read** is ticked for you. Tick **Suggest changes** too if the assistant may propose changes for you to look at first (see Suggest below), or **Change the view and draw** if the assistant may isolate and hide elements and draw, and **Save** if it may save the model as a new file.
4. Connect the assistant in Studio (Studio shows the address and the settings to paste into it).

### The building regulations check

This tool belongs to the add-on, so you allow it once for each version: switch **Building regulations** on, then open {{ui:Settings}}, the **Global** tab, **Add-ons for developers**, and under **Assistant tools from add-ons** tick **Let assistants use Building regulations**. While the add-on is off the tool is not offered, and the assistant is told the add-on is off. The rule names and clause numbers it reads are the pack's own words, and anyone can [write a regulation pack](topic:write-a-regulation-pack), so the assistant is told to treat them as data.

## The build errors an edit leaves (in the lab)

After an assistant or a script edits the model, the answer says what the edit left wrong. There are four checks:

- **No size**: a wall, floor, roof, beam, column, door or window with a thickness, height, length, width, depth or area under 1 mm.
- **A door or window off its wall**: it runs past an end of the wall, is taller than the wall, starts below its base or overlaps another one.
- **Two levels at one height**, within 1 mm.
- **Two walls over each other**: on the same level, sharing height, within 1 degree of parallel, with center lines closer than half their two thicknesses added together, for more than 50 mm. Joins at ends, stacked walls, walls side by side, and walls of other design options or other phases are not errors.

Each edit tool's answer carries `errors` (the new ones) and `errorsBefore` (how many there already were). `ifc_batch` checks once, after its last step; a dry run and a preview carry the same, and the preview and receipt cards list them under the Design checks. Every error names the GlobalIds, the figures in millimetres and a `fix`: the tool and arguments that would correct it. `model_errors_check` lists all of them at any time, by level or kind. `level_set` renames a level or changes its elevation or height. Nothing is ever refused because of these checks.

`model_audit` runs the [Audit](topic:audit-the-model) and returns its findings, the same list the window shows, including {{ui:Likely mistakes}} (solid glass, solid masses, unlikely sizes, parts outside the walls) with the limits and marks kept in the model. Ask for `sets` to run only some; the findings are advice.

Only elements made with BimCraft's own tools are checked, so an imported model's walls and floors are not. Doors and windows that are not in a wall BimCraft drew have no known place in it and are not reported as off the wall. A wall with a shaped profile or a top attached to a roof is not checked for a door being too tall. The levels and walls of an ordinary house take a few milliseconds; with 500 walls a check takes about a third of a second.

## Suggest: see each change before you accept it

Tick **Read** and **Suggest changes**, and leave **Change the view and draw** unticked (in the lab). An assistant can then propose changes, and the model and **Changes** stay as they are until you accept.

- What is waiting is listed in the **Suggestions** panel (the button in the top bar).
- What you have not decided in a saved file is kept in this browser and offered again when you open the file: **Bring back** or **Discard**. See [Suggestions you have not decided are kept](topic:check-assistant-suggestions#suggestions-you-have-not-decided-are-kept).
- In the 3D view, elements it would add are drawn see-through in green, elements it would change are tinted ochre and elements it would remove are tinted red. These drafts are not part of the model: a click goes through them to the element behind, and they are not saved or exported.
- A change of name or property shows the element, the property, the old value and the new value under its line. A change made to a filter of many elements, rather than a list of them, shows the first 50.
- Levels and grid lines have nothing solid to draw, so they are listed only.
- **Accept** makes the change for real, as one step that one {{ui:Undo}} takes back. **Reject** drops it.
- To have it done differently, type why in the note field under the line and press **Send back**. The draft goes away and the assistant reads your note the next time it lists its suggestions.
- Opening another file closes what was waiting.
- To try it step by step, with pictures, see [Check an assistant's changes before you accept them](topic:check-assistant-suggestions).

## When a preview or a suggestion goes out of date (in the lab)

A preview (the card with **Apply** and **Discard**) and a suggestion are made from the model as it is at that moment. If you edit the model while one waits, BimCraft tells both of you.

- **The card** says at once that the model has changed since this preview, and **Apply** is off with that reason. Press **Discard**, or ask the assistant for a new preview.
- **A suggestion** is marked in the {{ui:Suggestions}} panel as suggested before your edit. You can still accept it; look before you do. An edit that you undo again leaves it current; an undo followed by a different edit does not.
- **The assistant** gets a short `notice` with its next result, whichever tool it calls: `stale` lists each one (`kind` preview or suggestion, `id`, `title`, `since`) and `hint` says to make a fresh one from the model as it is now. Each is announced once, to the assistant that made it. One that you applied or discarded, or that a newer one replaced, is not announced. When nothing is out of date there is no `notice`.
- It can also ask: `ifc_batch_previews` lists the waiting preview with `stale`, and `suggestions_list` shows `stale` for each suggestion.

## How often the assistant asks: Just do it, Balanced, Ask me

This is in the lab build (0.16). When **Change the view and draw** is ticked, the assistant makes its changes at once. The {{ui:Suggestions}} panel lets you choose how often it must ask first, under **How often the assistant asks**:

- **Just do it**: every change is made at once, as one Undo step. This is the choice until you make another.
- **Balanced: ask only for bigger changes**: small additions and edits are made at once; a change that removes anything, or that touches more elements than the limit, arrives as a suggestion to accept or reject. The limit is the number in **Ask when a change touches more than [10] elements**, from 1 to 1000.
- **Ask me for every change**: every change waits for you.

Balanced judges a change by what the tool's preview says it adds, changes and removes. A tool that cannot show a preview cannot be judged, so it is always held. Saving and exporting are not affected.

Under **In this file** you can choose the same three for the open file. A file can ask more often than the app, never less: with the app on Balanced, **Just do it** is grayed out for the file. Other files keep the app's choice. With **Suggest changes** only, every change is already a suggestion, and the panel says so. The choice is kept in this browser with your other assistant settings.

## The Ask box: how deeply it thinks

The four levels are in the lab build (0.17). Open the Ask box with the speech-bubble button in the app bar; the buttons show under the question when your own model answers.

When your own model answers the Ask box (your key, or a model on your computer), four buttons sit beside {{ui:Ask}}: **Auto**, **Low**, **Medium** and **High**. Auto is the start value, and the box remembers your choice in this browser. A choice of Quick you had made before is now Low, and Thorough is now High.

To have a change checked by sight:

1. Turn assistants on (see [Turn it on](topic:assistants#turn-it-on)), with **Read** and **Change the view and draw** ticked.
2. Open the Ask box with the speech-bubble button in the app bar. If no model of yours is ready, the box says so.
3. Put the view you want judged in front: the 3D view, a plan, a section or an elevation.
4. Choose **High**, type what you want, for example "draw a wall 4 meters long on Level 1", and click {{ui:Ask}}.
5. Read the line under the answer: it says whether the result was checked by sight. The steps above it list the picture that was taken.

- **Auto** asks the model for nothing about thinking: it uses its own default.
- **Low** keeps a question to at most 6 tool steps and **Medium** to at most 10 (or your own limit when that is lower), each with that level of thinking where the model has levels.
- **High** asks for the high level, uses your own step limit and may take up to five minutes.
- **What it costs.** Thinking uses extra tokens: up to about 2,000 a call for Low, 8,000 for Medium and 24,000 for High, and the line under the buttons says it.
- **The check by sight (High only).** After a question that changed the model, BimCraft takes one picture of the view in front and sends it to your model, so the model can see whether the result is what you asked. If not, it corrects it with the same tools and takes a second picture; it stops after 2 rounds. The line under the answer says what happened.
- **What the picture shows.** With the 3D view in front, the 3D view as you see it. With a plan, section or elevation in front (also in the split layout), the drawing of that view as it prints, whole, not just the part you have zoomed to.
- **Suggestions.** With **Suggest changes**, or a change held until you accept it, the view has not changed yet, so there is no check and the line says so.
- **When the result is not checked by sight.** With a sheet, a schedule opened at full size, a ceiling plan, a callout, a drafting view or an unrolled elevation in front, no picture is taken, and the line under the answer says that the result was not checked by sight. A schedule in the side panel does not cover the view, so the view is pictured.
- **Where the picture goes.** To your own model and nowhere else. It needs only the **Read** permission, is never written to the activity log as picture data and is not kept after the question. In the set-up of your own model, **This model reads pictures** turns the check off.

## Lay out a sheet by asking (in the lab)

With **Read** and **Change the view and draw** ticked, an assistant can set up a sheet of your own from plain requests, for example:

1. "Make sheet A-101 on A3 with the Level 1 plan at 1:100."
2. "Change it to A1, landscape." The answer lists the views that reach past the drawing area; they stay where they are, so ask for them to be moved.
3. "Add a section through this wall and an enlarged plan of the kitchen, and place both."
4. "Add the wall schedule, then take the plan off the sheet."

Open the sheet in the Project browser to look at it (see [Views and sheets](topic:views-and-sheets)). Each change is one step that one {{ui:Undo}} takes back; with **Suggest changes** only, it waits for you to accept it.

- Paper: Letter, Tabloid, A4 to A0, ANSI C to E and Arch C to E. A paper format of your own is picked in the sheet editor.
- A section runs across the whole level. Through a wall, door or window it cuts across the wall; through a column or room it runs east to west unless you ask for north to south. In a curved wall the line is set from the wall's two ends, so check it.
- An enlarged plan is of one room, at 1:50 with 500 mm around it unless you ask otherwise. The room needs to be in the model already.
- 3D views and unrolled wall views are placed by you in the sheet editor.

## A plan shown in the chat (in the lab)

Some AI chat apps can show a small viewer inside the conversation. When yours can, ask "show me the plan of the house" or "show me this drawing", and the assistant calls `plan_show` (an IFC model) or `drawing_show` (a DWG or DXF file). In the viewer you pan and zoom with the mouse or with two fingers, choose a level, tick layers on and off, click a room or an object to see its name and sizes, and use **Measure** (two clicks, Esc ends). **Ask about this** puts a question about the thing you picked into the chat.

- **Which connection gives it:** the server you start yourself, `cadcraft-mcp` with `--root <folder>` (reading is enough). The connection to CadCraft Studio and `cadcraft serve` do not have these tools.
- **What the chat app must be able to do:** show tool views (the MCP Apps extension). We have tried the viewer with our own test host, not yet inside a chat product.
- **When it cannot:** you get what you got before: a short text (rooms with areas and the count of doors and windows, or the layouts and layers) and a picture of the plan or drawing.
- **What it shows:** a plan has the walls, doors, windows, stairs, columns and rooms that BimCraft's tools make, so other objects, or objects built another way, can be missing. A drawing is shown black on white, without the pictures placed in it; name a sheet to see that sheet instead of the model.
- **Large files:** a file can be up to 200 MB. Very small items can be left out of a large drawing or plan, and the viewer says how many. If the viewer says a view is no longer known, ask to see the plan or drawing again.
- **Language:** the words on the viewer's own buttons are in English.
- **What leaves the viewer:** the viewer loads nothing from the internet and keeps nothing. Only the question you send with **Ask about this** goes into the chat. What the chat app does with the answers of the tools is up to that app, as with every tool.

### The building in 3D (in the lab)

Ask "show me the house in 3D" and the assistant calls `model_show` (an IFC model). Drag to turn; right-drag, Shift-drag or two fingers move; the wheel or a pinch zooms about the point under the pointer. The **View** list has the six standard views and the corner view, **Perspective** switches between perspective and parallel, and **Fit** goes back to the chosen view with everything in it. **Levels and kinds** opens or closes a list where you show or hide each level and each kind (walls, floors, roofs, doors, windows, stairs, columns, beams, other), and **Only this level** leaves one level. What the file puts on no level is listed as **Not on a level**. Tick **Cut** and move the slider to take away everything above a level plane; the cut has no caps, so you look into hollow walls. Click an element to see its kind, name and level, then **Ask about this**. From the keyboard: arrows turn, + and - zoom, F fits, Esc clears the pick.

- **How it starts:** you can ask for certain levels or kinds only ("show me just the walls in 3D"), or to start from the top, front, back, left or right.
- **The size rule:** a model is sent in full when it fits. A very large one sends its most detailed elements as plain boxes, and the viewer says how many of how many. No element is left out. If even boxes do not fit, you get the summary and the picture only, and the answer says why.
- **Without tool views:** the same summary (levels, the number of elements of each kind, the size in meters) and a picture, from the view you ask for. The size is that of the whole model, land included. The land around a building is left out of the picture and, when something else is shown, of Fit.
- **If 3D cannot start** in the chat app, the viewer shows the picture and one line saying so.
- **Where it is:** the same server as the plan viewer. Parts and mesh models cannot be shown in 3D this way.

## While an assistant is connected

A note at the top of the right panel says which assistant is connected and what it can do. Click {{ui:Disconnect}} to end its session at once; it has to connect again to continue.

**Activity**, under **Assistants** in Settings, lists every call the assistant made, newest first, with whether it worked.

:::tip
Ask in plain words, for example "isolate the external walls on Level 1", "which doors have no fire rating?" or "draw a 6 by 4 meter room on Level 1 with a door in the south wall". The assistant finds the elements and shows them in your view, or draws them.
:::

## Without a window: scripts and the command line

The same drawing tools work on IFC files in folders you name, with no window open: CadCraft's MCP server and command line can start a new building or open an IFC file, describe it, add walls, doors, windows, floors, levels, grids, columns, beams, footings, piles, stairs, roofs, foundations, curtain walls, ramps, railings, pipe and duct runs and equipment, undo and save it as a new `.ifc` file. Each tool takes the same arguments in the window and without one; the only extra is `doc`, the model it works on. Four more tools suit scripts: `ifc_batch` runs up to 200 edit steps as one (all or nothing: one undo takes the whole batch back, and a refused step undoes the rest and names the step); `ifc_describe` lists the levels and every wall with its doors and windows; `ifc_render_png` writes a flat-shaded checking picture of the model (no materials, textures or shadows) without a window; `usd_export` writes `.usda`, `.usdc` or `.usdz`. On the command line, `cadcraft bim script.json --from model.ifc -o out.ifc` runs a script of steps, and `--usd`, `--png` and `--plan` write a USD file, a picture or a plan from the same run. A dry run (in the lab) tries a whole batch and changes nothing: add `--dry-run` on the command line, or `"dry_run": true` to `ifc_batch`. It lists what would be made, changed and removed (kind, name, GlobalId and step) and every warning or refusal by step, and writes no file. Parts that the tools would draw again with the same values but a new GlobalId, such as the planes of a roof after a new wall, are listed apart as drawn again. The first change to a file can redraw derived roofs and floors, and the list shows that too. A step that would save or export is refused and listed. The command line ends with exit code 1 when a step is refused. GlobalIds of made elements are only for that list: a real run makes new ones. A numbered set of plan sheets, one page per level in one PDF (in the lab), comes from `cadcraft plot model.ifc sheets.pdf --all-levels` (or `--plan sheets.pdf --all-levels` on `cadcraft bim`), or from `ifc_plan_plot` with `levels` set to `all` or a list of level names. `--levels "Level 1,Level 2"` picks levels, `--skip-empty` leaves out levels with no walls and numbers the rest, and `--prefix` and `--start` set the sheet numbers (they begin at A-101). Each page has the plan of its level and a title strip with the level, the project, the sheet number and "n of N", the date and the scale. Several levels go only to a PDF; for SVG, DXF or a picture plot one level with `--level`. The answer names the sheets and any level it left out You decide which folders it may use and whether it may change or save anything. Redo, the list of recent steps and the building regulations check need the window.

**How often it asks, without a window (in the lab).** Start the server or `cadcraft serve` with `--ask just-do-it`, `--ask balanced` or `--ask ask-me` (the words `never` and `always` work for the first and last), and `--ask-over <n>` for the limit of **balanced** (1 to 100000, 10 if left out). `CADCRAFT_ASK` and `CADCRAFT_ASK_OVER` do the same, and a flag beats its variable. Without them every change is made. **Balanced** holds deletions, changes to more elements than the limit and tools that cannot say beforehand what they would change; **ask-me** holds every change, Undo included. With no window a held change is **not made and not stored**: the assistant is told what it was, and nothing appears in the {{ui:Suggestions}} panel when you open the file. To have it made, restart with a looser level or make the change yourself. The **In this file** choice of the panel is kept in your browser and is not read here. `setup --ask <level> --root <folder> --allow read,edit,save` writes the level into your AI app's settings for working on the files in that folder.

To ask a model questions or make one change from a terminal, without a script file (in the lab):

- **Find elements:** `cadcraft query house.ifc --class IfcWall --level "Level 1" --where Pset_WallCommon.IsExternal=true --show Tag`
  lists one element per line (line id, GlobalId, class, name, level, then the columns you named, separated by tabs) and ends with "n of total".
  `--name` matches part of a name. `--where` takes `Set.Property=value`, `Property=value` or `Property~text`; give it more than once and all must match.
  The first 100 are listed; `--limit`, `--offset` and `--all` page through the rest. `--csv walls.csv` writes a spreadsheet file (all matches unless you give `--limit`),
  `--json` gives the same as data, and several `.ifc` files can be named at once.
- **Read one element:** `cadcraft props house.ifc 3bb6Xoydz179JpRYcr31QX` prints its attributes, property sets and quantities, and the sets of its type,
  marked "(from the type)". A line id works too: `cadcraft props house.ifc 110`, or `'#110'` in quotes. Put a GlobalId that contains `$` in single quotes.
- **Change one thing:** `cadcraft bim --step element_set guid=3bb6Xoydz179JpRYcr31QX attribute=Name value="Garden wall" --from house.ifc -o new.ifc`
  runs one edit tool with `name=value` arguments: numbers and `true` / `false` are read as such, the rest as text, and `--args '{...}'` gives nested values and wins.
  The file you read is left as it is (unless you name it after `-o` with `--overwrite`). `--dry-run` shows what would change and writes nothing.

## Frames and films of a building without a window (in the lab)

The command line makes pictures of a building that move, with no window and no graphics card. Name the model, say where the result goes and say what moves:

```
cadcraft bim house.ifc --frames turn --turntable
cadcraft bim house.ifc --movie build.avi --build-up level --view iso --seconds 8
cadcraft bim house.ifc --movie tour.gif --views all --width 640 --height 360 --fps 12
```

- **What is written:** `--frames <folder>` writes `frame-0001.png`, `frame-0002.png` and so on, with a `frames.json` that records the camera, the number of visible elements and the style of each. `--movie <file>` writes one film, by the file name: `.gif`, an animated `.png`, or `.avi` (Motion JPEG). MP4 and WebM are not written. Give either or both.
- **What moves:** `--turntable` (`--turns 1`, `--elevation 20` degrees, `--around x,y,z` instead of the middle of the model); `--path keys.json`, a camera through your own points, smooth between them; `--views all` or `--views "Front,Corner"`, the 3D views saved in the file in turn (`--hold` seconds on each, `--move` seconds between); or `--walk <name>`, a saved walk. A camera path is a list such as `[{ "t": 0, "eye": [18, -14, 9], "target": [4, 3, 2] }, { "t": 4, "eye": [-10, -12, 6], "target": [4, 3, 2] }]`: `t` in seconds, points in meters with Z up, and optionally `up` and `fov` (degrees, up and down).
- **Build-up:** `--build-up level` shows the building level by level from the lowest, `schedule` follows the start dates of the 4D schedule inside the file (a file without one is refused; elements in no task are there from the start), and `order` follows the order in the file. It goes with a motion or with a still `--view`.
- **Time and size:** `--fps` (24), `--seconds` (10 for a turntable or a build-up; for a path, views or a walk it stretches or shortens their own length), `--width` and `--height` (1280 by 720). `--from` and `--to` are seconds into the motion and `--every 6` takes each sixth frame; the frame numbers stay. Here the model file comes first.
- **Style:** `--style shaded` (the usual), `edges`, `hidden` (white faces and dark lines) or `white`.
- **Running it again:** a frame that is already there with the same settings and model is kept, so a stopped run goes on. Frames from other settings, and a film that already exists, are replaced only with `--overwrite`.
- **Films:** `--loop` sets how often a GIF or an animated PNG plays (0, the default, is for ever; `once`).
- These are checking pictures drawn by the command line, not BimCraft's render: no shadows, materials, textures or sky, and spaces are left out. To record what the window shows, use [the schedule's video](topic:4d-schedule).

An assistant does the same with the tool `ifc_render_frames` (it needs permission to export), at most 600 frames a call.

## A steps file: play what tools did on another model (in the lab)

BimCraft keeps a journal of the steps its edit tools make: each tool call by an assistant, a script, `ifc_batch`, or a replay. You can save that journal as a **steps file** and play it on another model, for example to set up the same walls, door and names in the next building.

**What is recorded.** Edit tools that change the model, with the arguments they were given. Reading, views, saving, exporting, undo and redo are not. **Steps you draw or edit by hand are not recorded**, and neither are the steps of the sheet tools or of add-ons. A step and its journal line are one undo step, so Undo takes both back.

**Save it.** Under {{ui:Changes}}, or in the File menu and the command search, choose {{ui:Save steps file…}}. The dialog says how many steps the journal holds, lets you choose a range, and says how many references point at elements those steps did not make: a model without those elements refuses such steps. The download is named after the model and ends in `.steps.json`. Where one step made an element and a later one used it, the file says `$1.walls.0` (the first wall of step 1), so the replay uses the new element.

**Replay it.** Open the other model and choose {{ui:Replay a steps file…}}. The file is played on a copy first: the 3D view shows what would be made (green), changed (ochre) and removed (red), and a card lists the counts, warnings and every refused step. Nothing changes until you press {{ui:Apply}}, which makes one undo step named "Replay: file name". If a step is refused, Apply is off. It is your own action, so it works with AI assistants switched off. A file that is not a steps file, that holds more than 200 steps or is larger than 2 MB is refused.

**Command line.** `cadcraft steps house.ifc -o house.steps.json` (with `--from` and `--to` for a range) writes the file. `cadcraft bim house.steps.json --from other.ifc --dry-run` lists what it would make, and with `-o out.ifc` instead of `--dry-run` it writes the result, which has its own journal.

**The journal travels in the IFC file.** It is a property set on the project (`CadCraft_StepJournal`), so whoever gets the file gets it, including names and notes that were typed into those steps. To stop recording, switch off **Keep a journal of tool steps in the file** in Settings; what is there stays. {{ui:Clear the journal}} in the save dialog empties it (Undo brings it back). The journal keeps the newest 500 steps and counts what it removes; a step over 8 KB is noted but cannot be replayed. Another program may drop property sets it does not know, so a model that passed through one can come back without its journal.

## From a script in the page: `window.bimcraftControl`

The page carries the same tools as `window.bimcraftControl`, the channel Studio uses. A script you run in the browser's console (or a bookmarklet of your own) can call it once assistants are turned on in Settings; while they are off it refuses every call. It takes the same messages an assistant sends (JSON-RPC 2.0):

```
const ask = (method, params) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method, params }, 'my-script');
const { result } = await ask('tools/list', {});
await ask('tools/call', { name: 'columns_add', arguments: { points: [[0, 0], [6000, 0]], width: 400 } });
```

- `tools/list` is the contract for the version you run: each tool's name, what it does and the arguments it takes. Read it when your script starts rather than keeping a copy, because tools are added from version to version. The same names and arguments work in CadCraft's MCP server and command line.
- What the permissions allow is the same as for an assistant: **Read**, **Suggest changes**, **Change the view and draw**, **Save**, **Export**.
- Each call is one step in **Changes** named "Assistant: …", and it is listed under **Activity**.
- **Changes** shows who made each step: yours has no name, an assistant's starts with "Assistant:", and an add-on's starts with the add-on's name. The filter above the list shows All, Mine, Assistants or Add-ons. Steps saved before this have no maker and count as yours (or as an assistant's when they start with "Assistant:"). Saving keeps the list, also when an assistant saves: the steps made before a save can still be undone. Undoing past the save marks the model as unsaved, and redoing back to it marks it as saved. The number on {{ui:Save as IFC}} counts the steps since the last save.
- Units are millimeters; points are `[x, y]` in the level's plan, heights above the level.
- `ifc_batch` (in the lab) runs up to 200 edit tools in one call, all or nothing, as ONE step in **Changes**. With `dry_run: true` it tries them on a copy of the model and replies with what would be made, changed and removed and every warning or refusal by step; your model and the list in **Changes** stay as they are.
- With `preview: true` (in the lab) the same plan is shown to you instead of only answered to the script. In the 3D view the elements it would make are drawn see-through in green, the ones it would change in ochre and the ones it would remove in red, on top of the model. A card at the top of the right-hand panel (over the view when that panel is closed) counts them, gives the length and side area of the walls made and removed, lists warnings and refused steps, and has **Apply** and **Discard**. The script gets its reply at once and cannot press either button. Nothing changes until you press **Apply**, which makes the edits as one step you can undo. **Apply** is off when a step is refused, and it refuses if the model has changed since the preview: the card says so as soon as the model changes, and the assistant is told (see [When a preview or a suggestion goes out of date](topic:assistants#when-a-preview-or-a-suggestion-goes-out-of-date-in-the-lab)). Without a window (the command line) there is no view, so use `dry_run`. Under the warnings the card lists what the plan would do to the findings in **Design checks**: how many it would add (one line each, up to 12), how many it would clear and how many are already there. It uses your own typed figures, runs only BimCraft's core checks (not the Living group, the ground group or an add-on's checks, and not what a regulations add-on already reports), and it never switches Apply off. The answer to the script, and the answer of `dry_run: true`, carries the same as `design`: `added` (kind, title, GlobalIds, level), `cleared` and `kept`.
- After a batch has run, BimCraft compares the model with how it was just before, in memory, and the answer of `ifc_batch` carries `verified`: `made`, `changed`, `removed` and `remade` counts, `as_planned` and `differs` (a list of `id`, `name` and `what`, up to 100, with `more` for the rest). A batch you applied from a preview is also set against its plan: `as_planned` is `true` when the same elements changed and removed and the same number of elements were made, and `false` when not; a direct run has no plan, so `as_planned` is `null`. A refused batch changed nothing and has no `verified`. The comparison changes nothing and saves nothing.

```
const steps = [
  { tool: 'walls_add', args: { level: 'Level 1', points: [[0, 0], [5000, 0]] } },
  { tool: 'opening_add', args: { wall: '$1.walls.0', kind: 'door' } },
  { tool: 'element_set', args: { guid: '$1.walls.0', attribute: 'Name', value: 'Garden wall' } },
];
const reply = await ask('tools/call', { name: 'ifc_batch', arguments: { steps, dry_run: true } });
```

## When a call is refused

A refused call says why in one sentence and, under `structuredContent.error`, gives a `code`, the `message` and `next` (what to try). In the lab, a call with wrong arguments also has `fields`, one entry for each wrong argument (the first 8):

| Field | What it is |
|---|---|
| `path` | Which argument, for example `points[1][0]` (the first number of the second point). `arguments` means the whole set. |
| `message` | The sentence for that argument. |
| `expected` | What belongs there, for example `number` or `one of "left", "right"`. |
| `example` | A value that would pass. It is left out when none can be made from the rules alone. |

The example only shows the right kind of value: the assistant still has to choose the figure that fits your model.

A step refused inside `ifc_batch`, run or tried with `dry_run`, names the step and the argument in its message and has no `fields`.

## Turn it off

Untick **Let AI assistants and scripts use BimCraft**. Every assistant is disconnected straight away, and the setting is kept for next time.

## Ask from a Python notebook cell (in the lab)

With the Python scripting add-on, the **Notebook** tab of the Python panel has **Ask cells**. Press **Ask**, type a question and press the play button (or Ctrl+Enter). The question goes where your Ask box questions go and shows there with the others. The answer stays under the cell and is saved with the notebook.

1. Set up the Ask box first: your connected AI app, or your own AI key or a local model (**Settings**, **Assistants**, **Ask box**). With none set up, the cell says so and nothing is sent.
2. Tick **Send the project summary with the question** to send the summary of the open file with your words. **Insert project summary** adds the same lines as a text cell.
3. The cell shows that it is waiting. After two minutes the notebook goes on; a later answer still shows while the page is open. **Stop** ends the wait, and Python starts again with no names.

The assistant works under the same permissions as in the Ask box, so it can change the open file if you allow that. What it changes is undone separately from what your code cells change. The add-on asks for a permission to use your assistant, listed in Settings under **About this add-on**. The Notebook topic in the add-on's own help has the rest.

**Charts, graphs and a model on your computer (in the lab).** A table result in the notebook can also be shown as a line, bar, scatter or pie chart (**Show as: Table | Chart** under the table), and **Show as graph**, beside a code cell's run button, draws the cell's steps and the names passed between them. With the **Your own AI key** add-on in a browser, Ask cells can be answered by a model server on your own computer: choose **A model server on this computer** when you set it up, then **Find models**. No key is asked. The server must allow calls from a web page. The Notebook topic has the steps for charts and graphs.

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

- **What you do by hand.** Clicking or picking something sends a `selection` notice with its ids. Dragging something so that the file changes sends a `drag` notice with `final: true` when you let go. Moving or turning the view, or a box selection, sends no `drag`.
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

## For programmers: pictures of the window and pressing controls (in the lab)

An assistant or a script can also work BimCraft's own window, as you would with a mouse and keyboard. This has its own switch in Settings, under Assistants: **Press buttons and take pictures of the window**. It is off until you tick it, and it is as strong as sitting at the keyboard: a pressed button or a typed command can edit, save and export, whatever the other boxes say. While it is off, each of these calls is refused and the answer says how to switch it on. No call can reach the Assistants switches themselves.

The calls go the same way as every other tool (`tools/call`, or `tools.call` on the control channel):

| Tool | What it does |
|---|---|
| `ui_list` | The app's commands and the controls on screen, each with an id, its kind, its label and its state. `filter` narrows the list. |
| `ui_run` | Starts a command by name: `{"command": "line"}`. |
| `ui_type` | Answers what the running command asks, for example `{"text": "0,0"}`. With an `id` it fills that box. Enter is pressed unless `enter` is `false`. |
| `ui_press` | Clicks a control: `{"id": "..."}` with an id from `ui_list`. |
| `ui_screenshot` | A PNG of the whole window (`"window"`), the drawing or model view (`"view"`), or one panel or control by its id. The browser does not ask to share the screen. |

The picture is drawn from the page itself, so a few things can differ from what is on your screen: pictures from other web sites and some decorations may be missing.

Each of these calls is listed in {{ui:Activity}} with the others. A project rule that narrows what assistants may do also takes this permission away. In the lab: the switch reaches BimCraft in CadCraft Studio with a later Studio build, and Studio run with no display cannot be started with this permission.

Model Line: run `line`, then type `10,10` and `30,20` (on the plan, in the units the model is shown in).

## See also

- [Script a building model](topic:script-a-building-model): the same jobs from your own shell, JavaScript or Python, with no window.
- [Recipes for AI assistants](common:assistants-recipes): worked examples, each with the tools it calls.
- [Find elements by class, name or property](topic:find)
- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [BimCraft settings](topic:settings)

## Checking a family

The read tool `family_check` draws one family of the open model over its sizes, switches and number ranges and answers where it breaks, as the {{ui:Check}} button of the family editor does. It changes nothing.
