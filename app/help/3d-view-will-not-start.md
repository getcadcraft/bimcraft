---
title: The 3D view will not start (WebGL is off)
summary: BimCraft draws its 3D view with the browser's 3D graphics, called WebGL. When the browser will not start WebGL, BimCraft cannot draw the model. This page says why that happens and how to turn it on.
section: trouble
order: 5
keywords: webgl, 3d view, will not start, blank, black, error creating webgl context, three, graphics, graphics card, gpu, hardware acceleration, firefox, librewolf, waterfox, tor, mullvad, brave, chrome, edge, safari, privacy, resist fingerprinting, driver, blocklist, remote desktop, virtual machine
---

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
