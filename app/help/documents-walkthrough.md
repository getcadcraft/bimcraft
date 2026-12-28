---
title: Documents and revisions (the vault)
summary: A step-by-step walk through one real job: put a project folder of IFC models under control, check a model out, change it, check it in with a note, send it for review, approve and release it, see the history and what uses it, what a second person sees while it is locked, and how it works with cloud folders.
section: tasks
order: 119
keywords: move to folder, move files, copy to another project, copy files, new folder, select several, organize, back up, backup, automatic backup, back up automatically, backup folder, restore, zip, copy of the project, archive, archived, put away, bring back, find a file, search, filter, vault, documents, walkthrough, tutorial, check out, check in, revision, release, approve, lock, history, where used, ifc, model, cloud folder, project folder, two people, shared folder, file list, list of files, file register, csv, spreadsheet
---

## What you will do

You are Ana, working on the Riverside Clinic with a colleague, Ben. The project's IFC models live in one folder that you both reach (a shared drive, a synced folder, or a cloud folder). By the end, one file has gone from its first copy to a released revision **A**, has been changed again as **B.1**, you have seen who did what, and you have seen what Ben sees when you hold the file.

Everything is kept in a hidden `.ccvault` folder beside your files: no server, nothing uploaded (a cloud folder is the exception, see the last step). For every button and rule in one place, see the topic *Documents: check out, revisions and release* where your app has it.

## 1. Set up the project folder

1. Choose {{ui:Documents}} beside {{ui:Open a folder}} on the start screen, or {{ui:Documents…}} in the **File** menu.
2. Choose {{ui:Choose the project folder}} and pick the folder that holds the project's IFC models. (Project folders work in Studio and in browsers that can open a folder, such as Chrome and Edge. In other browsers the panel says so.)
3. Choose {{ui:Change}} beside **You:** and type your name, `Ana` (if it asks, also the name of this computer). The panel now says *You: Ana on* and your computer. Your name goes on everything you do.
4. Choose {{ui:Start a vault in this folder}} and type the project's name, `Riverside clinic`. The panel says *Vault started for Riverside clinic.*

## 2. Bring a file under control

1. Open **Files not in the vault** and choose {{ui:Add}} beside `models/House.ifc`.
2. It appears under **Files in the vault** at revision **A.1**, state **Work in progress**. A.1 is its first copy; the vault keeps a copy of every revision.

## Find a file

*In the lab, 0.15.*

The {{ui:Find a file}} box above the list searches every folder of the project at once. Type part of a name; only the matching files stay, each with the folder it is in, and a count says how many of the folder's files are showing.

- You can type a **file name, a folder name, a document number, a revision, a state** (for example Released) **or the name of the person** who has a file checked out. With several words, every one must match. Capitals and accents do not matter.
- `*` stands for any characters and `?` for one. A word with either must match a whole name: `pl*n?` finds a folder called plans, `*.pdf` every PDF.
- Files that are not in the vault yet are narrowed by name and folder in the list below (they are looked for up to eight folders deep).
- {{key:Down}} goes from the box to the first file found, {{key:Down}} and {{key:Up}} move between the files, and {{key:Enter}} selects one, like a click. {{key:Esc}} empties the box; in an empty box it closes the panel.

The words stay in the box while you work, also after the panel is closed and opened again, until you choose another project folder.

## 3. Check out, change, check in

1. Choose {{ui:Open}} beside `models/House.ifc`. The model opens in BimCraft and the panel closes so you can see it. Open the panel again from {{ui:Documents}}.
2. Open the panel again and choose {{ui:Check out}}. The row now says **Checked out to you**. A lock file has been made in `.ccvault/locks`; nobody else can check this file out until you check it in.
3. Change the model: move a wall, add a door. Save is refused unless the model is checked out to you, and says why; Save As always works for a copy of your own.
4. Open the panel, choose {{ui:Check in}} and type what changed (`Moved the door`). The panel says *checked in as A.2*. The file in the project folder is now the model you had open, and the lock is gone. Checking in with no change keeps the revision.

If you change your mind, {{ui:Undo check-out}} gives the file back without a new revision.

## 4. Review and release

