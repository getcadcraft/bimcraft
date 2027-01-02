---
title: Getting started with BimCraft
summary: What BimCraft does today, how to open your first model, look at it in 3D, change one value and save a copy.
section: start
order: 10
keywords: start, first run, open, ifc, rvt, dwg, quick start, introduction, viewer, bim, list of files, file list, CSV, spreadsheet, file register
---

BimCraft is the building-model app of the CadCraft family. In this build it **opens, reads and inspects** building files, and it **edits the data in IFC models**. It does not draw or model new elements yet. Think of it as a model viewer and checker that also lets you correct names, tags and property values in an IFC file.

What it opens:

| File | What you get |
|---|---|
| IFC (`.ifc`) | The full model in 3D: orbit, storeys, element properties, and editing of names and property values |
| Project and family files (`.rvt`, `.rfa`, `.rte`, `.rft`) | A file card: the release it was saved in, project information, the preview picture and linked files. No 3D. |
| DWG and DXF | The drawing in 2D: model space and every sheet, layers, linked drawings, print view, and an equipment schedule for tagged foodservice drawings |
| A project folder | A report of every model in the folder: backups, links, damaged copies, and a suggestion of which file to start with |

Everything happens in your browser, on your computer. **Nothing is uploaded.** See [Files BimCraft opens and saves](topic:files) for the details.

## Open BimCraft

1. Open BimCraft in a current browser. Chrome, Edge, Firefox and Safari all work; [Browsers, devices and memory](topic:platforms) lists the differences.
2. Wait for the empty screen that says "Open a building model."

:::note
BimCraft runs in the browser, and on the desktop inside CadCraft Studio, with the other apps. Cloud saving is not available yet: you open files from your computer and save copies back to it.
:::

## Open your first model

The quickest way to see what BimCraft does is an IFC file.

1. Click {{ui:Choose a file}} in the middle of the screen.
2. Pick an `.ifc` file in {{pick:mac=Finder|windows=File Explorer|linux=your file manager}} and confirm.
3. Wait while the status line at the bottom of the screen says "Starting the IFC engine…", then "Building geometry".

You should see the model in 3D in the middle, a {{ui:File}} panel and a {{ui:Storeys}} list on the left, and an empty {{ui:Properties}} panel on the right. The status line ends with "Opened" and the number of elements.

:::tip
You can also drag a file from {{pick:mac=Finder|windows=File Explorer|linux=your file manager}} straight onto the page. The screen shows "Drop to open" while you drag.
:::

:::offline
The IFC engine loads from the site the first time you open an IFC model, unless BimCraft was saved for offline use. DWG and DXF drawings, project files and folders need nothing extra: their readers are part of the app. If the app bar's button says {{ui:Offline ready}}, everything opens offline. If not, IFC models will not open until you reconnect unless one already opened in this tab. See [Online and offline](topic:online-offline).
:::

:::online
Going somewhere without a connection? Click {{ui:Save for offline}} in the app bar and wait for {{ui:Offline ready}}. The saved copy (about 11 MB) includes the IFC engine. See [Working offline](common:offline).
:::

**Recent files on the start screen** appear as tiles with a small picture of each file as it looked at its last save; the two buttons beside {{ui:Recent files}} switch to a plain list and back. The pictures stay on this computer, are never sent anywhere, and go when you take a file off the list. {{ui:Add a description}} under a tile or row takes one line of your own words (up to 200 characters); it is kept with that file's entry on this computer only, not written into the file. Files are listed in Chrome, Edge and CadCraft Studio; where saving is a download, the picture goes to the file you opened. Press Enter to keep a description, or Escape to leave it as it was. The start screen shows the six newest files and remembers for each app whether you chose tiles or the list. A file not saved since the pictures arrived shows a plain icon until its next save. In the lab build, {{ui:Sort}} beside the two view buttons puts the files shown in another order: {{ui:Last used}}, {{ui:Name (A to Z)}}, {{ui:Name (Z to A)}} or {{ui:Oldest first}} (numbers in names count as numbers). It changes the order only, never which files are shown; the choice is kept for this app on this computer, and {{ui:Save list}} keeps its own order (every file, newest first). A phone's short start card does not show it. In the lab build, {{ui:Find}} in the same heading narrows the list as you type: a file stays when every word you type is in its name, its folder or its description (capitals and accents do not matter), and the matching letters of the name are marked. It searches all the files of this app that the recent list keeps (up to the twenty), including those past the number shown, in the order {{ui:Sort}} chooses, and a line says how many match. {{key:Esc}} or the × button empties the box, and it starts empty after a reload. It does not look inside files, in the Documents panel or in your account. A phone's short start card does not show it. In the lab build, {{ui:Save list}} under the list saves recent-files.csv, a spreadsheet file with one line for each file of this app in the recent list: name, folder, size in bytes, last changed, last opened, last saved here and your description. It includes the files past those shown, up to the twenty the app keeps, so it is a list of recent files and not of every file in a folder. In a browser the file is downloaded and the folder column is empty; CadCraft Studio asks where to save it. A file saved as a download has no size. Text that a spreadsheet would run as a formula is kept as text, with an apostrophe in front. A phone's short start card does not show the button. Above it, **Open now** names the files open in this window (when there are two or more; a click goes to that one), and **Last session** brings back the files that were open when the app was last closed, with **Reopen all** and a button for each; the browser may ask to allow each file again, a file that is gone says so, and the list is offered once. **Clear the list** empties it too.

## Look around

:::mouse
1. Drag with the left mouse button to orbit around the model.
2. Scroll the wheel to zoom.
3. Drag with the right mouse button to pan. On a Mac trackpad, hold {{key:Shift}} and drag instead.
4. Press {{key:F}} or click {{ui:Fit}} to see the whole model again.
:::

:::touch
1. Drag with one finger to orbit.
2. Pinch with two fingers to zoom, and move two fingers together to pan.
3. Tap {{ui:Fit}} to see the whole model again.
:::

## Do one real thing: fix a tag

1. Click a wall, door or any element in the model. It turns blue, and its properties appear on the right.
2. In the {{ui:Properties}} panel, click the value next to **Tag**.
3. Type the new tag and press {{key:Enter}}.
4. Look at the {{ui:Changes}} section that opened on the left: your change is listed with the old and new value.

## Save a copy

1. Click {{ui:Save as IFC}} in the {{ui:Changes}} section, or press {{key:Mod+S}}.
2. Find the new file in your downloads folder. It is named after the original with " (edited)" added, for example `Clinic (edited).ifc`.

Your original file is never changed. [Change IFC properties and save an edited copy](topic:edit-ifc-properties) explains editing in full.

In the lab build, {{ui:Tour of the screen}} goes over the tools, the model view, the model browser, Properties, command search and Help, one at a time, on the layout you have. Open it from {{ui:Help}} or from the start card; a part your layout does not show is skipped.

In the lab build, a first start opens a short card at the question {{ui:How do you want to work?}} Pick one of its four answers and the screen changes at once; going on without a pick keeps what you have. See [Choose how you want to work](topic:how-you-work). The last step offers the {{ui:Tour of the screen}} for the layout you have then. The first thing you draw closes the card. On a phone the question is in {{ui:Settings}}, and a first start offers the card in one line: {{ui:Show me around}} opens it.

## Where to go next

- [The BimCraft screen](topic:workspace): every panel by name.
- [Coming from other BIM and drawing programs](topic:coming-from): what feels different if you are used to Revit.
- [Open a whole project folder](topic:open-project-folder): point BimCraft at a project folder and let it sort the files out.
- [View a DWG or DXF drawing](topic:view-dwg): sheets, layers and print view.
