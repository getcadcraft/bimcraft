---
title: Show a model in a web page
summary: Put a building model inside another web page, to look at or to edit, and let the page around it talk to the model by messages and keep what you save.
section: tasks
order: 96
keywords: embed, frame, iframe, web page, website, host page, postmessage, messages, script tag, look only, view only, edit in a frame, edit mode, save back to the page, host contract, viewer in a page, embed-host, BimCraftEmbed, GlobalId, saved views, share link, link with the model, copy a link, snippet, nothing uploaded, read-only link, send a model
---

BimCraft can sit inside another web page as a **frame** that shows a building model to look at, or the full editor. The page around it can send it a few simple messages, hears what is picked, and gets the model back when you save. This is in the lab build first, on pages that people with a lab sign-in open. Nothing is public until the owner of the site publishes it.

## What a frame to look at shows

- The model in 3D, with orbit, pan and zoom.
- A small bar: {{ui:Fit}}, {{ui:Levels}}, {{ui:Views}} (the model's saved views), {{ui:Hide}}, {{ui:Isolate}}, {{ui:Show all}}, {{ui:Section}} and {{ui:Measure}}.
- A card with the properties of the picked element, to read only.
- No app bar, no toolbars, no side panels, no start page, no sample offer, and no add-ons.

A key, a tool or an assistant tool that would change the model does nothing, and the frame says "This model is open to look at". A connected assistant can only use the tools that read. A file dropped on the frame is refused. Nothing is kept for recovery. Only building models open here; a drawing is refused.

## One frame tag

```
<iframe src="/lab/bimcraft?embed=view&src=https://your.site/house.ifc" allow="fullscreen"></iframe>
```

| Part of the address | Meaning |
|---|---|
| `embed` | `view` to look, `edit` to edit. `1` belongs to SuperCad Studio and is not a frame mode. |
| `allow` | `edit`: a frame that starts in `view` may be switched to edit by a message. Without it, and without `embed=edit`, a frame can never become an editor. |
| `download` | `1`: a page may ask for the model (`get`) while the frame is only looking. |
| `drop` | `1`: in an editing frame, the person may open a file of their own (drop it in, or the Open button). |
| `src` | The model's address. The visitor's browser fetches it with no cookies, http or https only, up to 150 MB. A file on another site needs that site to allow it (CORS). |
| `name` | The file name to show, when the address does not end in one. |
| `view` | The name of a saved view to go to after opening. |

The model is read in the visitor's browser. It is not uploaded.

## A link that holds the model

{{ui:File}} › {{ui:Copy a link with the model}} (also a button in the left panel, beside {{ui:Save a copy for a party…}}, under the model tree) packs the open model into a web address. Whoever opens the address sees the model. No file has to sit on a server.

- **What is in the link:** the model as Save writes it, packed smaller, with its file name. All of it follows the `#` of the address, which a browser never sends to a server: nothing is uploaded. Anyone who has the link can see the model, so send it as you would send the file.
- **Leave out what a viewer does not need** is on at first: the tool steps and earlier model copies kept in the file, notes private to a party, types and materials nothing uses, and very large pictures. The window says what was left out. The model on screen is not changed. Turn it off and the link holds the file as Save writes it, private notes included.
- **Length:** the window shows the number of characters. Up to 2,000 works everywhere. Up to 32,000 works in browsers, but some chat and mail programs cut it. A longer link is for browsers only, pasted by hand into the address bar. A link that would be over 1,500,000 characters, or a model over 20 MB, is refused: put the file on a server and use a frame that points at it (below).
- **Copy link** copies the address. **Copy snippet** copies one frame tag with the link in it, for a web page that may hold the frame (see [What the site owner must set](topic:model-in-a-web-page#what-the-site-owner-must-set)).

The link opens to look at, in its own window or in a frame: orbit, {{ui:Walk}}, {{ui:Levels}}, {{ui:Views}}, {{ui:Section}}, {{ui:Measure}}, {{ui:Hide}}, {{ui:Isolate}} and the properties of a picked element. There are no editing tools, documents, live sessions or assistants. {{ui:Save a copy}} writes the IFC file the link holds. A link that lost its end says how many characters it has and how many it should have; copy it again in one piece.

An assistant or the command line can do the same with the tools `share_link_make` and `share_link_read`. Like the frame, this is in the lab build first, on pages that people with a lab sign-in open.

## One script line

```
<div id="model" style="height:480px"></div>
<script src="https://YOUR-BIMCRAFT/assets/apps/bimcraft/dev/embed-host.js" data-bimcraft-embed
        data-src="https://your.site/house.ifc" data-target="#model"></script>
```

The script makes the frame (`data-src`, `data-name`, `data-view`, `data-target`, and `data-app-url` for where the app lives) and gives the page `BimCraftEmbed`. For a frame you wrote yourself, `BimCraftEmbed.attach(iframe)` returns the same object. Every call returns a promise and gives up after 30 seconds.

## Edit mode

An editing frame (`embed=edit`) is the whole editor: the modeling tools, undo and redo, properties, levels, plan and 3D, views, sheets and schedules. What leaves the frame or the visit is off: no recovery offer and nothing kept for recovery, no files from the desktop, no live sessions, no hand-off from another app, no account or cloud panels, no add-ons, and no settings or layouts written to this browser. A model file of your own does not open unless the address has `drop=1`.

{{ui:Save}}, Save as and the save keys download nothing. The frame hands the file to your page as bytes, with its name and format (IFC, or ifcXML if you ask for it), and waits for your answer. When your page answers, the model counts as saved. If it does not answer within 30 seconds, or answers no, the frame says the page did not take the file and the model stays unsaved. Exports you make in the frame (a table as CSV, a PDF) come to your page the same way, with their own ending as the format. There is no "leave this page?" prompt inside a frame: your page is told when the model has unsaved changes (`changed`) and decides.

A page that frames with `embed=view&allow=edit`, or `embed=edit`, can switch between looking and editing with the `mode` message without loading the model again. Undo history is kept, and a tool that is open is ended first. A connected assistant in an editing frame keeps the permissions you set; while the frame only looks, it has the reading tools.

## One script line, and by hand

```
<div id="model" style="height:480px"></div>
<script src="https://YOUR-BIMCRAFT/assets/apps/bimcraft/dev/embed-host.js" data-bimcraft-embed
        data-src="https://your.site/house.ifc" data-target="#model"></script>
```

The script makes the frame (`data-src`, `data-name`, `data-view`, `data-target`, `data-mode="edit"`, and `data-app-url` for where the app lives) and gives the page `BimCraftEmbed`. For a frame you wrote yourself, `BimCraftEmbed.attach(iframe)` returns the same object. To edit:

```
var h = BimCraftEmbed.edit(document.querySelector('#model'), { src: 'https://your.site/house.ifc' });
h.onSave(function (file) { keep(file.bytes, file.name); });   // return false to refuse
h.on('changed', function (m) { saveButton.disabled = !m.dirty; });
h.getModel().then(function (file) { /* file.bytes, file.name */ });
h.setMode('view');
```

The object also has `open(address or bytes, name)`, `fit()`, `levels()`, `views()`, `view(id)`, `getCamera()`, `setCamera(camera)`, `select(ids)`, `hide(ids)`, `isolate(ids)`, `showAll()`, `on(type, fn)` and `destroy()`. Every call returns a promise.

## The host contract

This is everything a page needs to host the editor without using our script. The same list ships as `embed-contract.json`, and `embed-check.js` runs it against a frame and reports pass or fail for each message.

### The envelope

Every message, in both directions, is one object sent with `postMessage`: `{ cadcraft: 'embed', v: 2, id, type, ... }`. `v` is the protocol version (2, and 1 is still spoken for looking). `id` is a string or number you choose, or `null`; the answer to your message carries the same `id`. Name the frame's origin when you post (never `'*'`), and believe a message only when its `source` is your frame's window and its `origin` is the app's.

### A normal visit

1. Make the frame: `<iframe src=".../lab/bimcraft?embed=edit&src=...">`.
2. Wait for `ready`. When it does not come by itself, send `hello` every half second until it does.
3. Open a model with `src` in the address, or send `open`. The frame answers and says `opened`.
4. The person edits. The frame says `changed` with `dirty: true`.
5. The person presses {{ui:Save}}. The frame sends `save` with a number `n` and the bytes.
6. Keep the bytes and answer `{ cadcraft: 'embed', v: 2, id: null, type: 'saved', n: n, ok: true }`. The frame says `changed` with `dirty: false`.

<!-- contract:begin -->
### From your page to the frame

| Message | Modes | What it does | Fields | Answer | Error codes |
|---|---|---|---|---|---|
| `hello` | view, edit | Asks the frame to say ready. Send it until you hear ready. | none | ready | version |
| `open` | view, edit | Opens a model in place of the one in the frame. Give url or bytes, not both. The frame may first ask the person a question (a length unit, unsaved changes). | `url` (string, may be left out: an http or https address, fetched by the visitor's browser with no cookies); `bytes` (ArrayBuffer, may be left out: the file itself; at most 157286400 bytes); `name` (string, may be left out: the file name, at most 255 characters); `saveFormat` (string, may be left out: what Save hands over: ifc or ifcxml (ifc by default)) | ack (name, elements, levels, views), and an opened message | bad, toobig, fetch, format, refused, version |
| `fit` | view, edit | Shows the whole model. | none | ack | bad |
| `levels` | view, edit | Asks for the levels. | none | levels | bad |
| `views` | view, edit | Asks for the saved views. | none | views | bad |
| `view` | view, edit | Goes to a saved view. | `view` (string: the id of a saved view, at most 255 characters) | ack, and a view message | bad |
| `camera` | view, edit | Asks where the camera is. | none | camera | bad |
| `setCamera` | view, edit | Moves the camera. | `eye` (array: three numbers, in metres in the model's own coordinates, Z up, each within 1000000000); `target` (array: three numbers, in metres in the model's own coordinates, Z up, each within 1000000000); `up` (array, may be left out: three numbers, in metres in the model's own coordinates, Z up, each within 1000000000); `fov` (number, may be left out: degrees, over 1 and under 170) | ack | bad |
| `select` | view, edit | Selects elements. | `ids` (array of strings: at most 5000 element ids, each 1 to 64 characters) | ack (count) | bad |
| `hide` | view, edit | Hides elements. | `ids` (array of strings: at most 5000 element ids, each 1 to 64 characters) | ack (count) | bad |
| `isolate` | view, edit | Shows only these elements. | `ids` (array of strings: at most 5000 element ids, each 1 to 64 characters) | ack (count) | bad |
| `showAll` | view, edit | Shows everything again. | none | ack | bad |
| `mode` | view, edit | Switches between looking and editing without loading the model again. Only a frame whose address allows editing can be switched to edit. | `to` (string: view or edit) | ack (mode) | bad, refused |
| `get` | view, edit | Asks for the model as it is now, without a Save. While looking it needs download=1 in the address. | `format` (string, may be left out: ifc or ifcxml (ifc by default)) | got | bad, refused, toobig |
| `saved` | edit | Your answer to save: you have the file. Without it, within 30 seconds, the frame says the page did not take the file and the model stays unsaved. | `n` (number: the n of the save you are answering); `ok` (boolean, may be left out: false to refuse the file (true by default)) | nothing (error if no such save is waiting) | bad, mode |

### From the frame to your page

| Message | Modes | What it means | Fields |
|---|---|---|---|
| `ready` | view, edit | The frame is listening. Sent when the frame may speak to your page, and in answer to hello. | `mode` (string: view or edit); `canEdit` (boolean: may the mode be switched to edit); `app` (string: bimcraft); `version` (string: the app version); `protocol` (string: cadcraft.embed); `versions` (array: the protocol versions spoken: 1, 2) |
| `opened` | view, edit | A model is on screen. | `name` (string); `elements` (number); `levels` (array: { id, name, on }); `views` (array: { id, name }) |
| `selection` | view, edit | What the person picked. | `ids` (array of strings: at most 200); `count` (number: the true count); `class` (string); `name` (string) |
| `view` | view, edit | The frame went to a saved view. | `view` (string); `name` (string) |
| `error` | view, edit | Something was refused. | `code` (string: unknown, version, mode, refused, bad, fetch, toobig, format, timeout); `message` (string: for the person who writes the page); `of` (string, may be left out: the type that was refused); `versions` (array, may be left out: with code version) |
| `ack` | view, edit | Done. | `of` (string: the type answered) |
| `views` | view, edit | The saved views. | `views` (array: { id, name }, at most 500) |
| `levels` | view, edit | The levels. | `levels` (array: { id, name, on }, at most 500) |
| `camera` | view, edit | The camera. | `eye` (array: three numbers); `target` (array: three numbers); `up` (array: three numbers); `fov` (number: degrees); `units` (string: m); `upAxis` (string: z) |
| `changed` | edit | Editing only: the model has, or no longer has, changes your page has not taken. | `dirty` (boolean) |
| `save` | edit | Editing only: the person saved (or made a file in the frame). Keep the bytes and answer saved. | `n` (number: the number of this save); `name` (string: the file name); `format` (string: ifc or ifcxml, or another file's ending (an export: csv, pdf, ...)); `size` (number: bytes); `bytes` (ArrayBuffer: the file, transferred; at most 157286400 bytes) |
| `got` | view, edit | The answer to get. | `format` (string: ifc or ifcxml); `name` (string); `size` (number: bytes); `bytes` (ArrayBuffer: the file, transferred; at most 157286400 bytes) |
<!-- contract:end -->

An element's id is its IFC **GlobalId**, the same value the properties panel shows. If one id is not in the model, the frame answers `error` with `code: 'bad'` and changes nothing.

### Error codes

| Code | Meaning |
|---|---|
| `unknown` | No such message type. |
| `version` | A protocol version the frame does not speak; the answer lists the ones it does. |
| `mode` | Not available in this mode. |
| `refused` | Not allowed here: a look-only address asked to edit, a model asked for while looking, or a question answered with Cancel. |
| `bad` | A field is missing or wrong. |
| `fetch` | The address could not be fetched. |
| `toobig` | Over 150 MB. |
| `format` | The file is not a building model. |
| `timeout` | No answer in time. |

### Who the frame talks to

The frame answers only the window that holds it, and only when that page's origin is the frame's own or one the site owner listed. A message from anywhere else gets no answer at all, not even an error.

### What the frame never does

It never uploads the model, never downloads a file while framed for editing, never sends a message to "any" origin, never puts anything from a message into its page or its address, never fetches with your cookies, and never turns a look-only frame into an editor because a message asked.

## What the site owner must set

- Without a setting, only a page on the same site can hold the frame, and the frame answers only that page.
- To let another site frame it, the owner lists that site's exact origin (for example `https://your.site`) in the server setting `EMBED_ORIGINS`, separated by commas. `*` is not accepted. The frame answers messages from those origins only. A message from any other page or from a sandboxed frame is ignored without an answer, and the frame never sends a message to "any" origin.
- Browsers send the sign-in cookie into a frame only for the same site, so on another site a person must be signed in to CadCraft in that browser to use a page that needs it.

## What is not built

- The frame works in the lab build only. Whether the public app page takes it is the owner's decision at a release.
- Nothing is tried from another site yet: the lab tests use a page on the same site and a sandboxed frame that must be ignored.
- Not in this version: packages on a package registry, a ready wrapper for a web framework, more than one model in a frame, and live sessions in a frame.
- No drawing from the page: the page moves nothing in the model by message.
