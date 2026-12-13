---
title: Responsibilities, who does each task
summary: A table of who does, approves, is asked and is told for each task of the project, with a mark on any task nobody does. It is kept in the model file and prints on one page.
section: tasks
order: 91
keywords: responsibilities, who does what, raci, matrix, parties, tasks, approves, is asked, is told, project team, csv, print
---

## What you'll do

Write down, for each task of the project, who does it, who approves it, who is asked and who is told. The lead of the design team opens one table before the meeting and sees at once which tasks nobody does and which have more than one approver.

## Steps

1. Open {{ui:Responsibilities}}: under the project tree in the left panel, or in the File menu. The table starts empty, with a line that says how to start.
2. Type a party (a person, a firm or a role, for example Architect) in the box under the table and press Enter or {{ui:Add party}}. Each party becomes a column. Add as many as you need, up to 60.
3. Press {{ui:Load starter list}} for about 30 plain tasks under five headings, or type a heading and add tasks under it. If the table already has headings, you are asked before they are replaced. Your parties stay.
4. Set a cell with the mouse (open the choice and pick) or with the keys. **R** is Does it, **A** is Approves, **C** is Is asked and **I** is Is told. Delete empties a cell. The arrow keys move to the next cell, so a whole row or column can be set without the mouse. The letters shown follow your language; the file always keeps R, A, C and I.
5. A task nobody does is marked in red with the words "No one does it". A task that more than one party approves is marked "More than one approves". The count above the table follows each change.
6. {{ui:Show}} picks one party: only the tasks with a letter for that party stay. Choose All parties to see everything again.
7. Drag the dots at the left of a task onto another task or onto a heading to move it, and the dots at the head of a column to move a party. Without a mouse use the arrow buttons. Rename a party, a heading or a task by changing its name box. The delete buttons remove one.
8. {{ui:Save as CSV}} writes one row for each task and one column for each party. Change letters in a spreadsheet and bring them back with {{ui:Read CSV}}: tasks and parties are matched by name, and any task or party that is not in the table is named and left out. Nothing is added by a CSV.
9. {{ui:Print}} gives the browser's print dialog for a clean page: the table and a key to the letters, nothing of the app around it.

## Good to know

- Every change is one step you can undo: Ctrl+Z and Ctrl+Y work in the table.
- The file keeps the table in one property set on the project, `CadCraft_Responsibilities`. Your own groups in Project information are not touched, even one called Responsibilities.
- A party is a name you type. Nobody is signed in, nothing is sent to anyone, and the table is never sent to an assistant. Names of people are in the file, so share it with care.
- Up to 60 parties and 1,000 tasks; names are cut at 120 characters.
- Not built: rights or sign-in for a party, notices, a link from a task to model elements, requests or submittals, the table on a sheet.
- The parties are also the ones of the project's [Deliverables](topic:deliverables): a party added or renamed in either is added or renamed in both.
