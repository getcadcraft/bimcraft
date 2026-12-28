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

With only a plan, section or elevation on screen, a new issue or an added view keeps that 2D view, not a camera. To keep a camera, show the 3D view first.

## Draw markups over an issue's views

Choose an issue in the list (click its title). The {{ui:Markup}} row appears under it, and in the sheet window.

1. Pick a tool: {{ui:Cloud}}, {{ui:Arrow}}, {{ui:Text}}, {{ui:Freehand}}, {{ui:Dimension check}} or {{ui:Stamp}}. Press the tool again, or {{key:Esc}}, to stop.
2. Draw on a sheet, a floor or ceiling plan, a section, an elevation or the 3D view. Drag for a cloud or a free line; drag or click twice for an arrow or a dimension check; click once for words or a stamp. Words for an arrow, a cloud or a text go in the {{ui:Words}} box first.
3. A stamp reads Approved, Rejected, Revise, For information or your own words, with your name and the date.
4. With no tool picked, click a markup to select it: drag it to move it, change its words or color, or press {{key:Delete}} (or {{ui:Delete markup}}). Each change is one Undo step.

In 3D the points are picked on the model, so the markups stay on the elements as you turn the view. A 3D view placed on a sheet shows them too.

The first markup on a sheet, plan, section or elevation adds that view to the issue; click its name under the issue to open it again. {{ui:Hide this issue’s markups}} and {{ui:Hide all markups}} take them off the screen and off printed output until you show them again or reload the page. A new sheet must be saved once before you draw on it.

A PDF puts all markups on one layer named **Markups** that a PDF reader can switch off; DWG and DXF output put them on the `MARKUPS` layer. Untick {{ui:Print markups}} to leave them out altogether; this browser remembers the choice. An issue holds up to 500 markups.

## Worked example: mark up the sample house

This takes a few minutes and uses the sample house. It is in the lab build.

### Make the issue

1. Open the sample house and choose the {{ui:Plan}} view. Click the {{ui:Issues}} tab, then {{ui:New issue from this view}}.
2. Type the title `Widen the front opening` and your name, then click {{ui:Create issue}}. The {{ui:Markup}} row appears under the new issue.

### Mark the plan

1. Pick {{ui:Cloud}} and drag a box round the wide opening at the bottom of Room 1.
2. Type `Widen this opening` in {{ui:Words}}, pick {{ui:Arrow}}, and drag from an empty spot to the cloud.
3. Pick {{ui:Dimension check}}. Click the outside of the left wall, then the outside of the right wall on the same line. The distance is written on the line: about 45'-11" across the sample house. It measures between your two clicks, so zoom in when the exact face matters.
4. Choose **Revise** in the stamp list, pick {{ui:Stamp}} and click beside the house.

### Point at something in 3D

1. Choose the {{ui:3D}} view and zoom to the house.
2. Pick {{ui:Arrow}}, click the ground beside the house for the tail, then click the roof edge for the head. Both clicks must land on something in the model.
3. Type `Check this roof edge` in {{ui:Words}}, pick {{ui:Text}} and click the tail of the arrow. Press {{key:Esc}} and turn the view: the arrow stays on the house.

Now click {{ui:Save BCF}} to hand the issue on, or save the model: the issue and its markups are kept in it.

## Find issues

- Filter the list by {{ui:Assigned to}}, {{ui:Labels}}, {{ui:Status}} or {{ui:Due date}}, and use {{ui:Sort by}}. Filtering only changes what you see: {{ui:Save BCF}} writes every issue.
- An issue past its due date that is not closed is marked {{ui:Late}}.

## Private issues and comments

In the edit form of an issue, tick **Private issue**, or **Private comment** under a comment. Choose **For party** beside Save before saving the .bcf file and what is private to other parties is left out. The mark is kept in a file of BimCraft's own inside the .bcf; other programs ignore it and show everything. See [Private notes and a copy for another party](topic:private-notes-and-party-copies).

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
- Issues and their markups are kept in the model: they are in the IFC when you save it and in the recovery copy, so a saved file holds more than it did before. Making or changing an issue counts as a change to the model (one Undo step). Pictures of views are not kept in the model; they are made again when you save a BCF file. With a model that cannot be edited, the list stays in this tab only.
- A BCF file carries the markups: BimCraft brings them back ready to edit, other programs get the pictures with the markups drawn in and the 3D lines. Opening a file again adds only what is new to an issue already in the list. Another program's lines come in as 3D line markups.
- A parallel (orthogonal) camera from another tool is shown with this viewer's perspective camera, backed off so the same part of the model fills the view.

## Common mistakes

- **Show moved the camera somewhere odd.** The issue was made on another model or with other coordinates. Open the right model first.
- **The file will not open.** It is not a BCF zip, or it is damaged; the status line says why.

## Next

- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [Cut an IFC model with a section plane](topic:section-plane)
