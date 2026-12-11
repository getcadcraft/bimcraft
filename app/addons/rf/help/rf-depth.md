---
title: RF and high-speed: harmonic balance, pre-distortion, campus coverage, vias and bus masks
summary: Solve small nonlinear circuits in the frequency domain, pre-distort an amplifier model, map coverage over terrain and buildings, model vias and connector pins, and test an eye against a bus mask.
section: reference
order: 30
keywords: harmonic balance, nonlinear, intermodulation, compression, pre-distortion, memory polynomial, ACPR, ray tracing, terrain, campus, coverage, via, connector, crosstalk, eye mask, compliance
---

## Harmonic balance

Open **Harmonic balance**. The circuit is typed as cards, one per line, each starting with its kind and a name: `R`, `C`, `L` (resistor, capacitor, inductor), `V` and `I` (sources with a DC value and the peak amplitude of tone 1 and tone 2), `D` (diode), `G` (a current source that is a polynomial of a control voltage), `T` (a tanh current source, for a limiting amplifier), `M` (a square-law transistor), and a `.hb` card with the tone frequencies. Press **Solve** and read the level of each line at a node. With two tones the lines include the mixing products, such as the third-order products 2 f1 minus f2.

**Run the power sweep** steps one source over a range and reads the fundamental: the gain compression and the 1 dB point. The solver is for small circuits; it says how many unknowns the problem needs and refuses one that is too large. Transistor capacitances and noise are not modeled.

## Pre-distortion of an amplifier

Open **Pre-distortion of an amplifier**. Pick an amplifier model (Rapp, Saleh, a table of amplitude and phase you type, or a model with memory), set the signal and the polynomial (highest odd order and memory depth), and press **Learn the pre-distorter**. You get the error power, the EVM and the adjacent-channel power ratio without and with the pre-distorter, the spectra, and the coefficients (which you can save). Keep the signal low enough that its peaks stay under the amplifier's saturation: no polynomial can correct beyond it.

## Campus coverage in 3-D

Open **Campus coverage in 3-D**. Choose flat terrain, one hill, or open an elevation grid (the ASCII grid text). Type the buildings (corner pairs, height, loss through the walls) or read closed polylines from the open drawing, type the transmitters, and press **Calculate the coverage**. Click the map to list the rays that arrive at a point. **Draw the coverage into the drawing** adds colored cells on RF-COVERAGE layers in one undo step. A wall reflection loses a flat number of decibels you choose; there is no material model.

## Vias and connectors

Open **Vias and connectors**. Type the sizes of a via; you get its inductance, capacitance, impedance, delay, S-parameters in the line, and the notch of an unused stub. **Check with the 3-D solver** runs the full-wave solver on the via pair as a loop and compares its inductance with the closed form for several wire radii; it takes several seconds. Connector pins: a signal pin and a return pin make a loop, and two pairs couple through their mutual inductance, which gives near-end and far-end crosstalk. Below them, **Full-wave extraction** runs the 3-D solver twice (far end shorted, far end open) on a via inside a ring of return vias, with optional planes that have antipads, or on a connector pin pair, and works out the impedance, the S-parameters of the section and a Touchstone file (**Save Touchstone file**). It lists the closed form for the same wires (60 ln(b/a) for the ring) and the quasi-static model beside it. A run of about 50,000 cells takes about 15 seconds; a bigger one shows its cells, memory and time and waits for a second press. Wires are one cell wide, planes have no thickness, and the port cell stays in the numbers: it is an estimate of a transition, not an extraction of a real board or connector.

## Bus eye masks

Open **Bus eye masks**, choose a mask, set the line, and press **Test the eye**. The traces must stay out of the red polygon. The margin in time and in voltage says how much bigger the mask could be before the eye touches it. The six USB 2.0 high-speed templates are read from the public USB 2.0 specification (section 7.1.2.2, Figures 7-13 to 7-18); the source line under each result names the section, figure, address and the date it was read. Templates 1 to 4 are required of hubs and devices, 5 and 6 are guidelines. The folded eye does not tell a bit after a transition from one that is not, so the 525 mV level is used for every bit and the 475 mV limit for bits that follow no transition is not applied. PCI Express, Serial ATA and DDR are not public standards: their masks here are plain hexagons of the size we remember from public summaries and are marked as not checked against the standards. Type the polygon from your own copy of the specification, or open a mask file, before you rely on a result.

Have the specification for PCI Express, Serial ATA or DDR? Under **Bus eye masks** the block **Your own data** keeps a mask file of your own (name, bit, swing, keepout and keepin polygons, source, checked) from your own copy of it. Say which document it comes from, press **Keep**, and the mask appears in the **Mask** picker marked as yours. The panel says whether it is kept in your Library (only you can see it, and the same add-on in another app or computer can use it) or on this device only. **Save as a file** gives you the same text back. The checked mark is exactly what your file says; we ship none of these masks.
