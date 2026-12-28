---
title: Save views and walkthroughs
summary: Keep camera views of the model by name, go back to them, play them one after another, and record a walk through the building to play back.
section: tasks
order: 34
keywords: presentation video, title card, caption, soundtrack, subtitles, views, saved views, camera, cameras, viewpoint, scene, scenes, tour, presentation, walkthrough, walk through, fly through, record, play, path, animation
---

{{ui:Views}} on the toolbar keeps cameras of the 3D view in the model's file, so you and anyone you send it to can go straight back to them.

## Save a view

1. Set up the 3D view: orbit, zoom, hide what you don't want.
2. Click {{ui:Views}}, type a name (or keep the one offered) and click {{ui:Save view}} or press {{key:Enter}}.

Saving with a name that is already in the list updates that view. Click a view's name to go back to it; the camera moves there smoothly.

The arrows change the order, the pencil renames, the bin deletes. Each change is one step, so {{key:Ctrl+Z}} undoes it.

## Render settings of a saved view

A view can keep its own [Render settings](topic:render#settings-kept-with-a-saved-view): exposure, white balance, tone, sun, sky and haze, lens and shadows. Tick {{ui:Keep render settings}} before {{ui:Save view}} (it is on once you have used {{ui:Render}} in this session), or open the view and click {{ui:Save to this view}} in the Render dialog. Going to such a view brings its settings; going to one without them brings back this browser's. Updating a view with the box unticked leaves what it had. Renaming keeps them and deleting the view removes them.

While such a view is the open one, the 3D view and Walk use its brightness and white balance too, and so do sheets, the live view and presentation videos: see [Where else a view's settings are used](topic:render#where-else-a-views-settings-are-used).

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

To make the video with a saved view's look, choose it under {{ui:Use the settings of view}} in the video dialog: its sun, sky, brightness, white balance, tone and shadows are used, while the camera still follows the walk. The choice is kept with the walkthrough, and {{key:Ctrl+Z}} takes it back. {{ui:(none)}} makes the video with the settings you chose last.

Doors on the way open and shut in the video as they do in [Walk](topic:walk), and the swing takes the same half second at any frame rate. With {{ui:Doors open by themselves}} off in the Walk bar, they stay shut; a locked door always does. A door that fades in Walk is left out of the video's frames while it is more than half open. A picture you render with {{ui:Render}} shows every door as the model has it.

## Narrate a walkthrough

Click the speech-bubble icon beside a walk. Write one line for each thing said, and start a line with the time it starts (`12`, `0:12` or `1:02.5`); a line with no time follows the line above after the time it takes to say it. Pick the language, in the client's language if that is who will watch. {{ui:Preview}} plays the words with this computer's own voice and shows them as subtitles; the same happens whenever the walk plays. {{ui:Save with the walk}} keeps the narration in the IFC with the walk.

Your own connected assistant can write the narration for you: ask it to look at the walk and the saved views, and it sets the lines in the language you name, as one undo step.

The video of a single walk has no sound, because a browser cannot record its own voice: save the subtitles (`.srt` or `.vtt`) and add them to the video in your video player or editor. A [presentation video](topic:views-and-walkthroughs#make-a-presentation-video) can draw the narration into the picture and can carry a sound file you pick. Which voices you can pick depends on the computer: a language with no voice installed still gets the subtitles.

## Make a presentation video

The {{ui:Presentation}} section at the bottom of the {{ui:Views}} panel makes one video out of several shots.

1. Pick a saved view or a walk in the list, then click {{ui:Add shot}}. A view is held still for 3 seconds (change the number to suit); a walk plays at its own length.
2. {{ui:Add move to view}} adds the camera move from where the previous shot ended to the view you picked, over 4 seconds, as {{ui:Play the views}} moves.
3. {{ui:Add title card}} adds a heading and one line of text on a plain dark or plain light background, or over the next picture, dimmed.
4. Give any shot a caption. It is drawn at the bottom of the picture for as long as the shot lasts, in up to two lines.
5. Put the shots in order with the arrows, or drag a shot by the dots at its left. The bin removes a shot; the view or walk stays. Each change is one step, so {{key:Ctrl+Z}} undoes it.
6. Tick {{ui:Narration as subtitles}} to draw a walk's narration lines into the picture at their times.
7. Click {{ui:Make the video}}, choose the size, frame rate, quality and file kind, then {{ui:Render video}} and {{ui:Save video}}.

**Soundtrack.** In the video dialog pick a sound file from your computer. It is cut to the length of the video, set to the loudness you choose and, with {{ui:Fade out over the last 2 seconds}} ticked, faded out at the end. A file shorter than the video is followed by silence. WebM carries Opus sound; MP4 carries AAC, or Opus where the browser cannot write AAC. Where your browser cannot write sound into the chosen kind, the dialog says so before you render. The ZIP of pictures has no sound. The sound file is not stored in the model: only its name, the loudness and the fade are, so pick the file again next time.

The shots use each view's camera. What is hidden, cut by a section, the design options and the look are as on screen when you make the video, not as each view was saved. A shot whose view or walk has been deleted is marked; remove it before you make the video.

## In the file

Views, walks and the presentation's shot list are kept in the IFC as the property set `CadCraft_Views` on the project: plain IFC that other programs ignore. They are in the first model's coordinates, so they still fit after the model is reloaded or another model is added.

:::tip
To render a picture from a saved view, go to the view, then click [Render](topic:render).
:::

## A saved view keeps its section cut

In the lab. A view saved while a [section plane, section box or volume](topic:section-plane) was on puts that cut back when you go to it. Going to a view saved without a cut turns the cut off, and the status line says so. A [saved 3D view on a sheet](topic:sheets#put-a-saved-3d-view-on-a-sheet) is drawn with its own cut.

## A saved view keeps its phase view

When the Phases section (under Quantities) shows **The result (no demolition)**, **What comes out** or **As surveyed**, saving a view stores that choice with the camera, together with **Other phases** (hide or pale). Opening the view sets the Phases section to it again, so a set of views such as "Existing", "Demolition" and "New" each shows its own phase of the same model. Changing the Phases section changes what the open view shows; save the view again to keep the new choice. A view saved while the phase view was **Everything** shows everything when you open it. Anything you hid or isolated stays as it is; a section cut is [kept with the view](topic:views-and-walkthroughs#a-saved-view-keeps-its-section-cut). The choice is stored in the model beside the camera and survives Save as IFC and open; an older BimCraft still opens the view and ignores the phase. Plans, sections and elevations placed on a sheet have their own phase view too: see "Renovation phases in views" in Views and sheets.

## A saved view keeps the Services view

A view saved while the [Services view](topic:services-view) was on brings it back, with its storey and hidden systems. Going to a view saved without it turns it off.