1. Choose {{ui:Send for review}}. The state becomes **For review** and the file is read-only.
2. Before approving, choose {{ui:Project settings}} and list who may approve (one name per line), for example `Ben` and `Carla`, and tick the rule that the approver must be someone other than the author. Choose {{ui:Save settings}}. Now the vault itself refuses anyone else.
3. Ben (or Carla) chooses {{ui:Approve}} and types the approver's name. The state becomes **Released** and the revision becomes **A**, with *approved by* and the name. A released file is read-only. {{ui:Send back}} would have returned it to Work in progress, with a reason.

The approver's name is the name typed in the panel; it is a record of who signed off, not a proof of identity.

## 5. A new revision

1. On the released file, choose {{ui:New revision}}. You hold it for the next letter.
2. Change it, then {{ui:Check in}}. The revision is **B.1**, work in progress. Release it the same way and it becomes **B**. {{ui:Undo check-out}} before the first check-in leaves it at **A**.

Revision letters run A, B … Z, AA, AB. If your standard leaves some letters out, the project setting *Use the ASME Y14.35 sequence* skips I, O, Q, S, X and Z for the next revisions.

## 6. See what happened

Choose the file's name to open its details:

- **{{ui:History}}**: every event, newest first, with who, which computer and when: *Checked in A.2* by Ana, *Released* by Ben, and so on.
- **{{ui:Revisions}}**: the revision table: every revision kept, with its date, who checked it in, the note, and who approved it. The vault keeps a copy of each in `.ccvault/revs`. {{ui:New project from this revision}} on a row starts a new, unsaved project from that revision in its own tab; the file in Documents is not changed (see [Work on a project in several tabs](topic:project-tabs)).
- **{{ui:Uses}}**: the documents an IFC model points to.
- **{{ui:Used by}}**: Used by lists every model in the vault that points to this file.

## Archive a file instead of deleting it

*In the lab, 0.15.*

A file nobody works on any more can be put away. Deleting it would lose it and its history; {{ui:Archive}} does not. **Nothing is moved or removed in the project folder**: the file and every revision copy stay where they are.

1. Choose {{ui:Archive}} beside the file and type why. If other files use it, the question says how many and names up to five.
2. The file leaves the list. Tick {{ui:Show archived}} above the list to see archived files, greyed, after the others, each with who archived it, when and why.
3. {{ui:Bring back}} returns it in the state and revision it had. History shows both steps.

An archived file takes no change until you bring it back. Open (where this app opens that kind of file) shows it to look at only. The {{ui:Uses}} and {{ui:Used by}} lists and the bill of materials mark it as archived. A file that is checked out, or in review, cannot be archived: check it in, or approve or send it back, first.

**Archive or obsolete?** {{ui:Make obsolete}} is a statement about the design (do not use it): only a released file can be obsolete, and it stays in the list. Archive only tidies the list, in any state but review.

Anyone working in the project folder can archive a file or bring it back. It is one file at a time, and nothing is ever removed after a while. Each time you choose the folder, {{ui:Show archived}} starts unticked.

An older version of the app does not know about Archive. It lists an archived file like any other and lets you work on it, and its History shows the two steps without words. The archive mark is kept, so this version still shows the file as archived.

## Compare revisions and keep milestones

*In the lab, 0.15.*

The revision copies are more than a list. With a model open from the panel, {{ui:Compare versions}} takes a saved revision as one side, {{ui:Element history}} follows one element through them, and {{ui:Save milestone}} keeps a dated set of the model and its linked models that you can open again, read only. See [Compare two versions of a model](topic:compare-versions).

## Models that point to other documents

An IFC model that points to other documents in the folder (drawings, schedules) shows them under **Uses**, and each of those shows the model under **Used by**. Check a document in and you can see which models refer to it.

## Back up and restore the folder

*In the lab, 0.15.*

With a project folder chosen, the panel can put the whole folder into one zip and bring it back. A vault is not needed.

1. Choose {{ui:Back up folder…}}. You get `<folder>-backup-YYYY-MM-DD.zip` with every file and subfolder, including `.ccvault` with the history and every revision. Check-outs and other lock files are left out. In a browser the zip is downloaded; in a desktop app a save dialog may ask where.
2. To bring it back, choose the folder to restore into (for example an empty one, with {{ui:Another folder}}), then {{ui:Restore a backup…}} and pick the zip. The panel lists every file and whether it will be added or is already there.
3. Choose {{ui:Restore}}. Nothing that is already there is ever overwritten, also when its content differs. Tick {{ui:Into a new subfolder}} to get a complete copy beside what you have; to see that copy's history, choose the subfolder as the project folder.

