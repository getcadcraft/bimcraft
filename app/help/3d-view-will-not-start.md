---
title: The 3D view will not start (WebGL is off)
summary: BimCraft draws its 3D view with the browser's 3D graphics, called WebGL. In the lab build BimCraft then draws it with the processor. This page says how the view steps down after a failed start, why WebGL may be off and how to turn it on.
section: trouble
order: 5
keywords: safe graphics, safe mode, safe-graphics, black view, flicker, broken view, webgl, 3d view, will not start, blank, black, error creating webgl context, three, graphics, graphics card, gpu, hardware acceleration, firefox, librewolf, waterfox, tor, mullvad, brave, chrome, edge, safari, privacy, resist fingerprinting, driver, blocklist, remote desktop, virtual machine, drawn with, processor, no graphics card, light graphics, slow view, faster view
---

## When the 3D view does not start

(In the lab build, 0.17.) A graphics driver can draw the 3D view black, flickering or not at all. BimCraft then steps down, one step at a time. None of the steps changes your file.

| Drawn with | What it leaves out |
| --- | --- |
| {{ui:Graphics card (full)}} | nothing |
| {{ui:Safe graphics (plainest settings)}} | smoothed edges, shadows, sharp high-density drawing; the browser chooses the graphics card |
| {{ui:Processor (no graphics card)}} | all of the above, and textures, the surroundings and visual effects |

**By itself:**

- If the 3D view did not finish starting last time (the tab froze or crashed), the next start is one step down. Closing or reloading the page in the ordinary way does not count.
- If the browser refuses one way of drawing, the next one is tried at once, without a reload.
- If the drawing is lost twice in one visit, the next start is one step down.
- The step that drew the view is kept on this computer and used next time.

While a step below the top is in use, a note on the 3D view names it, says why, and has {{ui:Try full graphics again}}. The activity log has the same line.

**Choose it yourself:** {{ui:Settings}} › {{ui:3D graphics}} › {{ui:Drawn with}}. {{ui:For this computer}} uses the step kept here. A choice takes effect when the page is loaded again. For one visit, add `?graphics=webgl2`, `?graphics=safe` or `?graphics=cpu` to the address; `?graphics=auto` forgets what is kept. `?safe-graphics` still works and means safe graphics.

**Light graphics is for speed, safe graphics is for trouble.** If the view draws but turns slowly, choose {{ui:Light graphics}} under {{ui:Drawn with}}: it turns off smoothed edges, shadows and sharp high-density drawing, and draws plain surfaces. Night and the other moods, the looks, the fittings’ light, the render window and the live view stay. BimCraft also offers it once, on a computer with a modest graphics chip or after about three seconds of slow drawing while you turn or walk: press {{ui:Use Light graphics}}, or {{ui:Dismiss}} to leave things as they are. The view starts again to use the choice; with a file open or unsaved work it waits until you press {{ui:Start again now}}, because the open file closes; save first. When safe graphics is chosen too, safe graphics wins.

**Drawn by the processor** needs no graphics card. It draws faces in their material's colour with one light from where you look, edges and lines, section cuts and see-through faces; picking, snapping and selecting work as usual (picking a point of a point cloud needs the graphics card), and pictures of the view can be saved. While you turn the view it is drawn coarser, and sharp again when you stop. It was tested with about 200,000 triangles; a much larger model turns more slowly. The render window, the live view, several views in one picture, the red and cyan view and the headset view need the graphics card and say so.

In BimCraft, safe graphics and the processor also hold {{ui:Look}} and {{ui:Mood}} at their plainest choice, draw the live view with WebGL 2 at its lowest quality, and turn off the path-traced render and the headset view. The choice covers BimCraft's own views, not the Studio window.

## What you see

In the lab build BimCraft draws with the processor when the browser will not start 3D graphics (WebGL), and a note on the view says so; the rest of this page is for getting the faster drawing back. In earlier versions: a red line at the bottom that says the browser would not start 3D graphics, and no model in the 3D view. Plans, schedules and files still open; only views that draw in 3D are affected.

## What is going on

For its faster drawing BimCraft does not draw 3D itself. It asks the browser for a 3D drawing surface (WebGL), and the browser hands it to your graphics card. If the browser answers "no", the lab build draws with the processor; earlier versions have nothing to draw on. Nothing is wrong with your file or your account, and nothing was lost.

The browser says no for one of these reasons:

- **WebGL is switched off in the browser.** Privacy-hardened browsers and privacy settings often switch it off, because a web page can learn a little about your graphics card through it.
- **Hardware acceleration is switched off**, so the browser has no graphics card to hand the work to.
- **The browser does not trust your graphics driver.** Browsers keep a list of drivers that crash and refuse to use them. An old driver is the usual cause.
- **No graphics card is reachable**: some remote desktop sessions and virtual machines.
- **Too many 3D pages are open.** A browser gives out only so many 3D surfaces; closing other tabs frees one.

## Check it

Open a WebGL test page such as `get.webgl.org` in the same browser. If that page also says WebGL is not available, the cause is in the browser or the computer, not in BimCraft.

## Turn it on

### Firefox and browsers built from it

1. Type `about:config` in the address bar and accept the warning.
2. Search for `webgl.disabled` and set it to **false**.
3. Search for `privacy.resistFingerprinting`. If it is **true**, WebGL may still be limited; set it to **false**, or allow WebGL for getcadcraft.com where the browser offers a per-site switch.
4. In **Settings**, under Performance, turn on **Use hardware acceleration when available**.
5. Close the browser completely and open it again.

Type `about:support` and look under Graphics to see what the browser decided and why.

### Chrome, Edge and browsers built from Chromium

1. Open the browser's settings, search for "hardware acceleration" and turn on **Use graphics acceleration when available**.
2. Restart the browser.
3. Type `chrome://gpu` (or `edge://gpu`) to see whether WebGL is listed as available, and why not if it is not.

### Safari

WebGL is on unless it was switched off under **Develop** › **Experimental Features**, or the Mac is in Lockdown Mode, which switches it off for websites you have not excluded.

## If it still will not start

- Update the graphics driver, then restart the computer.
- Try another browser on the same computer. If BimCraft draws there, the first browser's settings are the cause.
- CadCraft Studio, the desktop app, brings its own browser engine and does not depend on your browser's settings.

## Good to know

- BimCraft never changes these settings and cannot switch WebGL on for you.
- Leaving WebGL on for getcadcraft.com only lets this site draw in 3D. Your drawings are opened on your own computer.
