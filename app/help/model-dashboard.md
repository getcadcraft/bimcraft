---
title: Model dashboard: figures, snapshots, targets and a page to share
summary: See how the model stands on one page: counts by kind, level and discipline, rooms and floor area, types, open findings and file size. Take snapshots to see what changed, set targets, and download a page or a CSV a manager can open without BimCraft.
section: tasks
order: 176
keywords: dashboard, model dashboard, figures, metrics, statistics, counts, floor area, snapshot, trend, change, target, goal, at most, at least, share, report, html, csv, manager, progress, quality
---

## What you'll do

Look at how the model stands, and whether it is getting better. The dashboard counts what is in the model now. You keep snapshots and the dashboard shows the change since the last one, with a small trend line for each figure. You can set a target for a figure and send the whole page to someone as a file.

## Steps

1. Open {{ui:Model checks}} › {{ui:Model dashboard}} in the left panel, or {{ui:Tools}} › {{ui:Model dashboard…}} (typed: `DASHBOARD`).
2. Read the groups of figures. A dash means the figure could not be read, or the audit has not been run. It never means zero.
3. Type a name and click {{ui:Take snapshot}}. Make changes, then click {{ui:Refresh}}: each figure shows its change against the last snapshot.
4. Under {{ui:Targets}} pick a figure, {{ui:At most}} or {{ui:At least}}, and a number, then click {{ui:Set target}}. The figure says whether the target is met.
5. {{ui:Download the page}} makes one file that opens in any browser, with no network. {{ui:Download as CSV}} makes a spreadsheet of the figures and every snapshot.

## What is counted

- **Elements** by kind, by level and by discipline, and the elements with no level or no type.
- **Rooms**: how many, how many are unnamed, and the room count and floor area on each level. The area is the same as in the Rooms schedule. Rooms are also counted by their use.
- **Types**: types in use and wall types never placed.
- **Findings from the audit**: open and accepted, for each rule set, and the recognized elements nobody has checked. The dashboard shows the last audit result and says when it was run. It does not run the audit for you: click {{ui:Run the audit}} when it shows there is none. See [Audit the model](topic:audit-the-model).
- **File size.**

## Good to know

- Snapshots and targets are saved in the model file, so they are there when you reopen it. The newest 50 snapshots are kept.
- A target compares a figure with a number you typed. The dashboard does not compare your model with other offices or with an industry average.
- Areas show in m² or ft² following your unit setting. A target for an area is typed in the same unit as the figure shows.
- Names from the model (rooms, levels, uses) are written into the page as plain text, never as code.
- Nothing is uploaded and no link is made: the page is a file you send yourself.
