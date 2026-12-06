---
title: Plant: pipe supports, spans, loads on the steel and drawings
summary: Add supports to a pipe run, place them along it by the pipe's own span, check the pipe stress with them, hand their loads to the steel under them, and draw one sheet per support.
section: tasks
order: 66
keywords: pipe support, shoe, guide, anchor, sliding, spring, hanger, span, reactions, pipe stress, pipe rack, loads, Eurocode, support drawing, schedule
---

A drafting and study aid, not an engineering approval. Everything here is to be checked by an engineer.

Switch Plant on, draw a pipe run, then open the **Plant** tab and the section **Pipe supports**.

## Add supports

Pick the run, a type and the distance along it, then **Add the support**. The five types are generic bodies sized from the pipe: **fixed** (an anchor), **guide**, **sliding** (a shoe on a slide plate), **spring** and a **rigid hanger**. They have no maker's dimensions. Each one is an object in the model with its own property set, and supports that are alike on the same steel share a mark (S1, S2 and so on).

When a run moves, the supports move with it. A support that is now past the end of its run is flagged. **Update supports** does the same on demand.

## Into the pipe stress check

Open **Engineering checks**, choose the pipe stress calculator and press **Use a pipe run of the model**. The run with the most supports is taken and its supports become the restraints (before this the check assumed an anchor at each end). After **Run**, press **Write the reactions onto the supports**: each support then holds the weight and the thermal reactions the check found, shown in the table in kN. The table updates at once; there is no need to press **Update supports**. The result list gives each reaction with its units: forces in kN (Fx, Fy, Fz and the resultant) and moments in kN·m. The contents and insulation you typed under the span settings are part of the pipe weight in the check.

**Out of date.** If the pipe, its contents or the supports change after the reactions, the loads sent to the analysis, the support drawings or the schedule were made, each of them shows a notice that it is out of date, with a button that makes it again (work out the reactions again, send the loads again, make the drawings or the schedule again). Reactions come first: after they are made again, send the loads and make the drawings again.

The friction of a sliding support is a starting value that nobody has read in a source: it is marked unverified. A spring takes the rate you type; no maker's table is built in.

## Place them automatically and check the span

The longest span comes from the pipe as a continuous beam under its own weight, its contents and its insulation: the smaller of the span at a fraction of the allowable stress and the span at a deflection limit. Both limits and the allowable stress are your settings and start at values nobody has read in a span table (0.5 of Sh and 2.5 mm): they are marked unverified. Change them to yours.

**Place supports along the run** puts one within a quarter span of each bend and beside each valve, then adds enough in between that no gap is over the span. The support nearest the middle is the fixed one when the run has none. If the model has steel beams the Analysis reads, each support moves to the beam crossing the pipe within reach and bears on it. **Check the spans** lists any gap over the span in Problems. Run ends are taken as held by what they connect to.

## Loads on the steel

With supports bearing on steel and their reactions written, **Send the loads to the analysis** adds two load cases to the structural analysis: **PIPE-W** (the pipe weight, a permanent action) and **PIPE-T** (thermal expansion and friction, a variable action). Each support gives the opposite of its reaction to the beam, as a node load on the beam's axis. Change the kinds in Analysis if you need to. Then open **Analysis** and **Design checks** (EN): the ratio of the beam includes the pipe. The offset from the pipe to the beam's axis adds no moment. If the pipe rack's own dialog also carries a line load for the pipe, use one or the other: the two are separate cases and would count the pipe twice.

## Drawings and schedule

**Drawings (SVG)** and **Drawings (DXF)** give one sheet per support mark: front and side views, the sizes, the parts with welds and bolts, and the count. **Schedule (CSV)** lists every support with its run, distance, steel and reactions.

## Not in this version

Branches of tees in the stress model, spring maker tables, span tables from a code book, and bringing the support reactions into DetailCraft.

## From the What can I do here? button

With a pipe run selected, the round **What can I do here?** button lists **Place supports**, **Check pipe stress**, support spans, support loads and the isometric. **Check pipe stress** stays gray while the model has no supports, says so, and offers **Place supports**.