If the folder already holds a different history, the history in the backup is left out, so two histories are never mixed. A zip with a path that would leave the folder is refused as a whole. A backup can hold up to 1 GB and 60,000 files; a larger folder gets a message and no zip. Restore reads the uncompressed zips that {{ui:Back up folder…}} writes: a zip that was unpacked and packed again with compression is refused. A cloud folder has no backup button. In the desktop apps an empty folder is not recreated by a restore.

### Back up automatically

*In the lab, 0.16.*

The panel can back the project folder up by itself into a second folder, keeping dated copies.

1. Choose {{ui:Back up automatically…}}, then {{ui:Choose…}} beside {{ui:Backup folder:}}. Pick a folder outside the project. A folder inside the project is refused.
2. Set {{ui:How often}} (every 15 minutes, every hour or once a day) and {{ui:Keep the newest}} (3 to 100, 10 at first), then tick {{ui:On}}. A first zip named after the project with the date and time appears at once.
3. From then on a new zip is written when a turn is due and something changed. Only the names, sizes and dates of the files are compared. When a new one is written, the oldest ones made this way beyond the number you keep are removed. Your own files in that folder are never touched.
4. The list shows the backups, newest first. {{ui:Restore…}} opens the same restore plan as above, for the project folder: nothing that is already there is overwritten, so to get an older version of a file back, tick {{ui:Into a new subfolder}}.

It runs only while the app is open with this project folder: after opening the app again, choose the project folder in Documents to carry on. A browser may then ask you to allow the backup folder again: press {{ui:Click to allow the backup folder}}; nothing is written before that. A backup folder that is missing or full is reported in the panel, the project is not touched, and it tries again on the next turn. The copies leave your computer only if the folder you choose is a synced or network folder. The 1 GB and 60,000 file limits above apply.

**Try it:** choose an empty folder for the backups, turn it on, change a file in the project, and after the next turn look at the two dated copies.

## Save a list of the files

*In the lab, 0.16.*

With a project folder chosen, {{ui:Save file list…}} saves `<folder>-files-YYYY-MM-DD.csv`: a file register with one line for every file in the folder and its subfolders, to open in a spreadsheet. A vault is not needed; a cloud folder has no such button.

The columns are Name, Folder, Kind, Size (bytes), Last changed, Created, Added to Documents, Revision, State, Checked out by, Note, Description, Objects, Sheets, Sheet names, Plates and Plate names. Dates are in your computer's local time. The `.ccvault` folder and lock files are not listed. A file the vault tracks shows its revision, state, who holds it, and the note of its last revision, and archived files are listed with the state archived; a file that is not tracked leaves those cells empty. **Added to Documents** is the time of the file's first revision; it is empty for a file with no history, because the first-made time of a file is not known here.

**Created** is the date the file itself keeps where this app can read one; otherwise it is the time of the file's first record in the folder's history (the same as Added to Documents); with neither it is empty. The time a file was last changed is never used for it. **Sheets** is how many sheets a file has, and **Sheet names** lists them in order, separated by semicolons, in one cell. BimCraft reads the sheets kept in an IFC file, as BimCraft saves them: each name is the sheet number and title. A model BimCraft made also gives its creation date. A model from another program without such sheets, and the zipped and JSON forms of IFC, keep these cells empty. **Objects** stays empty. An app reads only its own kind of file; the other files of the folder keep these cells empty. A file that cannot be read, or one over 20 MB, still has its line, with those cells empty, and the notice says how many were not read. While a long list is made, a card shows how far it is; **Stop** ends it and nothing is saved. A name or note that starts with `=`, `+`, `-` or `@` gets a leading `'` so a spreadsheet does not run it as a formula. The file starts with a byte order mark so accents and other letters read right. Some folders in desktop apps give no size or time; those cells are then empty.

**Description** is the Description of the project in the IFC file. **Plates** and **Plate names** are for PartCraft print layouts and stay empty here.

## Move files into a folder

*In the lab, 0.15.*

