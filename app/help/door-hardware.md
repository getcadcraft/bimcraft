---
title: Door hardware sets
summary: Name sets of hinges, locks, closers and other items, give them to doors, and count everything in a hardware schedule.
section: tasks
order: 18
keywords: hardware, door hardware, hardware set, ironmongery, hinge, hinges, lock, latch, handle, closer, door stop, seal, panic bar, exit device, hardware schedule, fire door, fire-rated, architectural hardware
---

## What you'll do

A hardware set is a named list of the items a door needs, such as **Office**: three hinges and a lock. You make the set once, give it to as many doors as you like, and BimCraft counts every item over the building.

## Make a set

1. With {{ui:Draw}} on, open {{ui:Schedules}} in the left panel and click {{ui:Hardware sets…}}.
2. Type a name, for example `Office`.
3. For each item pick its kind and type how many one door takes (a double door is one door, so count both leaves). Add a description and a finish if you like. {{ui:Add item}} adds a row.
4. Click {{ui:Save set}}.

To change a set, pick it from the {{ui:Set}} list, edit it and click {{ui:Save set}} again. A new name goes to the doors that had the old one. {{ui:Delete set}} (click twice) removes it and takes its name off those doors.

## Give a set to doors

1. Pick the doors in the plan first if you like: they start ticked in the dialog.
2. In {{ui:Hardware sets…}}, tick the doors, choose the set and click {{ui:Assign to ticked doors}}.
3. {{ui:Take the set off}} leaves the ticked doors with no set.

## The schedules

- The **Doors** schedule gets a {{ui:Hardware set}} column.
- The **Hardware schedule** lists each item (kind, description and finish) with its total over all doors, how many doors take it and which sets use it. Click a line to pick those doors. Download it as CSV or as an Excel workbook like any other schedule.

## The checks

The dialog, and the note under the hardware schedule, name by door mark:

- doors with no set;
- doors naming a set that is not in the list (a name typed by hand, or read from another program);
- fire-rated doors whose set has no **Closer**. A door counts as fire-rated when its *Fire rating* tag or property says something other than blank, `0`, `No` or `None`. See [Tag elements and schedule by tag](topic:tags-and-schedules).

## What is saved

- The sets are kept in the model, in the property set `CadCraft_HardwareSets` on the project, so they are in the IFC file.
- Each door keeps the name of its set as its {{ui:Hardware set}} tag (property set `CadCraft_Tags`), so [documents from the model](topic:documents-from-the-model), tag schedules and Find read it. The first assignment adds that tag to the project.
- {{ui:Save sets to a file}} writes the sets to a `.hardware.json` file; {{ui:Load sets from a file}} reads them into another project. A set of the same name is replaced.
- Every change is one step: {{ui:Undo}} takes it back.
