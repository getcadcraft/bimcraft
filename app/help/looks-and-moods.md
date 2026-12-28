---
title: Looks and moods in the 3D view
summary: Draw the 3D view as Hidden line, Clay, Toon, Sketch, Line and wash or Watercolor, add Soft shading in corners, light it as Day, Evening or Night, move the sun with the Time slider, and keep them in a saved view.
section: tasks
order: 27
keywords: soft shading, darker corners, contact shading, ambient occlusion, look, looks, mood, moods, hidden line, clay, toon, sketch, line and wash, watercolor, watercolour, day, evening, night, time, sun, shadows, presentation, 3D view, saved view, hand drawing, render
---

## What you'll do

Show a scheme the way you want it read: as a clean line drawing, a white clay model, a flat toon picture, a pencil sketch or a soft wash, and in the light of noon, dusk or night.

## How

1. Open a model and the 3D view. Under the top-left corner of the view are {{ui:Look}}, {{ui:Mood}} and {{ui:Time}}.
2. Pick a {{ui:Look}}: {{ui:Shaded}} and {{ui:Wireframe}} are the views you already had. {{ui:Hidden line}} is white faces and black edges, with no shading. {{ui:Clay}} is one matte material with soft shadows, glass kept clear. {{ui:Toon}} cuts the light into three flat steps and adds an outline. {{ui:Sketch}} is pale faces with a hand-drawn outline. {{ui:Line and wash}} is thin lines over soft, pale colors. {{ui:Watercolor}} is a wash that darkens at the edges, on paper grain.
3. Pick a {{ui:Mood}}: {{ui:Day}} is the view as it was. {{ui:Evening}} is a low, warm sun with long shadows. {{ui:Night}} is dark with a faint blue light.
4. Drag {{ui:Time}} to move the sun through the day. The Mood list follows the hour.
5. Open {{ui:Views}} and save the view: the look and the time of day are saved with it and come back when you open it. They are kept in the file as a property of the view; a program that does not know them ignores them.

## Soft shading

In the lab build. Tick {{ui:Soft shading}}, beside the Look list, to make inside corners and the lines where surfaces meet (a wall on the floor, a shelf against a wall) a little darker, so a room reads as a room. It works with {{ui:Shaded}} and with every look; on {{ui:Clay}} it takes the place of Clay's own simpler contact shading. With {{ui:Shaded}} your colors, glass, fog and painted materials stay as they are and only the shading is added.

- It is worked out from the picture on screen, so only what you see can darken something: a surface outside the view or hidden behind another casts nothing. It is an aid to reading shapes, not a daylight or lighting result.
- It reaches about half a metre from a corner.
- Save the view and the choice is saved with it (in the file, as a property of the view; a program that does not know it ignores it). A view saved without it shows without it. A view template can set it too.
- It shows in Walk, in the picture the 3D view saves, in pictures an assistant takes of the 3D view and on sheets for the views that keep it.
- On a large model (more than about 400,000 triangles) it waits while you orbit, walk or look round, and comes back when the view rests.
- It is off, and greyed with the reason, with safe graphics or Light graphics on (see [When the 3D view does not start](topic:3d-view-will-not-start)), and it is not drawn on a computer that draws the view with its processor, or in {{ui:Wireframe}}.
- In the four-view layout only the view you are working in shows it; the other three do not.
- Videos (walkthrough and presentation) and the Render dialog's pictures are made by their own renderer and do not use this switch.

## Good to know

- The line looks are made from the picture itself: edges come from the depth and the angle of the faces, so they are drawn in screen pixels and follow the screen's pixel density. The look is drawn again whenever the view rests, and the same view always gives the same picture: the hand-drawn wobble of {{ui:Sketch}} is fixed, so it does not shimmer.
- On a large model (more than about 400,000 triangles) the look is left off while you orbit and applied when you let go.
- {{ui:Toon}} and the wash looks use the colors of the Color tab when a color-by-property view or a ready look is on: see [Color elements by a property](topic:color-by-property).
- The sun is placed from the project's site: its latitude and its true north (the north of the file's site, so a building turned on its site gets its shadows on the right sides). Pick a {{ui:Date}} to place the sun for that day; empty is the equinox. The card under the view shows the sun's height and bearing, and says when the project has no place, in which case the sun uses latitude 48° N. Noon with no date picked is the view as before, whatever the place. Shadows from the sun show for {{ui:Clay}} and whenever the time is not noon.
- {{ui:Night}} lowers the light and switches the model's light fittings on (set {{ui:Fittings}} to {{ui:Off}} to keep them dark, or {{ui:Always on}} to light them by day too). {{ui:Fog}} beside it adds light or thick fog. Both show in pictures the 3D view saves and on sheets; a saved view does not keep them. See [Walk through a model](topic:walk).
- If the browser cannot draw a look, the view is shown {{ui:Shaded}} and says so.
- A look draws the surfaces itself, so the painted pictures of materials (brick, wood and the like) are taken off while a look is on, in the 3D view, in the picture it saves and on a sheet; {{ui:Shaded}} brings them back.
- Not covered: plans and sections, a look of your own, and the path traced picture, which stays in the Render dialog: see [Render](topic:render). The picture the 3D view saves (for a pack or an issue) is drawn with the current look and mood. A saved 3D view can be placed on a sheet, where it is a picture with its look and time of day: see [Elevations, sections and sheets](topic:sheets). Plans, sections and elevations on sheets are lines and take no look. The four-view layout still shows the view as it was before.
