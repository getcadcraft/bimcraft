---
title: RF and high-speed: getting started
summary: Read Touchstone files, match a load on the Smith chart, work out lines, receiver chains, links, radar range, a phased array, an eye diagram and indoor coverage. A design aid, not an approval.
section: start
order: 1
keywords: RF, microwave, S parameters, Touchstone, s2p, Smith chart, matching, L section, stub, microstrip, coax, noise figure, intercept point, link budget, radar, phased array, eye diagram, coverage, ray tracing, add-on
---

## What you'll do

1. Switch the add-on on in {{ui:Settings}} › {{ui:Add-ons}}, then open the **RF and high-speed** tab.
2. Open a section. Each one has its own inputs and a button that works out the result.
3. In **S-parameter networks**, press **Example file** or **Open a Touchstone file**. You get the S parameters in dB, a Smith chart and the values at any frequency.
4. In **Smith chart and matching**, type a load resistance and reactance and press **Work out the match** for L sections with part values, and single stubs with their lengths.

## What each section does

- **S-parameter networks** reads and writes Touchstone files. Cascade a second fixture after the device, remove fixtures from both ports (de-embed), or change the reference impedance.
- **Transmission lines** gives impedance, effective permittivity, wavelength, delay and loss of a microstrip, stripline or coax line, or the width for a wanted impedance.
- **System chain budget** adds up gain, noise figure, intercept and compression points, sensitivity and the headroom of every stage of a receiver.
- **Link and radar budgets** closes a radio link (free space or two-ray over the ground) and finds the range of a radar.
- **Phased array** shows the pattern of a row of elements: steering, tapers, grating lobes, phase shifter steps.
- **Eye diagram of a channel** draws the eye of a bit stream through the channel from its S21.
- **Indoor coverage** traces radio coverage through a floor plan with a loss for every wall.

## Good to know

- Numbers accept suffixes: `2.4G`, `10p`, `1k`. A capital M is mega; a small m is milli.
- Every result is an aid. Wall losses, part values and noise figures are the ones you type; the example file, plan and chain are made up.
- Nothing is sent anywhere. Files are read and written in the page.
