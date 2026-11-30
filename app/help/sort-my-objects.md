---
title: Keep your own object library and sort it into folders
summary: Bring in objects you downloaded from manufacturers, keep them in My objects, sort them into folders and tags, and drag them into your model.
section: tasks
order: 63
keywords: object library, bim objects, manufacturer content, download, import, archive, my objects, folders, tags, sort, organize, drag and drop, place, mep content, valves, pumps
---

## What you'll do

Build your own library of objects: the manufacturer files you downloaded, your office's families, your own models. You read them in BimCraft, keep them in {{ui:My objects}}, sort them into folders and tags, and drag them straight into the plan or the 3D view whenever you need one.

## 1. Get the files

Download the objects you want from the manufacturer's site or from a content portal, in a format BimCraft reads: IFC (best: real shape and data), DWG or DXF, glTF or GLB, OBJ, or a family file (`.rfa`, data only). Keep to the portal's own terms: most let you use their objects in your projects, not pass them on.

BimCraft does not sign in to other companies' sites or fetch from them for you. You download, BimCraft reads.

## 2. Read them and keep them

1. Open a model (or start a new building), then click the {{ui:Library}} tab.
2. Click {{ui:Files…}}, then {{ui:Choose a file…}} for one or several files, or {{ui:Choose a folder…}} for a whole download folder.
3. Click a card to check what was read, then {{ui:Keep in my objects}}. {{ui:Keep all in my objects}} keeps every file read in one go.

See [Bring your own objects and family files into the Library](topic:your-own-objects) for what each kind of file gives you.

## 3. Sort them into folders and tags

1. In the {{ui:Library}} tab, click {{ui:My objects}}.
2. Click an object to open it.
3. Under {{ui:Folder}}, type where it belongs, with a slash between levels: `Pumps/Circulators` or `Valves/Ball`. Up to four levels. Folders you already use are offered as you type.
4. Under {{ui:Tags}}, type a few words with commas between them: `chilled water, stainless, 2 in`.
5. Click {{ui:Save folder and tags}}.

Back in the list, choose a folder from the folder list to see only what is in it (and in the folders inside it), or {{ui:Not in a folder}} to find what you have not sorted yet. The tag list does the same for one tag. Search works inside the folder you chose.

Filing an object does not change the object or make a new version of it, and it follows your account to any computer you sign in on.

## 4. Drag them into the model

Drag a card, or the big picture in its details, onto the plan or the 3D view. The item's outline follows the pointer over the plan; let go where it belongs, then answer the one question (its item number). Or click {{ui:Place in plan}} / {{ui:Place in model}}. See [Place equipment and furniture from the library](topic:place-from-library).

:::note
My objects is being tested and may not be open for your account yet. Without it you can still read and place your own files with {{ui:Files…}}; what you place is saved inside your model.
:::

## Common mistakes

- **A folder name with a slash you did not mean.** The slash starts a new level: `1/2 in valves` becomes a folder `1` with `2 in valves` inside it. Write `half inch valves`, or put the size in a tag.
- **Looking for an object in the public library.** My objects is private: only you see it. The public library lists only what people shared.
- **Expecting BimCraft to download from a portal.** Download the file yourself, then read it under {{ui:Files…}}.
