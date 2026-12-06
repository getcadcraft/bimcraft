---
title: Time against the fee
summary: Count the hours of each work stage while the project is in front of you, and see them beside the stage's fee and hours budget.
section: tasks
order: 37
keywords: time, hours, timesheet, fee, budget, work stage, stage, rate, cost, hours budget, csv
---

## What you'll do

Type the fee you agreed for each stage of a job and the hours you allowed for it, choose the stage you are in, and work. The panel counts the hours and shows, for every stage, the hours against the budget and the cost against the fee, so you see a stage running over before it has.

## Steps

1. Open a model, then open {{ui:Time against the fee…}} from the Tools menu (or type TIME in the command box).
2. For each stage type the {{ui:Fee}}, the {{ui:Hours budget}} and the {{ui:Rate per hour}}. Leave a box empty if you have no figure: the columns that need it show a dash.
3. Click the round button of the stage you are working on. The line at the top says "Counting" and the stage.
4. Work as usual. The panel can stay closed; it counts all the same.

## What it counts and when it stops

It counts only while a project is open, this page is the one in front, the window has focus, and you did something (a click, a key, a scroll) in the last {{ui:Idle limit}} minutes (5 to start with, 1 to 120). The line at the top says why it stopped: the window is not in front, or nothing was done for that long. A click starts it again. If the computer sleeps, or the tab is frozen for more than 90 seconds, that gap counts as nothing. Time that crosses midnight goes to the day it ends in.

## The stage table

Per stage: hours, percent of the hours budget, a bar that turns to the warning color past 100 %, cost (hours times rate) and what is left of the fee. A stage with no budget has no percent, and one with no fee or no rate has no "left". A stage is also marked when its cost is past its fee. The last row is the total. Money is shown as the numbers you typed with your own currency text; nothing is converted and no tax is added.

The six stage names (Brief, Concept, Design, Permit, Construction drawings, Site) are ours, not any institute's plan of work. Change any name by typing over it.

## Corrections

{{ui:Add or correct hours…}} books hours on a day and a stage, with a note. A minus takes hours off. A stage's total cannot go below 0: the panel refuses in words and changes nothing. The list by day shows the counted time and the corrections together.

## Where the record is kept

In this browser on this computer, under the name of the project file. It is not saved in the project, the IFC file or the cloud copy, and nothing is sent anywhere. Another browser or computer starts empty, and clearing the browser's site data removes the record. {{ui:Save as CSV}} is the way to keep or move it: {{ui:Open a CSV…}} replaces the record after a question, and {{ui:Clear}} empties it after a question. If the browser refuses to keep it (storage full or blocked) the panel says so and goes on counting in memory.

Two tabs on the same project each add their own time; before each write the larger seconds of each day and stage are kept, so neither loses the other's.

## Not built

Several people on one record, invoices, tax, time per element or view, and a sum over several projects.
