---
title: Sun shadows and the sun path
summary: Show the sun's shadows on plans, elevations and sections for any date and time, see the sun's path in 3D, and make a shadow study as pictures, a video or a sheet.
section: tasks
order: 33
keywords: sun, named sun, suns, summer sun, winter sun, compare shadows, shadow, elevation shadows, section shadows, sun section, video, shadow study, compass, sun arc, shadows, shadow plan, site plan, sun study, sun path, date, time, sunrise, sunset, planning, neighbors, daylight, ground shadow
---

Turn on **Sun shadows** on the view bar of a plan, an elevation or a section to see the shadows the building throws at a date and time you choose. The building itself is not changed.

## Switch it on

1. Set the project's place first: latitude and longitude in the site settings (the same place the render and the sunshade use). With no place, the view bar says so and draws nothing.
2. Tick **Sun shadows**. Pick the **Date**, drag the **Time of day** slider and set the **Tone** (gray, per cent).
3. The line beside it gives the sun's height and compass direction. Past sunset or before sunrise the shadow goes and the line gives the sunrise and sunset times of that day. Next to it, read only, are the project's place and how far true north is turned from project north.

Times are the place's local standard time, taken from its longitude. Summer time is not added. True north comes from the project, so a turned building casts its shadow the right way.

## Where the shadow falls

- On the ground, taken as flat at level 0. Walls, columns, floors, roofs (pitched ones too) and massing blocks all cast. It is not drawn inside the building.
- On flat floors and flat roofs that are lower than other parts of the building. Open the plan of the level that looks down on the lower roof: the higher part's shadow lies on it.
- On plans, pitched roofs do not receive a shadow, only throw one. Terrain relief and plants neither throw nor receive one.

## Named suns

A named sun is a date and a time of day that you keep with the project, such as *Summer noon* or *Winter 3 pm*. Each plan, elevation and section picks its own, so two views can show different shadows.

1. Tick {{ui:Sun shadows}}, set the **Date** and the **Time of day**, press {{ui:Suns…}}, type a name and press {{ui:Add from the date and time shown}}. In the same window you can rename a sun, change its date or time, or remove it. A project keeps up to 24, each name up to 40 characters and used once.
2. In the list on the view bar pick {{ui:Project sun}} or a named sun. The list works while {{ui:Sun shadows}} is on.
3. While a named sun is picked, changing the date or time on the view bar changes **that sun**, and so every view that uses it. The bar says how many use it.
4. Removing a sun puts the views that used it back on the project sun, and the window says how many.

A view placed on a sheet follows the sun of the view it was made from. To give it another, pick the view on the sheet and choose under {{ui:Sun}}: the view's own, the project sun or a named one. It follows later changes of that sun. The sun path and the shadow study opened from a view start at that view's sun.

Every change is one step of Undo, and the suns are saved in the project file.

## Elevations and sections

Open an elevation or a section and tick **Sun shadows** on its view bar. Each view has its own switch and tone, and uses the project's date and time unless it picks a named sun.

- Each face you see carries the shadow that falls on it: a balcony slab on the wall under it, a window's head in its recess, one wing on another. Sloped roofs you can see take shadows too.
- A face turned away from the sun is toned whole.
- In a section the faces beyond the cut are shaded and the cut itself stays as it is. The whole building still throws its shadows, the part in front of the cut too, so a room is as sunny as it would be when built.
- Clear glass lets the sun through: it throws no shadow. It still shows the shadow that falls on it.
- When the sun is down nothing is drawn and the view bar gives the sunrise and sunset times.
- Linked models and terrain neither throw nor receive a shadow on these views.

## Shadow study

With Sun shadows on, press **Shadow study…**.

1. Choose **Through a day** (date, From, To and the step in minutes) or **Through the year** (one time of day, on the 21st of each month).
2. Choose the output. **Numbered pictures in a zip** saves one PNG picture of the view for each time, labeled with its date and time. **One video file** saves a WebM video with one frame for each time, two a second. **One looping GIF** saves one picture file that loops for ever, two frames a second, at most 900 pixels wide and 256 colors, for places that cannot play a video; choose the video for full size. **One new sheet of small views** adds a sheet with the views in a grid, each titled with its date and time, and opens it.
3. Press **Make the study**. **Cancel** stops a long run and writes nothing.

The study is of the view you are on: a plan, an elevation or a section. If your browser cannot make a video, it says so and you can save the pictures.

## Sun path in the 3D view

Press **Sun path** beside the 3D view's switches.

- A compass ring lies on the ground round the model, with the sun's arcs for 21 June (orange), 21 December (blue), the March equinox (green; September is nearly the same) and the date you chose (red), with the hour on each hour tick.
- The yellow disc is the sun at the chosen time, at the sun of the plan, elevation or section you are on (its named sun, or the project sun). **Drag it along the red arc** to set the time; with a named sun picked, that changes the named sun. In split view the plan's shadow follows.
- The 3D view's light and shadows come from that sun. The 3D view has no list of suns of its own: it uses the date and time of that view, and you can change them in either place.
- Sunrise and sunset are written under the view. In the southern hemisphere the arcs lie to the north.

## Sheets, print and other programs

- The switch and tone of each plan, elevation and section, the project's date and time, the named suns and the sun each view picks are kept in the file (one undo step each).
- The shadow is in the print and PDF and on sheets that place the view. In a DXF or DWG of a plan it is a solid gray hatch on its own layer, A-SUNS. A DXF or DWG of an elevation or a section has no shadow.

## What is not in it

A sun placed in the model as an object, and moon, tide or climate studies.

See also [how long the sun reaches each room and the site](topic:daylight-factor), [the real-time look](topic:live-view) and [Views and sheets](topic:views-and-sheets).
