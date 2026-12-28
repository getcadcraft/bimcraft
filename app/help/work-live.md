---
title: Work on one model together with TeamWork
summary: What changes in BimCraft while you are in a TeamWork session from CadCraft Studio: everyone's edits to the same IFC model, your own undo, and joining from a browser on the same network.
section: tasks
order: 199
keywords: live, camera, show cameras, follow, live teamwork, studio live, together, collaborate, session, share live, join, ifc, properties, rename, cursor, pointer, see each other, names, color, selection, undo, host
---

## What you will learn

What happens to an IFC model while several people edit it at the same time. CadCraft Studio starts and joins the TeamWork session (Share, Join); this page is about the model itself.

## Everyone edits at once

The host's model comes to everyone who joins. Rename elements, change their property values, place, swap or remove library items and elements as usual. Your own edits show at once; other people's appear a moment after they make them. When an edit changes what you see (an element placed or removed), BimCraft redraws the model and keeps your view.

- **Two people change one element:** the later change to the same line of the model wins. A property set shared by several elements is copied for the element you edit, as always, so the others keep their values.
- **An element someone just removed** can't be edited any more: your edit is taken back, and the status bar says why.
- Each person's new lines in the model get numbers of their own, so two people never make the same one.

## See each other

Everyone in the session has a color of their own. In the 3D view you see each person's pointer as an arrow in their color with their name beside it, on the element they are pointing at, and a dashed box in their color round each element they have selected.

In a 3D view each other person also shows as a small camera in their color with their name, where they look from, its lens and a short line pointing at what they look at. Click a camera to follow them: your view goes to theirs and moves with it until you move it yourself. A camera shows only while the place they look from is inside your picture, so zoom out to find people who are farther away. {{ui:Show cameras}} in the people list ({{ui:People (n)}}, top left of the view) turns the cameras off and on in this browser; pointers and selections stay. Someone who switches to a plan view has no camera until they are back in a 3D view. Someone who is walking shows as a figure instead of a camera: see [Walking with other people](topic:walk#walking-with-other-people).

Pointers, cameras, names and selections are only for the session: they are never saved in the file and never go into anyone's undo. They glide to where each person is, so they stay smooth on a slow connection too.

## Play a game together

With the Walk games add-on, everyone walking in the session can play in the building: see [Walk games](topic:walk-games).

## Undo undoes your own work

{{ui:Undo}} undoes your own last edit and leaves everyone else's alone. When someone changed the same thing since, nothing is undone and the status bar says who.

## Join from a browser

A teammate without Studio can scan the picture under the host's code with a phone, tablet or computer on the same network. BimCraft opens in the browser and opens the host's model once the host lets you in. An invite link lets someone join from another network: the host needs a Team Cloud Plan seat for the app, everyone else joins free, and the link works only while the host's session is open.

## Private notes stay with you

Notes marked **Private to my firm** never travel in a session: not to the people who join, not from them to the host. See [Private notes and a copy for another party](topic:private-notes-and-party-copies#in-a-live-session).

## When the session ends

Only the host saves the model. Everyone else keeps an unsaved copy: Save as IFC if you want to keep it.

:::note
Only the first model in the scene is shared. Opening another file during a session leaves the session in that window.
:::
