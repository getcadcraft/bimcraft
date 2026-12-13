---
title: Deliverables, what is handed over and by whom
summary: One list and one matrix of the drawings, schedules, models and documents of a project by responsible party and stage, with status, due date and what has been issued. Kept in the model file.
section: tasks
order: 92
keywords: deliverables, deliverable matrix, handover, responsible party, stage, due date, late, status, issued, drawings, schedules, documents, csv, sheet register
---

## What you'll do

See on one page what has to be handed over, who is responsible, by which stage, what is late and what has gone out, without a separate spreadsheet.

## Steps

1. Open {{ui:Deliverables}} under the project tree in the left panel, next to {{ui:Responsibilities}}.
2. Press {{ui:Add sheets and schedules}}. Every sheet and every schedule of the model that has no row gets one. A second press adds only what is new. A row made from a sheet shows the sheet's number and name as they are now, so a rename on the sheet shows here. If the sheet is deleted, the row stays and says "sheet removed".
3. Open {{ui:Parties and stages}}. Parties are the ones of the [Responsibilities](topic:responsibilities) table: add one here and it is added there, rename it in either place and both follow. To remove a party, remove it in Responsibilities; its rows then have no party. At the first fill, stages come from the names of the issues you have recorded, otherwise Concept, Design, Permit, Construction and Handover, which you can rename. If the table has no parties yet, they come from the Architect, Structural engineer and Services engineer filled in under Project information.
4. In the list, set the party, stage, due date and status of each row. Type a note, or tick several rows and set a party, stage or status for all of them at once. Add a row by hand, for example a Soil report, by typing its name and choosing its kind: sheet, schedule, model, report or document. Duplicate or delete a row with the buttons at its end. Sort by pressing a heading and filter with the four choices above the list.
5. A row due before today that is not issued or accepted is marked **Late**, and the count at the top says how many.
6. Switch {{ui:View}} to Matrix by stage or Matrix by party. Each row has a mark in the column where it is due: ○ not started, ◔ in work, ◑ for review, ● issued, ✓ accepted, with ! after it when late. Click a cell in another column to move the row there; undo takes it back. Rows are grouped by kind, party or stage. Each group and column shows how many rows it has and the share done (issued or accepted).
7. When you record an issue in [Issues and revisions](topic:issues-and-revisions), the rows of the sheets in that issue become **Issued**, with the issue's name and date, in the same undo step. A row already Accepted stays Accepted.
8. {{ui:Place}} puts the list or the matrix by stage on a sheet, as a table, on an existing sheet or on a new one. It follows every change you make to the list.
9. {{ui:Save as CSV}} writes one row for each deliverable. Change cells in a spreadsheet and bring the file back with {{ui:Read CSV}}: columns are matched by their heading, and a row by its Id or else its title. A preview says how many rows are new, changed or the same, and which new parties and stages it adds; nothing changes until you press {{ui:Apply}}, and then it is one step to undo.

## Good to know

- Every change is one step you can undo: Ctrl+Z and Ctrl+Y work in the dialog.
- The file keeps the list in one property set on the project, `CadCraft_Deliverables`. An older version of BimCraft ignores it.
- Today's date is your computer's date.
- Nobody is signed in and nothing is sent to anyone. Names of people are in the file, so share it with care.
- Up to 3,000 rows and 40 stages. A list of more than a thousand rows has not been tried.
- Not built: sending the list to the parties, sign-off by the parties, rights for a party.
