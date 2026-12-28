---
title: Work on a project in several tabs
summary: Keep several versions of one project open as tabs, each with its own Undo, duplicate one to try an alternative, and show two side by side with what differs marked.
section: tasks
order: 35
keywords: tabs, project tabs, duplicate, copy, alternative, version, variant, try an idea, side by side, two models, separate undo, compare tabs, new tab
---

## What you'll do

Try another idea without losing the one you have: copy the project into a second tab, change the copy, go back and forth, and look at the two side by side.

## Tabs

1. With a model open, click {{ui:Duplicate into a new tab}} on the left, or in the {{ui:File}} menu. A second tab, named like the first with "copy", comes to the front.
2. Change it. The first tab does not change: its plans, 3D view, schedules and sheets are its own.
3. Click a tab to bring it forward. Its camera, level, open view, selection, section box and hidden elements come back with it. A tool you were using is put down first.
4. {{ui:New tab}} starts a new building in a tab of its own, and {{ui:Open in a new tab}} opens a file there. Opening a file that is already open in a tab goes to that tab. {{ui:Choose a file}} replaces only the tab in front.

Double-click a tab to rename it. Drag a tab to move it. Click its × to close it.

## Start from a saved revision

A file kept in [Documents](topic:documents-walkthrough) keeps every revision. To try another direction from an older one, open {{ui:Documents}}, choose the file's name, then {{ui:Revisions}}, and click {{ui:New project from this revision}} on the revision you want. It opens in a tab of its own, named with the file and the revision, such as "House (revision A.1)", and is not saved yet. {{ui:Save}} asks for a name and a place. The file in Documents, its revisions and any tab that has it open are not changed, and no check-out is needed.

## Undo belongs to the tab

{{key:Mod+Z}}, Redo and the list of changes act on the tab in front only. You can work in one tab, then another, and undo in the first: nothing in the other tab is touched.

## Saving

Each tab saves to its own file. A duplicate asks for a file name the first time. A dot beside a tab's name means it has changes you have not saved. Closing such a tab asks first, by name. If you close or reload the page with unsaved tabs, BimCraft offers every tab back when you return, with the unsaved steps in it (your browser shows its own question first).

## Side by side

1. Click {{ui:Side by side}} at the end of the tabs (also in the {{ui:View}} menu). With more than two tabs, choose the two to show. The one in front goes on the left.
2. Switch between {{ui:3D}} and {{ui:Plan}}. Turning, moving and zooming one pane moves the other; in plan the level changes in both. Untick {{ui:Move both together}} to move them apart.
3. Tick {{ui:Show differences}}. Added, removed and changed elements are colored in both panes and listed with a count. Click a line to zoom both panes to it. Changes with no shape, such as the height of a level or a renamed view, are listed in words.
4. The panes are for looking. A click in the right pane asks whether to switch to that tab. {{key:Esc}} ends side by side.

Parts that the app rebuilds after an edit (roof and ground slab after an outside wall or a level moves) can show as removed and added.

## Limits

- Up to six tabs. Each holds a whole model in memory.
- A tab is not a linked model. To see two discipline models in one scene, use [several models](topic:several-models). Linked models belong to the tab that linked them.
- A shared session belongs to the tab it was started in: leave it before changing tabs.
- Changes cannot be merged from one tab into another.

## Next

- [Design options](topic:design-options): alternatives for part of one model, in one file. Use tabs for whole alternatives of the project.
- [Compare two versions of a model](topic:compare-versions)