1. Tick the box in front of each file. Files that are not in the vault yet have a box too. A bar at the foot of the panel says how many are ticked.
2. Choose {{ui:Move to folder…}}. Pick a folder of the project, or {{ui:New folder…}} and type its name (a slash makes a folder inside a folder). {{ui:Top of the project folder}} brings files back out.
3. Choose {{ui:Move}}. The files are listed under their folder's name.

A file keeps its history, its revisions and its check-out when it moves, and History says where it went. Each file is copied, the copy is read back, and only then is the original removed; if anything goes wrong the original stays where it was.

Some files are left in place, and the panel names each with the reason: a name the folder already has (nothing is ever overwritten), a file checked out to someone else, a released or in-review file (start a new revision, or send it back, first), and an archived file.

Links the vault knows between files follow the move. A file whose own contents still name the old place (an xref or a document reference) is listed: open it, point the link at the new place and save it. Folders left empty stay; the hidden `.ccvault` folder is never moved.

Moving needs a folder with a vault (see section 1, Set up the project folder). The panel moves files, not folders: it does not rename or remove a folder, and you cannot drag a file onto one. A folder name cannot start or end with a dot or use characters such as `:`, `?` or `*`, and folders go at most eight deep.

## Copy files to another project

*In the lab, 0.15.*

1. Tick the files, then choose {{ui:Copy to another project…}} in the bar at the foot of the panel.
2. Choose the other project's folder. Cancelling the folder chooser changes nothing.
3. Type a {{ui:Subfolder there (optional)}} if you want one. Tick {{ui:With the files they use}} to bring the parts of an assembly and the files a drawing refers to, each once, as far as the Documents panel knows those links.
4. Choose {{ui:Copy}}. The result names what was copied, skipped and not copied.

Each file keeps the folder it is in, so links written relative to a file still reach. Nothing in the other folder is ever replaced: a file whose name is already there is skipped. If the other folder has its own Documents history, each copy is a new file in it, at its first revision and as {{ui:Work in progress}}, and its History says which project it was copied from. If it is a plain folder, the file is only written.

The copy is the last check-in. A file checked out to you is copied as it is in the folder now. A file someone else has checked out is copied from its last check-in, and the result says so; so it does for changes made without a check-out, which are not copied. Released and archived files can be copied.

History, revisions and check-outs do not travel. The project you copy from is not changed. Copying works between project folders on this computer only, not cloud folders.

Limits: the folder you copy from needs a vault (Documents history), and you cannot copy into that same folder. A file not yet added to Documents is copied as it is in the folder. A part of an assembly is found by its part number, so a part with no number in the assembly, or one not added to this project, is not brought along.

## 7. What Ben sees while you hold the file

Now check the file out again, and ask Ben to open the same project folder on his computer and open the panel. On the file's row he sees **Checked out by Ana on** your computer **since** the time, and no {{ui:Check out}} button. If he tries anyway the vault refuses: the lock is a file the system will not make twice, so two people cannot both hold the file, even in the same split second, when the folder is on disk in Studio. (In a browser the folder only allows a best effort, and the panel says so under **Folder**.)

If Ana is away and Ben needs the file, {{ui:Break check-out}} frees it. He must type a reason; it goes in the log with whose check-out it was. When the project lists admins, only they can. A check-out older than the stale limit (14 days by default) is marked *a long time*. After the break, Ana's late check-in is refused, so the two of you cannot overwrite each other.

## 8. Cloud folders

A cloud folder is a project folder kept in your team's cloud storage, so the team needs no shared drive. In Studio, signed in to your CadCraft account, the panel shows {{ui:Open a cloud folder}} beside {{ui:Choose the project folder}}. Choose it and pick the folder, listed as workspace / folder. A workspace owner makes the folder first, and the team's cloud storage must be in force. Everything above works the same; the server makes the lock, which is strict across people. If you are not signed in the panel says to sign in. In an ordinary browser tab the cloud button is not offered; use Studio.

## Try it

Do the eight steps above with a copy of a real file. For the two-person steps you need another person, or two windows with two names. If you do try it with a real shared folder, the Community testing page lists a check that asks exactly this, and takes results.

The [Project overview](topic:project-overview) lists the newest revisions of a file opened from Documents.
