---
title: Project overview, one screen for the whole project
summary: One window with what the project holds and what needs attention, with a button on each card that opens the tool behind it. In the lab.
section: tasks
order: 91
keywords: project overview, overview, project hub, hub, summary, status, late, due, milestones, open issues, clashes, requirements, design options, unsaved, revisions, folder, print, pdf
---

## What you'll do

See at a glance what the project holds and what is late, open or not saved, and go straight to the tool that deals with it.

## Steps

1. Open a model. In the ribbon layouts, choose {{ui:File}} › {{ui:Project overview}}, or type PROJECT or OVERVIEW at the command line. In the classic layout, press {{ui:Project overview}} next to {{ui:Documents}} in the left panel.
2. Read the cards: Project (name, number, address, phases and length unit), Models, Sheets (how many, how many have been issued and the latest issue), Schedules (the set-ups saved in the file), Deliverables (total, done, late and the next three due, with who is responsible), Next milestones, Parties, Issues (open and by status), Clashes (the last saved run), Requirements (the last check), Design checks, Design options, Changes, Saved revisions, Project folder and Model figures.
3. A line in the late color needs attention: a late deliverable, open issues or clashes, failed requirements, unsaved steps or a linked file missing from the project folder.
4. Press the button on a card. The overview closes and the tool opens, as a window or as its panel. {{ui:Sheets}} and {{ui:Schedules}} turn Draw on first, and {{ui:Open a folder}} asks you to choose one. A card with nothing to show says what is missing and has the same button.
5. Press {{ui:Refresh}} to read the numbers again. They are also read each time the window opens.
6. {{ui:Print}} and {{ui:Save as PDF}} give the same list of cards on paper.

## Try it on the sample house

1. Open the sample house, then open the overview. The Deliverables card says that no deliverable is listed yet.
2. Press {{ui:Deliverables}} on that card. Add a row by hand named Soil report, and give it a due date before today.
3. Close the window and open the overview again. The Deliverables card shows Total 1, Done 0 and Late 1, with the late line in the late color, and the Changes card counts your unsaved steps.
4. Press {{ui:Save as PDF}} to keep the list.

## Good to know

- Late means a due date before today on a deliverable that is not issued or accepted. Done counts the issued and accepted ones. Next due and Next milestones list up to three dated today or later.
- A sheet counts as issued when it is in at least one recorded issue. An issue in the Issues card counts as open until it is closed or resolved.
- The overview changes no setting. The only thing a card button turns on is Draw, for Sheets and Schedules.

- The cards are for the active model, named at the top. With several models loaded, make another one active in the left panel and open the overview again.
- The overview only reads. It starts no clash run, requirements check or design check, and it does not measure the file. The [Model dashboard](topic:model-dashboard) measures elements, rooms and file size.
- Requirements show the last [check against an IDS](topic:check-against-ids) of this session only. Issues are the ones in this tab; they are kept in BCF files, not in the model.
- Schedules counts the set-ups saved in the file, not the standard schedules, which are made when you open them.
- Saved revisions fills in when the model was opened from [Documents](topic:documents-walkthrough), and Project folder when a folder is open.
- An assistant you connect can read the same cards with the `project_overview` tool, with the read permission.
- See also [Deliverables](topic:deliverables).
