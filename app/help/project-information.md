---
title: Project information, with fields and groups of your own
summary: Type the client, the plot, the permit number and the design team once, in groups that suit your office. Title blocks you draw, documents and schedule headings take their values from there. The values are kept in the file as plain property sets.
section: tasks
order: 90
keywords: project information, project data, client, plot, permit number, design team, approvals, fields, groups, title block, sheet, document, schedule heading, csv, property set
---

## What you'll do

Keep the facts about the job in one place: who the client is, where the plot is, the permit number, who is on the design team. Make groups and fields of your own. Every title block you draw, every document and every schedule heading can print them, so a change is made once.

## Steps

1. Open {{ui:Project information}}: under the project tree in the left panel, in the File menu, or in the project browser. There are five ready groups: Project, Site, Client, Design team and Approvals.
2. Type a value in a field, for example the client's name. It is saved when you leave the box, and each change is one step you can undo.
3. Under a group, type a name beside {{ui:Add field}}, choose its kind (text, long text, date, number, yes or no, link) and press {{ui:Add field}}. Type a name beside {{ui:Add group}} to make a group. Rename a field or a group by changing its name box. The delete buttons remove one.
4. To put a field in another place, drag its grip (the dots at its left) onto another field or onto a group. Without a mouse use the arrow buttons to move it up or down in its group, and {{ui:Move to group}} to send it to another group. Groups have their own arrow buttons.
5. {{ui:CSV out}} saves every field as a table, one row each. Change the values in a spreadsheet and bring them back with {{ui:CSV in}}: values are taken by the field's key, and a row that does not fit is named and left out.

## Codes adopted

At the foot of the form, {{ui:Codes adopted}} records which editions of codes the project follows: code name, edition, the date it was adopted and a note. Fill the boxes of the last line and press {{ui:Add code}}; change a row in its boxes, move it with the arrows, or delete it. The list is what you type: BimCraft does not look codes up and does not check the model against them. It is kept in the file, apart from the field groups.

In the title block designer pick {{ui:Codes adopted}} (the word `{{@codes}}`) to print them as one text, each name with its edition. Schedule headings and documents (`{{project codes}}`) take the same text.

## Use the fields

- **Title blocks.** In the title block designer, the field pick lists the project's fields by group. Choosing one puts a word such as `{{@client.name}}` on the drawing; each sheet using the block prints the project's value. A value typed on a sheet (under {{ui:Sheets}}) is used instead, so sheets you already have do not change.
- **Documents.** `{{project client.name}}` prints the value of a field. The word after `project` is the field's key, which a rename does not change, so documents keep working. The key is in the CSV.
- **Schedules.** Above a schedule, type a heading line and use {{ui:Add a project field}} to put fields in it, for example `Doors for job {@project.number}`.
- The project's name, long name and phase are the project's own, so the title bar, sheets and schedules that show the name follow when you change it here.

## Good to know

- The file keeps one property set a group on the project, named as the group, so other programs read them as plain properties. A set that came from another program shows as a group of its own: its values can be changed, the group stays.
- A template made from the project keeps the groups and the fields and leaves the values empty.
- Names and addresses of people may be typed here. They are in the file, so share the file with care. They are never sent to an assistant.
- Up to 40 groups and 500 fields. Dates are year-month-day.
- Who does, approves, is asked and is told for each task is kept in a table of its own: see the help topic Responsibilities.
- Not built: fields per building or per level, formulas between fields, rights per group.
