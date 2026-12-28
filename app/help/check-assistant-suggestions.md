---
title: Check an assistant's changes before you accept them
summary: Let an AI assistant or a script propose changes, see them drawn in the 3D view, accept the good ones and send the others back with a note. A worked example in a new building (in the lab).
section: tasks
order: 61
keywords: ai, assistant, suggest, suggestions, review, accept, reject, send back, note, preview, ghost, draft, tinted, approve changes, check changes, permissions, mcp, script, kept suggestions, drafts, reopen, closed the app, come back later
---

## What you will learn

How to let an assistant propose changes without making them, how to read what it proposes in the 3D view, and how to accept a change or send it back. This is in the lab. For everything an assistant can do, see [Let an AI assistant work with your model](topic:assistants).

## The colors

| In the 3D view | What it means |
|---|---|
| See-through green | An element the assistant would add |
| Tinted ochre | An element it would change |
| Tinted red | An element it would remove |

These drafts are not part of the model. A click goes through them to the element behind, and they are not saved or exported. Levels and grid lines have nothing solid to draw, so they are only listed. Drafts are drawn in the 3D view, not on plans, sections or sheets.

## 1. Allow suggestions only

1. Open {{ui:Settings}} and choose the **BimCraft** tab.
2. Choose **Assistants** in the list of sections, and tick **Let AI assistants and scripts use BimCraft**.
3. Leave **Read** ticked and tick **Suggest changes**.
4. Leave **Change the view and draw** unticked. If it is ticked, the assistant makes its changes at once and **Suggest changes** is grayed out, because it is already covered.

With these ticks the assistant can read the model and propose changes. The model and **Changes** stay as they are until you accept.

