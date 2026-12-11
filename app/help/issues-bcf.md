---
title: Issues and BCF files
summary: Save a view of the model as an issue, give it a person, a due date and labels, keep several views in it, turn failed checks into issues, and share them as BCF 2.1 or 3.0 files.
section: tasks
order: 29
keywords: assign, assigned to, due date, late, overdue, label, priority, edit issue, view, make issues, bcf 3.0, bcf, bcfzip, issue, issues, topic, viewpoint, clash report, coordination, comment, snapshot, open bcf, save bcf, export, import
---

## What you'll do

Point at a problem in the model and keep the view that shows it, then hand it on in a BCF file, the format other coordination tools read and write.

## Steps

1. Open an IFC model and set up the view: orbit to it, pick the elements involved, hide what is in the way, cut it with a section plane or box.
2. Click the {{ui:Issues}} tab on the right, then {{ui:New issue from this view}}.
3. Type a title, and a comment if you like; choose a status, and if you wish a person, a due date, a priority, a type and labels; give your name or e-mail (signed in, your account's name is filled in; see [BimCraft settings](topic:settings#your-name-on-issues)). Click {{ui:Create issue}}.
4. Click {{ui:Show}} on an issue to put its view back.
5. Pick {{ui:BCF 2.1}} or {{ui:BCF 3.0}} next to {{ui:Save BCF}}, then click {{ui:Save BCF}} to download every issue as one `.bcf` file.
6. To see issues someone else made, click {{ui:Open BCF…}} and choose their `.bcf` or `.bcfzip` file.

## Change an issue

- Click {{ui:Edit}}, change the title, description, status, type, priority, person, due date or labels, then {{ui:Save changes}}. The issue records when it was changed and by whom (your name on issues).
- For a label, type it and press {{key:Enter}} or {{ui:Add label}}. The names and labels already used are offered as you type.

## Several views in one issue

1. Set up the view, then in the issue's editor click {{ui:Add this view}}: the camera, the section, the picked elements, what is hidden and any colors are kept with a picture.
2. {{ui:Show}} puts back the first view; the arrows under the issue step through the others.
3. In the editor, the arrows beside a view move it earlier or later, and the cross deletes it.

## Find issues

- Filter the list by {{ui:Assigned to}}, {{ui:Labels}}, {{ui:Status}} or {{ui:Due date}}, and use {{ui:Sort by}}. Filtering only changes what you see: {{ui:Save BCF}} writes every issue.
- An issue past its due date that is not closed is marked {{ui:Late}}.

## Make issues from a check

- After [Check against an IDS](topic:check-against-ids), {{ui:Make issues}} writes one issue for each failing specification, with the failing elements and a view framed on them.
- After a [clash check](topic:clash-check), {{ui:Make issues}} writes one issue for each group of clashes and one for each clash outside a group.
- Run it again later and the same issues are updated, not doubled: your person, date, labels, comments and added views stay, and so does a title or description you changed. An issue whose rule now passes, or whose clashes are gone, is left as it is for you to close.
- When you group clashes after making issues, issues nobody has worked on whose clashes are now in a group are removed.
- {{ui:Take back}} at the top of the list undoes the last {{ui:Make issues}}. It is offered until you change, add, delete or open an issue; the model's own Undo does not touch issues.

## What you should see

- Each issue in the list with a picture of its view, its title, status, author and date.
- {{ui:Show}} puts back the camera, the picked elements, what was hidden (or the only things shown) and the section. Elements are found by their GlobalId in every open model; the status line says if some are not there.
- A section plane or box from another tool is shown when it lines up with the model's axes; tilted or extra planes come back as a section volume (up to 6 planes). An issue keeps the first box of a volume of several boxes.

## Good to know

- A person assigned to an issue is a name written in the file. Nothing is sent to them and there are no accounts.
- A due date is a day: it is written at noon UTC, and a date from another program shows as the day written in its file.
- What another program put in a BCF file that BimCraft does not show (related topics, document links, its own entries) is written again when you save.
- The file keeps the view in the model's own coordinates, so other tools put the camera in the same place.
- Issues stay in this tab until you save them. Opening another model keeps the list; open the model the issues are about before you show them.
- A parallel (orthogonal) camera from another tool is shown with this viewer's perspective camera, backed off so the same part of the model fills the view.

## Common mistakes

- **Show moved the camera somewhere odd.** The issue was made on another model or with other coordinates. Open the right model first.
- **The file will not open.** It is not a BCF zip, or it is damaged; the status line says why.

## Next

- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [Cut an IFC model with a section plane](topic:section-plane)
