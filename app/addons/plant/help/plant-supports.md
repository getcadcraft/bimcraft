---
title: Plant: pipe supports, spans, loads on the steel and drawings
summary: Add supports to a pipe run, place them along it by the pipe's own span, check the pipe stress with them, hand their loads to the steel under them, and draw one sheet per support.
section: tasks
order: 66
keywords: pipe support, shoe, guide, anchor, sliding, spring, hanger, span, reactions, pipe stress, pipe rack, loads, Eurocode, support drawing, schedule
---

A drafting and study aid, not an engineering approval. Everything here is to be checked by an engineer.

Switch Plant on, draw a pipe run, then open the **Plant** tab and the section **Pipe supports**.

For duct supports and for hangers shared by several pipes and ducts see [duct supports and shared hangers](topic:plant-hangers). A shared hanger counts as a support of every run it carries.

## Add supports

Pick the run, a type and the distance along it, then **Add the support**. The five types are generic bodies sized from the pipe: **fixed** (an anchor), **guide**, **sliding** (a shoe on a slide plate), **spring** and a **rigid hanger**. They have no maker's dimensions. Each one is an object in the model with its own property set, and supports that are alike on the same steel share a mark (S1, S2 and so on).

When a run moves, the supports move with it. A support that is now past the end of its run is flagged. **Update supports** does the same on demand.

## Into the pipe stress check

Open **Engineering checks**, choose the pipe stress calculator and press **Use a pipe run of the model**. The run with the most supports is taken and its supports become the restraints (before this the check assumed an anchor at each end). After **Run**, press **Write the reactions onto the supports**: each support then holds the weight and the thermal reactions the check found, shown in the table in kN. The table updates at once; there is no need to press **Update supports**. The result list gives each reaction with its units: forces in kN (Fx, Fy, Fz and the resultant) and moments in kN·m. The contents and insulation you typed under the span settings are part of the pipe weight in the check.

**Out of date.** If the pipe, its contents or the supports change after the reactions, the loads sent to the analysis, the support drawings, the schedule or the report were made, each of them shows a notice that it is out of date, with a button that makes it again (work out the reactions again, send the loads again, make the drawings, the schedule or the report again). The hanger drawings and lists do the same. The notices belong to the session: after the model is reopened nothing is marked until it is made again. Reactions come first: after they are made again, send the loads and make the drawings again.

The friction of a sliding support is a starting value that nobody has read in a source: it is marked unverified. A spring takes the rate you type; no maker's table is built in.

## Place them automatically and check the span

The longest span comes from the pipe as a continuous beam under its own weight, its contents and its insulation: the smaller of the span at a fraction of the allowable stress and the span at a deflection limit. Both limits and the allowable stress are your settings and start at values nobody has read in a span table (0.5 of Sh and 2.5 mm): they are marked unverified. Change them to yours.

**Copper and plastic pipe.** The same beam formula takes a copper tube, a PVC pipe (the PVC and DN tables) and a PEX tube, each with its own density, stiffness and stress; the panel says which values it used and a box for each lets you type your own. The starting values are not a maker's and not a code table: copper tube has 117 GPa, 8940 kg/m3 (the density behind the weights of ASTM B88 tube) and 41 MPa (about the pressure-piping codes' allowable stress for annealed tube); PVC has the 400,000 psi modulus and the 4,000 psi hydrostatic design basis of PVC 1120 (ASTM D1784, PPI TR-4) and 1400 kg/m3; PEX has a typical 700 MPa modulus, 2,500 psi basis (half of it is the 1,250 psi hydrostatic design stress of ASTM F876 at 23 C) and 940 kg/m3. A plastic keeps bending under a steady load, so its deflection uses 0.4 of the modulus (first principles, not a standard). Every plastic value is for 23 C: a warm or hot service shortens the span a lot, so check the temperature. For a worked sense of scale, a full 1/2 inch copper tube comes out at about 1.8 m and a full 2 inch copper tube at about 3 m, which is close to what the plumbing codes allow. A pipe of any other material (your own spec) has no rule here: type a spacing.

**Place supports along the run** puts one within a quarter span of each bend and beside each valve, then adds enough in between that no gap is over the span. The support nearest the middle is the fixed one when the run has none. If the model has steel beams the Analysis reads, each support moves to the beam crossing the pipe within reach and bears on it. **Check the spans** lists any gap over the span in Problems. Run ends are taken as held by what they connect to.

## Loads on the steel

With supports bearing on steel and their reactions written, **Send the loads to the analysis** adds two load cases to the structural analysis: **PIPE-W** (the pipe weight, a permanent action) and **PIPE-T** (thermal expansion and friction, a variable action). Each support gives the opposite of its reaction to the beam, as a node load on the beam's axis. Change the kinds in Analysis if you need to. Then open **Analysis** and **Design checks** (EN): the ratio of the beam includes the pipe. The offset from the pipe to the beam's axis adds no moment. If the pipe rack's own dialog also carries a line load for the pipe, use one or the other: the two are separate cases and would count the pipe twice.

## The calculation report

**Report for the whole model** and **Report for the selected run** make one page, to print or save as a PDF, with: the design values, for each run its pipe, weight, longest span by stress and by deflection and the largest gap between its supports against that span, the reactions of each support, and for each hanger mark its load and the channel, rod, anchor, post and clamp checks. Every result shows its limit and meets or does not meet it, every equation names the clause or source it comes from, and what could not be checked because a value was not typed is listed as not checked, never as a pass. A result that fails is also a problem in the Problems panel. The engineer of record signature line is left blank on purpose: the page is not signed, and is not an approval.

## Your design values are in the file

The allowable stress, the fraction, the deflection limit, the contents and insulation weights and the typed material values are kept in the model file (one property set on the project), not only in the browser, so another person opening the file gets the same checks. A file made before this opens as it did. Each change is one undo step.

## Drawings and schedule

**Drawings (SVG)** and **Drawings (DXF)** give one sheet per support mark: front and side views, the sizes, the parts with welds and bolts, and the count. **Drawings (DWG)** writes the same sheets as true DWG files at paper size, with the layers `ISO-PIPE`, `ISO-SYMBOL`, `ISO-TEXT` and `ISO-FRAME`. **Schedule (CSV)** lists every support with its run, distance, steel and reactions; **Schedule (Excel)** is the same list as a workbook with the numbers as numbers. **Report as Excel** (under the calculation report) saves its inputs, its results with the limit and whether each passes, and its equations with their sources, as three sheets.

## Not in this version

Branches of tees in the stress model, spring maker tables, span tables from a code book, and bringing the support reactions into DetailCraft. Not yet in the calculation report and supports: isometric drawings that show and number the supports, PDF files of drawings and reports (the report is a page you print to PDF), horizontal loads on supports (thermal, friction, anchor and seismic), hanger loads sent to the structural analysis, the slab, steel or wall to fix to found from the model, connection and base plate checks, and the out-of-date marks surviving a reopened file.

## From the What can I do here? button

With a pipe run selected, the round **What can I do here?** button lists **Place supports**, **Check pipe stress**, support spans, support loads and the isometric. **Check pipe stress** stays gray while the model has no supports, says so, and offers **Place supports**.
