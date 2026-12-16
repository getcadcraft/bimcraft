---
title: Check for clashes
summary: Find where elements of one set run into elements of another — ducts through beams, walls into slabs — in one model or across several, with a tolerance, and turn a clash into an issue.
section: tasks
order: 30
keywords: clash, clash detection, clash check, hard clash, interference, collision, coordination, overlap, tolerance, mep, structure
---

## What you'll do

Find the places where two sets of elements run into each other, for example everything in the services model against the structure, then look at each one and keep the ones that matter as issues.

## Steps

1. Open an IFC model, and add the others with {{ui:Add a model…}} if you are checking across models. See [See several IFC models together](topic:several-models).
2. Open {{ui:Clash check}} in the left panel.
3. In {{ui:Check}} and {{ui:Against}}, choose two sets: the elements you picked, a class (over every open model), a saved search set (see [Find elements by class, name or property](topic:find)), or everything.
4. Set how much overlap to ignore, in meters. 0.01 ignores elements that only just meet.
5. Leave {{ui:Leave out parts joined at a port}} ticked to skip a fitting and the pipe or duct it connects: they meet at their common port by design. Untick it to check those pairs too.
6. Click {{ui:Run}}. The check runs in the background; {{ui:Cancel}} stops it.
7. Click a result to see it: the two elements are picked and shown, everything else see-through, and the view zooms to them.
8. Click {{ui:Make an issue of it}} under a result to write it up in the {{ui:Issues}} tab. See [Issues and BCF files](topic:issues-bcf).

## Use a rule set

A rule set keeps a whole set-up under a name, so a team can run the same check every time.

1. In {{ui:Clash check}}, open {{ui:Rule sets}} and click {{ui:New rule set}}.
2. Give it a name. Add pairs: each pair checks the first category against the second ({{ui:Add a pair}}). A category is one of the choices the form lists: a class, a saved search set, the structure sets, everything.
3. Set the tolerance and, if you want clearance (soft) clashes, {{ui:Keep clear by}}: parts that come closer than this distance without touching are listed too, marked {{ui:Clearance}}. 0 checks overlaps only.
4. Under {{ui:Ignore}}, choose what to leave out: parts joined at a port, parts of the same system, a part and the element that hosts it (a door and its wall), and overlaps up to a size you type, which is for things that only touch.
5. Click {{ui:Save rule set}}. It is saved with the file. Choose it in {{ui:Rule set}} and click {{ui:Run}}: the form's own choices are replaced by the rule set's.
6. {{ui:Copy}} makes a second set to change; {{ui:Export}} writes one set (or {{ui:Export all}}) to a small JSON file; {{ui:Import}} reads such a file into this model. A name already used gets a number added.

The clearance check measures from the corners of each part to the faces of the other, both ways. It is exact for ordinary meshes; two long edges passing each other with no corner near can be missed when they are only just inside the distance.

## Compare with the last run

Every run is saved with the file and shows, for each clash, whether it is {{ui:New}}, {{ui:Still active}} or, in the list {{ui:Resolved since the last run}}, gone. A clash is recognized by the pair of elements; if an element was redrawn and has a new id, the clash is matched by its place, within the tolerance, so it is not counted as resolved and new.

- {{ui:Approve this clash}} (under the open result) marks it accepted as it is. It stays approved in the next runs, and the approval is saved in the file. {{ui:Take approval back}} undoes it.
- Close the file and open it again: the last run is listed again, and a new run is compared with it.

## What a run checked

Every run keeps a record with the saved result, so "0 clashes" can be read for what it is. A strip at the head of the results says it in one line: the size of set A against set B, the number of rules, and how many elements were left out.

- Click the line to open the full record: when the check ran and who ran it, the model files with their size and date, both sets as they were defined, the rule set and each rule with its tolerance, the levels covered, the elements left out by reason, the pairs compared and the clashes found.
- {{ui:Pin}} keeps the record open while you go through the clashes and change tabs. {{ui:Unpin}} lets it close again. The pin is kept for each model until you close the browser tab.
- Under {{ui:Left out}}, click a reason to select those elements: in neither set, or a pair a rule left out. Elements with no shape cannot be shown, so their names are listed.
- {{ui:Changed}} lines show what differs from the run before: a set that lost more than a tenth of its elements or is defined differently, a rule added, removed or given another tolerance, and a model file that changed.
- {{ui:Save record}} writes the record as a CSV file.
- An issue made from the result says which run it came from.

The record lists elements that the two sets did not reach. Hiding elements in the view does not take them out of a check. To check one level only, choose a set that holds only that level, for example a saved search set. A result saved by an earlier version shows {{ui:No record (made by an earlier version)}}.

## Group clashes

Several clashes with one cause can be handled as one group. A group has a name, a status (open, in review, approved, resolved) and a count.

- {{ui:Group by element}}: the clashes of one duct, pipe or wall go together.
- {{ui:Group by level}}: one group for each level.
- {{ui:Group by nearby}}: clashes within the distance you type, in meters, of each other (one after another) go together.
- By hand: tick the clashes in the list, type a name and click {{ui:Group picked clashes}}.
- {{ui:Show}} on a group shows all its elements. Setting a group to approved approves all its clashes. A group whose clashes are all gone turns resolved by itself.
- {{ui:Make issues}} adds one issue for each group, with its clashes listed in the description and a view of its elements, to the {{ui:Issues}} tab; {{ui:Make issues from the groups (BCF)}} does the same and also saves those issues as a BCF file. A clash outside every group is an issue of its own; approved clashes are left out. Running either again updates the same issues. See [Issues and BCF files](topic:issues-bcf#make-issues-from-a-check).

## What you should see

- The clashes listed with both elements' names (and their files, when several models are open) and how deep they overlap, the deepest first.
- Faces that only touch, such as a wall standing on a slab or a door in its opening, are not clashes.

## Good to know

- This is a basic hard-clash check: elements whose surfaces cross. An element hidden wholly inside another (a pipe buried in a wall) is not found yet.
- Each run is saved in the IFC file and is compared with the last saved one: see Compare with the last run below. Nothing else in the model changes.
- The depth is how far the two elements' bounds overlap at the least: a guide, not an exact measurement.

## Next

- [Measure distances, face areas and locations in 3D](topic:measure)
- [Hide, isolate and see through elements](topic:hide-and-isolate)
