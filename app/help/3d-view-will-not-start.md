---
title: The 3D view will not start (WebGL is off)
summary: BimCraft draws its 3D view with the browser's 3D graphics, called WebGL. When the browser will not start WebGL, BimCraft cannot draw the model. This page says why that happens and how to turn it on.
section: trouble
order: 5
keywords: safe graphics, safe mode, safe-graphics, black view, flicker, broken view, webgl, 3d view, will not start, blank, black, error creating webgl context, three, graphics, graphics card, gpu, hardware acceleration, firefox, librewolf, waterfox, tor, mullvad, brave, chrome, edge, safari, privacy, resist fingerprinting, driver, blocklist, remote desktop, virtual machine
---

## Safe graphics

Safe graphics starts BimCraft with the plainest 3D drawing. Use it when the 3D view is black, flickers or looks broken after a graphics driver update, or when the red line below offers {{ui:Start again with safe graphics}}.

With safe graphics on, BimCraft:

- draws with edge smoothing off and the browser's default graphics card choice;
- draws at the standard screen resolution, one pixel per pixel;
- never draws shadows, and holds {{ui:Look}} and {{ui:Mood}} at their plainest choice (the Time controls rest);
- draws the live view with WebGL 2 at its lowest quality, and says so above its status line (your stored {{ui:Drawn with}} choice is kept);
- computes as a computer with no graphics card would, and turns off the path-traced render and the headset view ("Off while safe graphics is on").

Sections, filled cut faces, picking, hide and isolate, plans, schedules and Save as IFC work as before. The line "Safe graphics is on" shows in the 3D view while it is on.

**Switch it on** in any of three ways:

1. Press {{ui:Start again with safe graphics}} on the red line when the 3D view will not start, or after the 3D view loses its drawing surface twice. BimCraft asks about unsaved changes first, then loads the page again.
2. Tick {{ui:Start with safe graphics}} in {{ui:Settings}} › {{ui:BimCraft}} (a line says it takes effect when the page is loaded again).
3. Add `?safe-graphics` to the address (or `?safe-graphics=1`) and load the page.

**Switch it off:** untick {{ui:Start with safe graphics}} and load the page again, or add `?safe-graphics=0` to the address to start one time without it (the setting stays as it is).

Safe graphics does not help when the browser gives no WebGL at all: the rest of this page is for that case. The choice is kept in this browser on this computer, not in the model. It covers BimCraft's own views only, not the other apps or the Studio window.

## What you see

A red line at the bottom of BimCraft that says the browser would not start 3D graphics (WebGL), and no model in the 3D view. Plans, schedules and files still open; only views that draw in 3D are affected.

## What is going on

BimCraft does not draw 3D itself. It asks the browser for a 3D drawing surface (WebGL), and the browser hands it to your graphics card. If the browser answers "no", BimCraft has nothing to draw on. Nothing is wrong with your file or your account, and nothing was lost.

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
