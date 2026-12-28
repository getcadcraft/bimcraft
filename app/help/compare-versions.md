---
title: Compare two versions of a model
summary: Open two versions of the same IFC model and see which elements were added, removed and changed, matched by their GlobalIds, with a CSV of every change.
section: tasks
order: 34
keywords: compare, diff, difference, versions, revision, changes, changed, added, removed, moved, globalid, guid, what changed, changed quantities, cost difference, variation, workbook, pdf report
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

## Changed quantities and costs

*In the lab, 0.16.*

Below the lists, {{ui:Quantities and costs}} shows what the two versions differ by: volume, area, length and count, before, now and difference. It appears after {{ui:Compare}}, for two open models or a saved revision.

- **By type first.** Each row is a type (or a class when the element has no type). Click it to open its elements and pick them in the view.
- **Costs** come from the price table kept in the **newer** version (see [Embodied carbon and 5D cost](topic:embodied-carbon-and-5d-cost)), used for both sides, so a price change never looks like a design change. The total line shows cost before, now and difference. With no price table the panel says so and lists quantities only.
- Elements that no price line covers are listed under {{ui:Not priced}}.
- **{{ui:Save workbook}}** writes five sheets: Summary (both versions with their dates, the price table, totals and counts), By type, Elements, Costs (by price line) and Not priced, with frozen headers, filters and totals the spreadsheet adds up.
- **{{ui:Save PDF}}** writes the same summary and the grouped tables. Elements that did not change are counted, not listed. Letters the PDF fonts do not have print as "?": the workbook has them.

A difference smaller than 0.001 is zero. Elements whose GlobalId changed count as removed and added, and that includes parts BimCraft draws again after an edit (roofs, for one). GlobalIds used twice are left out. Quantities are not converted between unit systems: when the two versions state different units, those differences are left blank and no costs are shown. A quantity comes from the file's quantity sets, else the volume of the shape; area and length need a quantity set. Fixed cost amounts stored in a file without a price table are not part of this.

An assistant reads the same figures with the `compare_quantities` tool.

**Try the costs on the sample house.** *In the lab, 0.16.* No 4D schedule is needed for this.

You will paste these two lines as a price list. The price is made up, for practice.

```
id,match,classes,unit,mat,lab
doors,door,IFCDOOR,item,300,0
```

1. Do steps 1 and 2 of [Try it on the sample house](topic:compare-versions#try-it-on-the-sample-house) below, so the house is in a project folder as revision **A.1**, and check it out.
2. On the {{ui:Energy/Cost}} tab of the right panel, open {{ui:Costs over the 4D schedule}}. Paste the two lines above in the price box, click {{ui:Import}}, then {{ui:Save prices in the file}}. Prices that are not saved in the file are not used.
3. Pick a door and press Delete.
4. In {{ui:Compare versions}}, choose {{ui:Saved revision}} A.1 as the {{ui:Older version}}, leave the open model as the {{ui:Newer version}} and click {{ui:Compare}}.
5. Under {{ui:Quantities and costs}}, the total difference is 300 less, and the door's type is one short in its count. Walls, windows and the rest are under {{ui:Not priced}}. The roof, fascia and soffit can be listed as removed and added, because BimCraft draws them again.
6. Click {{ui:Save workbook}} or {{ui:Save PDF}} to keep the result.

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
- [Work on a project in several tabs](topic:project-tabs): compare two open tabs side by side
