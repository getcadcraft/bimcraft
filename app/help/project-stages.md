---
title: Project stages, from the brief to site instructions
summary: Start from a brief with target areas and see met or short as you draw, compare concept options against it, link specifications and details to types, review shop drawings, record site instructions against elements and keep priced change orders.
section: tasks
order: 80
keywords: brief, accommodation schedule, target area, met, short, rooms, concept options, options, massing, budget, specification, spec, detail, construction detail, type, shop drawing, review, approve, resubmit, site instruction, revision, cause, change order, variation, contract sum, approve, reject, field, stage
---

## What you'll do

Work through a project's stages in one panel: write the client's brief as rooms with target areas, compare concept options against it, keep the specification and construction details with the types they belong to, review shop drawings as they come back from the trades, record site instructions against the elements they change, and keep change orders with their cost and days.

## Steps

1. In the left panel open **Project stages**, then **Brief**.
2. Paste the rooms, one a line: `Living; 1; 30` means one room of 30 m². The count can be left out. Choose **Add the rooms**. Fill in the client, site, budget, tolerance and program, then **Save the brief**.
A list of rooms can also be turned into walls, doors and named rooms in one step: [Lay out rooms from a list](topic:lay-out-rooms-from-a-list).
3. Draw walls. Each room the walls make that has the brief room's name (a number after it, such as "Bedroom 2", is ignored) is counted. The **Accommodation schedule** says **Met**, **Short**, **Over** or **Not drawn**, with the difference in m².
4. To begin a new project this way choose **Start a new project from a brief**. It opens a new model, from one of your saved templates if you pick one, and puts the brief in as its first step.
5. Open **Options against the brief**. Every massing option kept in the model is drawn on one scale with its gross area, what the brief asks for, and how many of the brief's rooms fit. **Stack the brief here** puts the rooms into the option's floors, lowest first, and says what does not fit. Cost comes only from the project's price table; with no matching row it says "No rate".
6. Open **Types, specifications and details**. Each wall, door, window and floor type shows whether it has specification text, the details linked to it, and where the specification, the schedules and the sheets disagree. **Link a detail** adds a DetailCraft or CadCraft file, an address, or a sheet of this model.
7. Open **Shop drawings**. Select the elements a shop drawing covers in the model, then **Receive it**. Use **Approve**, **As noted** or **Revise** with the reviewer's name and note. **Resubmitted** makes the next revision of the same record and keeps the review history. The state is also written on each element.
8. Open **Site instructions**. Select the elements, give the cause and what it does to cost and time in your own words, and **Record it**. After an issue has been recorded, **Explain the changes since this issue** says which changed elements an instruction covers and which changed with nothing recorded.

## Change orders

In the lab. A change order is a priced change to the contract, numbered CO-001, CO-002 and so on.

1. Open **Project stages**, then **Change orders**. Select the elements it touches, give a title, cause, cost (a saving is negative) and days (calendar days), and choose **Add it**. It starts as **Proposed**. **From** takes the numbers of the site instructions or questions it rests on.
2. **Approve** or **Reject** asks for your name (the last one used is filled in) and a note. The order keeps who, when and the note for every step. An approved or rejected order's cost and days cannot be changed; **Reopen**, with a note, makes it proposed again.
3. Under **Contract** type the contract sum and end date, then **Save the contract**. The totals show approved and pending cost and days, the number rejected, the contract sum plus the approved costs, and the end date plus the approved days counted as calendar days. The currency is the one in the model's price table; with none, type its three-letter code.
4. On a site instruction, **Make a change order** fills the form with its title, cause and elements. Cost and time come over only when they are plain numbers; otherwise the old words are shown beside the empty boxes. The instruction then reads "see CO-001".
5. Click an order to select its elements. Their properties list the orders that touch them (`CadCraft_ChangeOrder`).
6. **Save the log (CSV)** writes every order with its decision, with the totals at the foot.
7. **Edit** changes what an order says, and **Use the selected elements** replaces what it covers. **×** removes an order after you confirm; Undo brings it back.

Change orders are records inside the model file: nothing is mailed or shared, and the name typed at approval is not a signature or a check of who you are. Designer is responsible for confirming values. An issue history file (`.issues.json`) carries an order's number, title and status, not its cost and days.

## Good to know

- Every step is one Undo. Nothing is refused: a brief that is not met, a type that disagrees with its text, or an overdue shop drawing is a warning or a note in Problems.
- The brief rooms are spaces without walls. They carry a target, not a drawn area, so room schedules and COBie never count them as drawn rooms.
- A layout only stacks rooms into floors by area. It draws no walls.
- The specification text is written in Documents from the model. Here it is only compared with the model's own sizes: no standard's clause is ever written for you.
- Shop drawings and site instructions are records in the same history as the Issues and revisions panel, so both panels show them.
- The state of a shop drawing is a property of each element (`CadCraft_ShopDrawing`), and a site instruction is `CadCraft_SiteInstruction`, so Find and Color by property can use them.
- Field-verified marks (Stage 7) are in Properties under Verification.
