---
title: Invia il modello a un programma di rendering
summary: Salva ciò che mostra la vista 3D come modello glTF (.glb) con i suoi materiali, texture e lampade, per programmi di rendering e visualizzazione che leggono glTF.
keywords: glb, gltf, gl transmission format, esportazione, rendering, render, visualizzazione, tempo reale, archviz, materiali, texture, lampade, luci, asset, asset personalizzato
from: a67c89b7
---

{{ui:For rendering}} nella barra degli strumenti salva ciò che mostra la vista 3D come un unico file **.glb** (glTF 2.0, il formato aperto di Khronos Group). I programmi di rendering che leggono glTF lo aprono con i materiali e le lampade del modello; Twinmotion elenca glTF e GLB tra i file di geometria che importa e mantiene le loro luci (documentazione di Epic, "Importing geometry in Twinmotion"): usa {{ui:For rendering}} e importa lì il .glb. Non viene caricato nulla: il file è creato su questo computer.

## Salvalo

1. Apri il modello IFC e imposta la vista 3D: nascondi i piani, gli elementi o i modelli collegati che non vuoi, e [dipingi i materiali](topic:paint-materials) che vuoi vedere.
2. Clicca su {{ui:For rendering}} (oppure digita `GLB`).
3. Il file viene scaricato come "<nome del modello>.glb". La barra di stato indica quanti triangoli, materiali e lampade contiene.

## Cosa contiene il file

- **Geometria** di ogni elemento mostrato nella vista 3D, in metri, con Y verso l'alto (gli assi propri di glTF). Un oggetto per piano e materiale, chiamato "Level 1 — Brick, red", così puoi selezionare un materiale nel programma di rendering e sostituirlo con il suo.
- **Materiali:** ogni colore con l'aspetto che hai scelto per esso in [Render](topic:render) (opaco, satinato, lucido, metallo, vetro…), e ogni materiale di libreria dipinto con il suo colore, la sua rugosità e la sua **texture** (la sua immagine è nel file, scalata alla sua dimensione reale: un mattone è della dimensione di un mattone). Il vetro è trasparente.
- **Lampade:** ogni apparecchio di illuminazione acceso in Render › Lamps, come luce puntiforme o a faro con la sua luminosità (i lumen convertiti in candele), colore e angolo del fascio.
- **Dove si trova il sito:** la latitudine e la longitudine del sito sono scritte nel file come riferimento. I programmi di rendering hanno un proprio sole: digita lì il luogo.

## Cosa lascia fuori

- Il taglio di sezione (entrano gli elementi interi) e gli elementi mostrati trasparenti (vengono esclusi).
- Oggetti elemento per elemento (si ha invece un oggetto per piano e materiale), proprietà IFC, mappe di rilievo, viste salvate e percorsi registrati.
- Spigoli e sfondo.

## Enscape e altri renderer a plug-in

Enscape funziona all'interno di un altro programma di progettazione e non ha un file da aprire per un intero progetto. Due modi:

- Apri l'**IFC** del modello (File › Save) nel programma in cui gira Enscape; la maggior parte lo legge. I colori vengono trasferiti; i materiali di libreria arrivano come colori.
- Porta una **piccola parte** (un arredo, un apparecchio) come asset personalizzato: isolala prima, poi clicca su {{ui:For Enscape (.gltf)}}. La libreria di asset personalizzati di Enscape elenca file .gltf, .obj e .fbx, non .glb, quindi questo pulsante salva la stessa scena come un unico **.gltf** autosufficiente (i dati binari e le immagini sono dentro il file; non c'è altro da copiare insieme ad esso). Enscape consiglia asset piccoli (sotto circa 20.000 triangoli).

:::note
In CadCraft Studio lo stesso file glTF (e un file USD) può essere salvato da {{ui:Render}} › Engine › **glTF file** / **USD file**, oppure aperto direttamente in un programma su questo computer: vedi [Open the scene in another program](topic:render-open-in). Un plug-in o un collegamento in tempo reale per Enscape o Twinmotion non è costruito. BimCraft scrive anche FBX ({{ui:FBX}} nella barra degli strumenti: vedi [Export the model as FBX](topic:fbx)); i file Datasmith non vengono scritti.
:::
