---
title: Walk through a model
summary: Walk through an IFC model at eye height with the keyboard, with gravity keeping you on the floor and walls stopping you.
section: tasks
order: 31
keywords: drive, vehicle, car, driver, walk, walkthrough, mouse wheel, scroll, trackpad, zoom, first person, fly, navigate, eye height, gravity, collision, wasd, inside, tour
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

Walking from a [saved view that keeps render settings](topic:views-and-walkthroughs#render-settings-of-a-saved-view) keeps its brightness, white balance and lens. Going to another view stops the walk and applies that view's.

## What you should see

- **Gravity** keeps you on the floor below you and takes you up steps and stairs. Turn it off to float: {{key:E}} or {{key:PageUp}} rises, {{key:Q}} or {{key:PageDown}} sinks.
- **Stop at walls** stops you just short of walls, doors and anything else in the way, and lets you slide along them. Turn it off to walk through.
- **Doors open by themselves** (on to start with): a door opens as you come to it, facing it or just past it, and shuts about a second after you are more than 2 m away. A door with one leaf swings the way the plan draws it, a double door opens both leaves, a sliding door slides along the wall, and any other door (folding, revolving, rolling, or one the file gives no way of opening) fades out and back. The door is the whole door piece, frame and leaf together, so the frame moves with it. A door that is more than four-fifths open does not stop you; the wall and what is left of the frame still do.
- With **Doors open by themselves** off, a shut door stops you. Press {{key:F}} to open the door in front of you, or click it. Walking back away shuts it again.
- A door whose custom property **Locked** is Yes (or True, or 1; on the door or its type, in any property set) stays shut, stops you, and says so when you press {{key:F}} or click it.
- Doors move only in the view: the model, the file and Undo do not change, and when you press {{key:Esc}} every door is back where the file has it. A saved walk plays back with the doors opening as you passed them once you have walked in this model. A [video rendered from a saved walk](topic:views-and-walkthroughs) shows them opening too. Windows, garage doors and lifts do not move.
- Hidden and see-through elements, and what a section cuts away, do not stop you and are not stood on.

## Lights, switches, flashlight and fog

- **The model's light fittings light the rooms** when the {{ui:Mood}} is {{ui:Night}}. {{ui:Fittings}} under the view (beside Mood) chooses {{ui:Off}}, {{ui:On at night}} (the start) or {{ui:Always on}}. Each fitting's color, strength and beam angle are those the model gives (800 lumens when it gives none); a fitting the model has switched off stays dark. The eight nearest lit fittings are drawn at a time.
- **Switches.** Click a switch within 1.5 m, or face it and press {{key:F}} (a door in front comes first): every fitting linked to it goes off, or on. Click a fitting within 1.5 m to switch just that one. Link fittings to switches with the [Electrical](topic:electrical-plan) tool. A switch with no fittings linked says so.
- What you switch is kept for your visit only: the model, the file and Undo do not change, and others in a shared session do not see it. {{ui:Reset lights}} in the Walk bar goes back to the model.
- **Flashlight.** Press {{key:L}} or {{ui:Flashlight}} in the Walk bar for a narrow warm beam that follows the view. It goes off when the walk ends and is never in a saved picture.
- **Fog.** {{ui:Fog}} under the view: {{ui:Off}}, {{ui:Light}} or {{ui:Thick}}. It takes the color of the sky behind the model and stays on while you walk.
- A lamp's light reaches about one and a half to two room heights. Only the two nearest cast shadows (with the Evening and Night moods), so the others can show a little through a thin wall.
- With safe graphics on, fittings, fog and flashlight are off.

### Set it from a script

An add-on with the `walk` permission calls `api.walk.look`, and the Python console and a connected assistant have the same call as `view_look`. This stages a dark, foggy walk with two fittings on and the flashlight on (put two of your fittings' GlobalIds in):

```js
const a = '2O2Fr$t4X7Zf8NOew3FLOH', b = '1hOSvn6df7F8_7GcBWlRGQ';
await api.walk.look({ time: 'night', fog: 'light' });
await api.walk.look({ fittings: 'all off' });
await api.walk.look({ fittings: [{ guid: a, on: true }, { guid: b, on: true }] });
await api.walk.look({ flashlight: 'on' });
```

`fittings` takes `'model'`, `'all on'`, `'all off'` or a list; every key is optional, and the call returns the state it set.

## Games

The Walk games add-on puts a {{ui:Games}} button on the Walk bar, with computer-run characters and a score board: see [Walk games](topic:walk-games).

## Walking with other people

In a [shared session](topic:work-live), everyone who is walking is drawn as a figure in their color, with their name over the head. This is what the others see of you, and you of them, whether or not you are walking yourself.

- The figure stands where your feet are, faces the way you look, is as tall as your {{ui:Eye height}} says, and swings its legs and arms as you walk. It moves a fraction of a second behind you. It disappears when you stop walking or leave the session.
- While someone walks, the figure takes the place of their camera. Click the figure or its name to follow them.
- You walk through figures: they do not stop you. They are not part of the model, so they cannot be selected or snapped to, and they are not in the file, schedules, clash checks or exports. A picture or a walk video shows them as the view does.
- **Doors.** When you open a door with {{key:F}} or a click, or one opens by itself while you are within 0.75 m of it, your figure reaches for the handle, holds it while the door swings and lets go. At a locked door the hand goes to the handle and comes back. The handle is the one modeled on the door, or else a point 1 m above the floor at the free edge. Doors still move only in the walker's own view: on the others' screens the door stays as the file has it.
- **Your own hand.** An arm of yours comes in from the lower edge of the view at a door. {{ui:Show my hand at doors}} in the Walk bar turns it off. That changes only what you see: the others still see your figure take the handle.
- A person in a headset keeps their own head and hands, with no figure.

## Drive a vehicle

A vehicle that is placed in the model can be got into and driven while you walk, to see a yard, a garage or a drive from the driver's seat. A vehicle here is a transport element (the Library's cars are) 2.5 to 12 m long that stands on a floor. Lifts, escalators and cranes are not driven.

1. Start **Walk** and go to the vehicle. Facing it within 2 m, the hint {{ui:F: drive}} appears. Press {{key:F}}, or click the hint.
2. You sit in the driver's place: 1.2 m over the floor, left of the middle, looking forward. Drag to look round.
3. {{key:W}} or the up arrow drives forward, up to 5 m/s, or 10 m/s with {{key:Shift}}. {{key:S}} or the down arrow brakes, then reverses, up to 2 m/s. {{key:A}} {{key:D}} or the left and right arrows steer, up to 32 degrees; the steering comes back when you let go. With no key held the vehicle rolls to a stop. It turns as a vehicle does, never on the spot. On a touch screen the Walk bar's arrows drive it.
4. When it is nearly stopped, press {{key:F}} to get out. You stand beside the driver's side, or the other side if that one has no room. If neither has, the app says so.
5. End the walk. If you left a vehicle somewhere else, a bar asks {{ui:Put it back}} or {{ui:Keep it here}}. Put it back leaves the model as it was. Keep it here moves and turns the element: an ordinary change that one Undo takes back, sent to a shared session like any other.

What happens while you drive:

- **Floors.** Each axle stands on the floor under it, so the vehicle tilts on a ramp. It climbs up to 20 % and does not take a step over 0.15 m.
- **Walls and elements.** It stops just short of what its front (or rear, when reversing) would hit, and does not slide along it. Doors do not open for a vehicle.
- **People.** It comes no closer than 0.5 m to a person: others walking in the session, the walkers of a People run in the 3D view, and people placed in the model (found by a name such as Person or Child). It brakes and says {{ui:Someone is in the way}}.
- **Wheels.** A Library car's own four wheels roll, and the front pair steers. Any other vehicle moves in one piece, with wheels drawn at two axles when its underside is within 0.5 m of the floor, and none otherwise.
- **In a shared session** the others see the vehicle move with its wheels and your figure in the seat. Pressing {{key:F}} on it, they are told who is driving. A vehicle you left elsewhere stays there for them until you choose, or leave the session.
- **The model is not changed** by driving: only {{ui:Keep it here}} changes it. Keeping moves the element level; the tilt of a ramp is not written to the file.
- **Saved walks** play the walker only. Driving is not recorded in them or in their videos.

This is for looking round a model. It does not check turning paths or whether a real vehicle can make a maneuver.

## Common mistakes

- **Nothing happens when I press W.** The keys go to a box you are typing in: click in the view first.
- **I fell a long way.** There was no floor under the spot (an opening, or the floor is hidden). Turn gravity off, or start on a floor.

## Next

- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [Cut an IFC model with a section plane](topic:section-plane)
