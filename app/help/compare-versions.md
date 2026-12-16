---
title: Compare two versions of a model
summary: Open two versions of the same IFC model and see which elements were added, removed and changed, matched by their GlobalIds, with a CSV of every change.
section: tasks
order: 34
keywords: compare, diff, difference, versions, revision, changes, changed, added, removed, moved, globalid, guid, what changed
---

## What you'll do

See what changed between the model you had and the one you were sent: which elements are new, which are gone, which moved or got new property values.

## Steps

1. Open the newer version, then click {{ui:Add a model…}} and choose the older one. See [See several IFC models together](topic:several-models).
2. In {{ui:Models}}, open {{ui:Compare versions}}.
3. Choose the {{ui:Older version}} and the {{ui:Newer version}}.
4. Click {{ui:Compare}}.
5. Click an element in a list to pick it and see its properties. Click {{ui:Download CSV}} for every change, property by property.
6. Click {{ui:Clear}} to go back to the normal view.

## Compare with a saved revision

*In the lab, 0.15.*

A model that is in a project folder needs no second file: the {{ui:Documents}} panel already keeps a copy of every checked-in revision.

1. Open the model from {{ui:Documents}} (see [Documents and revisions](topic:documents-walkthrough)).
2. In {{ui:Models}}, open {{ui:Compare versions}}. Each side can be the open model or a {{ui:Saved revision}} of it.
3. Choose a saved revision as the {{ui:Older version}} and click {{ui:Compare}}. The revision is read but not opened: elements that are only in it, and the old shape of moved or reshaped ones, are drawn as ghosts.

**Selected only.** Pick one or more elements first and tick {{ui:Selected only}}: only those are compared, matched by their GlobalIds.

To send what changed since your last issue with the model and sheets, build the issue package: see [Issues, revisions and the drawing changelog](topic:issues-and-revisions).

## Follow one element through its revisions

*In the lab, 0.15.*

1. Pick one element, open {{ui:Revisions and milestones}} and click {{ui:Element history}}.
2. The list shows the first saved state and every revision where the element changed, with what changed (and {{ui:Open model, not checked in}} for work you have not checked in yet).
3. {{ui:Show shape}} draws the element as it was at that revision, as a ghost. It starts with where it was before.

The newest 40 revisions that differ are read. A revision whose copy is missing or has been altered is refused. Element history takes one element at a time, of the model opened from {{ui:Documents}}.

## Milestones

*In the lab, 0.15.*

A milestone is a dated set: the checked-in revision of the open model and of each linked model in the project folder.

1. Check in the models, open the one with the links from {{ui:Documents}} and open {{ui:Revisions and milestones}}.
2. Type a {{ui:Name}}, set the {{ui:Date}} and click {{ui:Save milestone}}. A linked model that is not in the project folder is named and left out. Changes that are not checked in are not part of it, and the status line says so.
3. Later, {{ui:Open milestone}} loads that set **read only**: nothing can be saved over your files from it. To work on the model again, open it from {{ui:Documents}}.

The list shows the milestones saved from the model you have open. A folder holds up to 500, each with up to 62 linked models. They are kept in the folder's `.ccvault` (no server, no accounts), and {{ui:Back up folder…}} carries them. An older version of the app ignores them.

## Try it on the sample house

*In the lab, 0.15.*

1. Choose {{ui:Try a sample file}}, then save the house with **Save As** as `House.ifc` in a new, empty folder.
2. Choose {{ui:Documents}}, pick that folder, start a vault in it, add `House.ifc` and open it from the panel (the steps are in [Documents and revisions](topic:documents-walkthrough)). Its first copy is revision **A.1**.
3. Check it out. Pick an outside wall, press Shift and an arrow key a few times to move it sideways, then check it in. It is now **A.2**.
4. With the wall still picked, open {{ui:Compare versions}}, choose {{ui:Saved revision}} A.1 as the {{ui:Older version}}, tick {{ui:Selected only}} and click {{ui:Compare}}. The wall is listed as changed, with how far it moved.
5. Open {{ui:Revisions and milestones}} and click {{ui:Element history}}: A.1 and A.2 are listed, and the ghost stands where the wall was.
6. Type `Tender` as the {{ui:Name}} and click {{ui:Save milestone}}. Make another change, check it in, then choose {{ui:Open milestone}}: the house is back as it was at **Tender**, read only.

## What you should see

- **Added** elements in blue, from the newer version.
- **Removed** elements in red, from the older version.
- **Changed** elements in ochre, from the newer version, each saying what changed: properties, a move with how far, or a new shape.
- Everything that is the same, see-through.

## Good to know

- Elements are matched by their GlobalId. A program that gives elements new GlobalIds on every export makes every element look removed and added again.
- Positions are compared where the models sit in the scene. If one version was moved on purpose, line them up first with {{ui:Move}} in {{ui:Models}}.
- A comparison with a saved revision can list more than you edited. The first check-in of a model made elsewhere may add element numbers, which show as a property change on many elements, and parts the app rebuilds after an edit (in the sample house, the roof and ground slab after an outside wall moves) can show as removed and added. Tick {{ui:Selected only}} to look at just the elements you care about.
- A GlobalId used twice in one model is left out of the comparison. [Check a model for common problems](topic:model-checks) finds those.

## Next

- [Issues and BCF files](topic:issues-bcf)
- [Add up quantities by property](topic:quantity-totals)
