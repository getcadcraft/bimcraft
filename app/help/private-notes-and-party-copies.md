---
title: Private notes and a copy for another party
summary: Mark a note private to your firm and save a copy for another party that leaves out what is not for them. A rule for what is handed over, not a lock.
section: tasks
order: 93
keywords: private notes, private to my firm, internal notes, copy for a party, hand over, contractor, client, architect, audience, this computer works for, date schedules, hide private notes, print my private notes
---

## What you'll do

*In the lab, 0.16.*

Keep your firm's own notes and date schedules out of what you hand to another party of the project.

## Say who you work for

1. Choose {{ui:File}} › {{ui:Responsibilities}} and add the parties of the project.
2. Choose your own in **This computer works for**. It is kept on this computer for this project, never in the file. {{ui:Project information}} shows it.

## Mark a note private

Tick **Private to my firm** on a text note of a plan or a drafting view (in Properties), on a note set of your own for sheets (in the note sets window), on an issue, or on a comment of an issue. A lock and the party's name show on it. A private note of another party is shown read only: it is in the file you hold.

- **Hide private notes** takes them off the plan on screen. It and **Print my private notes** sit on the view bar beside **Annotations only**, in the classic layout.
- A private note is **not printed**: not on a plan PDF, a sheet or a DWG or DXF of the plan. Tick **Print my private notes** to print your own party's. Another party's are never printed. A sheet is shown as it prints.

## Save a copy for a party

Choose {{ui:File}} › **Save a copy for a party…**, pick the party and read what will be left out: notes and note sets private to other parties, date schedules not made for that party, and the earlier model copies kept with issues, which are emptied because they can hold what was just left out. Save it as IFC or ifcZIP, in the IFC version picked beside Save as IFC. Your open model is not changed.

**For party** is the same choice for the issue package and for saving issue files (.bcf). Left at "everything, as today", nothing is left out.

A date schedule with no party ticked was made for nobody, so it is not in any party's copy.

## Worked example: a fee note that stays in your office

You are the architect. The contractor gets the model, and one of your two notes on the ground floor plan is not for them. Any building with a floor plan will do; the pictures use a small house.

1. Choose {{ui:File}} › {{ui:Responsibilities}}. Add the parties `Architect` and `Contractor`, and set **This computer works for** to `Architect`. Close the window.
2. Show the plan. With the text note tool, write `Tile set-out: confirm on site` in a room, and below it `Our fee: allow one more visit`.
3. Pick the second note and tick **Private to my firm** in Properties. A lock says **Private to Architect**.
4. Choose {{ui:File}} › **Save a copy for a party…** and pick `Contractor`. The window lists one note left out, with its words. Press **Save the copy**.
5. Open the file that was saved, the one whose name ends in `- Contractor`, and show the plan. The note about the tiles is there and the fee note is not.

Your own model is not changed: both notes are still in it.

## In a live session

Private notes stay on the computer that wrote them. A note you stop marking private appears for the others; one you make private disappears for them. Each person's own file holds that person's private notes. All date schedules are shared unless the host ticks **In a live session, guests see only the date schedules made for all parties** (in the date schedules view, before starting the session). Undo of a step that touched a private note is done by your own window.

## What this is, and is not

- It is a rule for what is handed over. It is **not a lock**: there is no sign-in, and anyone who holds your file can read everything in it.
- Your own file, autosave, Save as IFC and documents check-in hold everything.
- Deliverables and responsibilities are not filtered.
- A copy made with an older build of BimCraft holds everything, and an older build ignores the private marks (editing a note with one keeps the mark; a note set edited there loses it).
- Other programs do not know the mark: send them the copy made for their party, not your file.
