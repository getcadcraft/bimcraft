---
title: Elimina, taglia, copia e incolla elementi dell'edificio
summary: Scegli muri, porte, arredi o qualsiasi altra cosa in un modello IFC; eliminali, tagliali, oppure copiali e incollali dove clicchi, sul posto o su un altro piano.
keywords: elimina, rimuovi, cancella, taglia, copia, incolla, duplica, sposta, seleziona tutto, scegli tutto, elemento dell'edificio, muro, porta, finestra, scala, apertura, annulla
from: 110a69eb
---

## Cosa farai

Modifica ciò che c'è in un modello IFC: togli gli elementi che non ti servono, copia un muro o un insieme di arredi in un altro punto, oppure sposta elementi tagliandoli e incollandoli. Ogni modifica è un passo che puoi annullare, e il salvataggio scrive un nuovo file, quindi l'originale resta com'era.

## Passi

1. Apri un modello IFC. Vedi [Open an IFC model and look around in 3D](topic:open-ifc-model).
2. Scegli cosa modificare: clicca su un elemento, tieni premuto {{key:Mod}} o {{key:Shift}} e clicca per sceglierne altri, oppure premi {{key:Mod+A}} ({{ui:More}}, {{ui:Select all}}) per scegliere ogni elemento visibile.
3. Poi:
   - **Elimina:** premi {{key:Delete}}, oppure {{ui:More}}, {{ui:Delete}}.
   - **Copia:** premi {{key:Mod+C}} oppure clicca su {{ui:Copy}}.
   - **Taglia:** premi {{key:Mod+X}}, oppure {{ui:More}}, {{ui:Cut}}. Gli elementi spariscono, e puoi incollarli.
4. Per incollare, premi {{key:Mod+V}} oppure clicca su {{ui:Paste}}. Una scatola trasparente della dimensione di ciò che hai copiato segue il puntatore sul piano scelto nella barra di posizionamento. Premi {{key:R}} per ruotarla di 90°, poi clicca dove deve andare. Ogni clic posa un'altra copia; premi {{key:Esc}} per fermarti.
5. Oppure premi {{key:Mod+Shift+V}} ({{ui:More}}, {{ui:Paste in place}}): dopo un taglio gli elementi tornano esattamente dove erano; dopo una copia, la copia va proprio accanto agli originali.
6. Clicca su {{ui:Save as IFC}} per scaricare il modello modificato.

## Il clic destro dà gli stessi strumenti

Clicca con il tasto destro su un elemento nella pianta o nella vista 3D e si apre un menu sul puntatore: {{ui:Move}}, {{ui:Copy}}, {{ui:Rotate}}, {{ui:Mirror}}, {{ui:Align}}, {{ui:Array}}, {{ui:Delete}}, {{ui:Duplicate}} e {{ui:Pin}} oppure {{ui:Unpin}}, e {{ui:Split wall}} quando l'elemento è un muro. Viene prima scelto l'elemento sotto il puntatore. Ogni voce avvia lo stesso strumento della barra. Clicca con il tasto destro su uno spazio vuoto per {{ui:Paste}}, {{ui:Paste in place}}, {{ui:Select all}} e {{ui:Fit}}. Mentre uno strumento è in esecuzione, il clic destro funziona come prima (nella pianta termina il muro che stai disegnando), e trascinare con il tasto destro sposta ancora la vista dove il tuo mouse lo prevede. {{key:Esc}} chiude il menu.

## Cosa va con un elemento

- **Parti:** una scala porta con sé le sue rampe, una parete continua i suoi pannelli, qualunque cosa fatta di parti porta con sé tutte.
- **Aperture:** un muro porta con sé le aperture ricavate in esso. Eliminare una porta o una finestra porta via anche l'apertura che riempiva, così il muro si richiude, come accade in un programma di authoring. Eliminare un muro disegnato in BimCraft elimina anche le sue porte e finestre e riunisce i muri rimasti. Eliminare un muro di un file creato altrove lascia le sue porte e finestre dove erano.
- **Dati:** una copia ha lo stesso tipo, materiali, insiemi di proprietà e quantità dell'originale, e un nuovo GlobalId. Cambiare dopo un valore sulla copia lascia intatto l'originale.
- **Gli elementi della libreria** mantengono i loro dati di libreria; una copia riceve il successivo numero di elemento libero, e un elemento tagliato e incollato di nuovo mantiene il suo.

## Cosa dovresti vedere

- "Deleted: …" oppure "Pasted: …" nell'elenco {{ui:Changes}}. {{key:Mod+Z}} riporta indietro l'ultima modifica; {{key:Mod+Y}} la rimette.
- Dopo un'eliminazione, la riga di stato dice quante parti e aperture sono andate via con essa.
- Gli elementi incollati vengono selezionati, quindi puoi incollarli di nuovo sul posto per creare una fila, oppure eliminarli.

## Da sapere

- Le copie usano la stessa geometria dell'originale (IFC permette agli elementi di condividerla), quindi il file cresce pochissimo.
- Gli elementi dell'edificio si incollano nel modello da cui sono stati copiati, nella stessa scheda. Per usare elementi della libreria posati in un altro modello, copia un elemento alla volta: vedi [Copy, paste and duplicate library items](topic:copy-paste).
- Piani, spazi, edifici e il sito non possono essere eliminati né copiati. Scegli invece gli elementi che contengono. Un locale disegnato in BimCraft nasce dai muri che lo circondano: elimina un muro per unire due locali.
- Muri, porte e finestre disegnati con gli strumenti di muro, porta e finestra di BimCraft non si possono ancora copiare, tagliare o duplicare; la riga di stato lo dice. Ridisegnali. Eliminarli funziona.
- Copia mette anche i nomi e le proprietà di ciò che hai copiato negli appunti come testo, da incollare in un foglio di calcolo o in un'e-mail.

## Errori comuni

- **{{ui:Delete}} è in grigio.** Non c'è nulla di selezionato, oppure sono selezionati solo piani o spazi. Passaci sopra per leggere il motivo.
- **Incolla dice che gli elementi vengono da un altro modello.** Hai aperto un altro modello dopo averli copiati. Riapri il primo modello e copiali lì.
- **La copia incollata è su un altro piano.** Il {{ui:Storey}} della barra di posizionamento decide dove va; scegli il piano prima di cliccare.

## Collegamenti

- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [Keys and mouse](topic:keyboard#edit)
