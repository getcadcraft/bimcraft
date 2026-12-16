---
title: Walk through a model
summary: Walk through an IFC model at eye height with the keyboard, with gravity keeping you on the floor and walls stopping you.
section: tasks
order: 31
keywords: walk, walkthrough, mouse wheel, scroll, trackpad, zoom, first person, fly, navigate, eye height, gravity, collision, wasd, inside, tour
---

## What you'll do

See a model as someone standing in it: walk down a corridor, into a room, up a stair.

## Steps

1. Open an IFC model and click {{ui:Walk}} in the toolbar.
2. Click the floor where you want to stand. You stand there with your eyes at {{ui:Eye height}} (1.6 m to start, shown and typed in the {{ui:Units}} you chose: 5'-3" in feet and inches, 1600 in millimeters; a bare number is in that unit, or write a unit such as 1.8 m), looking the way the view looked.
3. Move with {{key:W}} {{key:A}} {{key:S}} {{key:D}} or the arrow keys. Hold {{key:Shift}} to go faster. Drag in the view to look round.
4. Or turn the mouse wheel, or swipe with two fingers on a trackpad. {{ui:Wheel}} in the Walk bar chooses what it does:
   - {{ui:Move}} (to start): wheel away from you walks forward, toward you walks back. Walls, steps and gravity apply as with the keys. Hold {{key:Shift}} to go faster.
   - {{ui:Zoom}}: the wheel zooms where you stand. Stopping the walk puts the view's normal zoom back.

   Your choice is remembered.
5. Press {{key:Esc}} or click {{ui:Done}} to stop. The view stays where you were, ready to orbit.

## What you should see

- **Gravity** keeps you on the floor below you and takes you up steps and stairs. Turn it off to float: {{key:E}} or {{key:PageUp}} rises, {{key:Q}} or {{key:PageDown}} sinks.
- **Stop at walls** stops you just short of walls, doors and anything else in the way, and lets you slide along them. Turn it off to walk through.
- **Doors open by themselves** (on to start with): a door opens as you come to it, facing it or just past it, and shuts about a second after you are more than 2 m away. A door with one leaf swings the way the plan draws it, a double door opens both leaves, a sliding door slides along the wall, and any other door (folding, revolving, rolling, or one the file gives no way of opening) fades out and back. The door is the whole door piece, frame and leaf together, so the frame moves with it. A door that is more than four-fifths open does not stop you; the wall and what is left of the frame still do.
- With **Doors open by themselves** off, a shut door stops you. Press {{key:F}} to open the door in front of you, or click it. Walking back away shuts it again.
- A door whose custom property **Locked** is Yes (or True, or 1; on the door or its type, in any property set) stays shut, stops you, and says so when you press {{key:F}} or click it.
- Doors move only in the view: the model, the file and Undo do not change, and when you press {{key:Esc}} every door is back where the file has it. A saved walk plays back with the doors opening as you passed them once you have walked in this model. A [video rendered from a saved walk](topic:views-and-walkthroughs) shows them opening too. Windows, garage doors and lifts do not move.
- Hidden and see-through elements, and what a section cuts away, do not stop you and are not stood on.

## Common mistakes

- **Nothing happens when I press W.** The keys go to a box you are typing in: click in the view first.
- **I fell a long way.** There was no floor under the spot (an opening, or the floor is hidden). Turn gravity off, or start on a floor.

## Next

- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [Cut an IFC model with a section plane](topic:section-plane)