To have an assistant that may edit ask only about bigger changes, choose **Balanced** under **How often the assistant asks** in the {{ui:Suggestions}} panel. See [How often the assistant asks](topic:assistants#how-often-the-assistant-asks-just-do-it-balanced-ask-me).

An assistant working on your files without a window can be told to ask too, but a change it holds there does not arrive here: it is only reported to the assistant. See [Without a window](topic:assistants#without-a-window-scripts-and-the-command-line).

## 2. Get a first suggestion

Switch to the 3D view first, with **3D** in the view bar under the drawing: that is where the drafts are drawn. Then connect an assistant in CadCraft Studio and ask it, for example, "draw a 6 by 4 meter room on Level 1". To practice without an assistant, choose **New building**, open the browser's console and run this script, which plays the assistant's part:

```
const ask = (name, args = {}) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, 'my-script');
await ask('walls_add', { points: [[0, 0], [6000, 0], [6000, 4000], [0, 4000]], closed: true });
```

Four walls appear see-through in green, and the {{ui:Suggestions}} button in the top bar shows how many changes wait. Open it, then press **Accept all**. The walls are now real. Press **Clear decided suggestions** to tidy the list.

## 3. Read a set of changes

Ask the assistant for several things, or run these lines in the same console:

```
const { walls } = (await ask('walls_list')).result.structuredContent;
await ask('opening_add', { wall: walls[0].guid, kind: 'door' });
await ask('element_set', { guid: walls[1].guid, attribute: 'Name', value: 'Garden side' });
await ask('elements_delete', { guids: [walls[2].guid] });
await ask('walls_add', { points: [[8500, 0], [8500, 4000]] });
```

The panel lists one line for each change. The new door and the new wall are green, the walls that would change (including a neighbor whose corner would change) are ochre and the wall that would be removed is red. Under a change of name or property the panel shows the element, the property, the old value and the new value. A change made to a filter of many elements, rather than a list of them, shows the first 50.

Click a line to see that change on the model.

## 4. Send one back with a note

Under the line that removes a wall, type **Keep this wall** in the note field and press **Send back**. Its red tint goes away. The assistant reads your note the next time it lists its suggestions, and can propose something else. To drop a change without saying why, press the cross on its line, or **Reject all** for the whole set.

## 5. Accept the rest

Press **Accept the other 3**. The door, the name and the new wall are made, and the wall you kept stays. What one press accepts is one step in **Changes**, so one {{ui:Undo}} takes it all back. The tick on a single line accepts only that change, as a step of its own.

## Narrow it for one file

At the foot of the {{ui:Suggestions}} panel, **In this file** can set **Assistants may only suggest here** or **Assistants may only look here** for the open file. A file can only narrow what the app allows, never widen it. A new building that has not been saved has no settings of its own yet.

## Suggestions you have not decided are kept

If you close the tab, reload the page or open another file while changes wait, BimCraft keeps them (in the lab). When you open the same file again, the {{ui:Suggestions}} button shows, and the panel says how many were kept, from whom and when.

- **Bring back** lists them as waiting, marked **kept**. Nothing is made until you accept it. The file may have changed since, so look before you accept; a change that no longer fits is marked as not applied.
- **Discard** removes them.
- They are kept in this browser on this computer, for 30 days, for up to 20 files. They are not in the file, so they are not on another computer and do not travel with a copy you send.
- A building that has never been saved keeps none. Save it, and what is suggested after that is kept.
- A brought-back change is listed, but its draft is not drawn in the 3D view again.
- If there is too much to keep for one file, the oldest sets are dropped and the panel says how many.

## After you press Apply on a planned batch

When an assistant shows a plan (a card with **Apply** and **Discard**) and you press **Apply**, the card does not vanish. It becomes a receipt:

- A first line says **Applied as planned: 2 made, 1 changed, 0 removed**, or **Differs from the plan** with the same counts of what really happened. BimCraft compared the model with how it was just before, and with the plan. Under **Differs from the plan** each element is listed with the reason: planned but not changed, changed but not in the plan, made or removed that the plan did not say, or a count that is off. Click a line to select that element and zoom to it.
- Under it, the Design checks are run again on the model. Findings that were not there before the plan, on an element the plan made or changed, are listed grouped by the check's title; click one to select the element and zoom to it. Only BimCraft's core checks run, with your own typed figures.
- **Close** removes the receipt. A new plan from the assistant also replaces it. **Undo** still takes the whole batch back in one step.

### What was made or changed is lit up

In the 3D view, the elements the batch made are lit green and the elements it changed are lit ochre, drawn over whatever stands in front of them. Press **Clear highlight** on the card to remove the colors. They also go when you select something else, edit the model, or a new plan arrives. Removed elements and rooms have nothing to light.

### Replay the build

Press **Replay the build** on the card. The elements the batch made are hidden, then appear one step at a time while the view moves to each step. A line reads, for example, **Step 3 of 4: Wall, Door**, and names anything the step removed. A step with nothing to draw, such as one that only removes or changes data, is told together with the next one.

- **Pause** holds the current step, **Resume** carries on, **Step** shows the next one and holds, and **Stop** ends the replay.
- At the end, or on **Stop**, what is hidden, the view and your selection are as they were before.
- Moving the view yourself (drag, wheel, a view preset) stops the replay and shows everything again; the view stays where you put it.
- With reduced motion switched on in your system, the view jumps to each step instead of gliding.
- A replay changes only what you see. Nothing is saved in the model or in a saved view. Leave Walk before you press it.

This is not **Replay a steps file**, which makes changes in a model; see [Let an AI assistant work with your model](topic:assistants).

The comparison is made in memory: nothing is saved by it and the model is not changed by the check.

## Good to know

- Opening another file or reloading the page takes the list off the panel. What was waiting in a saved building is kept: see below.
- If you edit the model while changes wait, the panel says they were suggested before your edit, and the assistant is told with its next result. Look before you accept.
- A planned batch (the card with **Apply** and **Discard**) says out of date as soon as the model changes, and **Apply** is off with the reason. Ask for a new preview. See [When a preview or a suggestion goes out of date](topic:assistants#when-a-preview-or-a-suggestion-goes-out-of-date-in-the-lab).
- A change that can no longer be made, for example because you deleted its wall, is marked as not applied; the others are still made.
