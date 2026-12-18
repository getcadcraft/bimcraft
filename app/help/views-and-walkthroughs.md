---
title: Save views and walkthroughs
summary: Keep camera views of the model by name, go back to them, play them one after another, and record a walk through the building to play back.
section: tasks
order: 34
keywords: views, saved views, camera, cameras, viewpoint, scene, scenes, tour, presentation, walkthrough, walk through, fly through, record, play, path, animation
---

{{ui:Views}} on the toolbar keeps cameras of the 3D view in the model's file, so you and anyone you send it to can go straight back to them.

## Save a view

1. Set up the 3D view: orbit, zoom, hide what you don't want.
2. Click {{ui:Views}}, type a name (or keep the one offered) and click {{ui:Save view}} or press {{key:Enter}}.

Saving with a name that is already in the list updates that view. Click a view's name to go back to it; the camera moves there smoothly.

The arrows change the order, the pencil renames, the bin deletes. Each change is one step, so {{key:Ctrl+Z}} undoes it.

## Play the views

{{ui:Play the views}} moves from one view to the next in the list's order, stopping a moment at each. {{key:Esc}} or {{ui:Stop}} ends it.

## Record a walkthrough

1. Turn on [Walk](topic:walk) and start walking inside the building.
2. In {{ui:Views}}, click {{ui:Record a walk}}.
3. Walk with {{key:W}} {{key:A}} {{key:S}} {{key:D}} and look round with the mouse.
4. Click {{ui:Stop recording}}. The walk is saved as "Walk 1", with its length.

Click a walk to play it back as you walked it. {{key:Esc}} stops it. Doors open for the walker as you [walked](topic:walk) them.

## Render a walkthrough as a video

Click the film icon beside a walk. The video dialog draws every frame of the walk with the Render settings you chose last, at the size, frame rate and quality you pick here. Save it as a WebM or MP4 video, or as a ZIP with one picture per frame. Frames take as long as pictures do, so start with {{ui:Quick}}.

Doors on the way open and shut in the video as they do in [Walk](topic:walk), and the swing takes the same half second at any frame rate. With {{ui:Doors open by themselves}} off in the Walk bar, they stay shut; a locked door always does. A door that fades in Walk is left out of the video's frames while it is more than half open. A picture you render with {{ui:Render}} shows every door as the model has it.

## Narrate a walkthrough

Click the speech-bubble icon beside a walk. Write one line for each thing said, and start a line with the time it starts (`12`, `0:12` or `1:02.5`); a line with no time follows the line above after the time it takes to say it. Pick the language, in the client's language if that is who will watch. {{ui:Preview}} plays the words with this computer's own voice and shows them as subtitles; the same happens whenever the walk plays. {{ui:Save with the walk}} keeps the narration in the IFC with the walk.

Your own connected assistant can write the narration for you: ask it to look at the walk and the saved views, and it sets the lines in the language you name, as one undo step.

The rendered video has no sound of its own, because a browser cannot record its own voice. Save the subtitles (`.srt` or `.vtt`) and add them to the video in your video player or editor. Which voices you can pick depends on the computer: a language with no voice installed still gets the subtitles.

## In the file

Views and walks are kept in the IFC as the property set `CadCraft_Views` on the project: plain IFC that other programs ignore. They are in the first model's coordinates, so they still fit after the model is reloaded or another model is added.

:::tip
To render a picture from a saved view, go to the view, then click [Render](topic:render).
:::

## A saved view keeps its section cut

In the lab. A view saved while a [section plane, section box or volume](topic:section-plane) was on puts that cut back when you go to it. Going to a view saved without a cut turns the cut off, and the status line says so. A [saved 3D view on a sheet](topic:sheets#put-a-saved-3d-view-on-a-sheet) is drawn with its own cut.

## A saved view keeps its phase view

When the Phases section (under Quantities) shows **The result (no demolition)**, **What comes out** or **As surveyed**, saving a view stores that choice with the camera, together with **Other phases** (hide or pale). Opening the view sets the Phases section to it again, so a set of views such as "Existing", "Demolition" and "New" each shows its own phase of the same model. Changing the Phases section changes what the open view shows; save the view again to keep the new choice. A view saved while the phase view was **Everything** shows everything when you open it. Anything you hid or isolated stays as it is; a section cut is [kept with the view](topic:views-and-walkthroughs#a-saved-view-keeps-its-section-cut). The choice is stored in the model beside the camera and survives Save as IFC and open; an older BimCraft still opens the view and ignores the phase. Plans, sections and elevations placed on a sheet have their own phase view too: see "Renovation phases in views" in Views and sheets.
