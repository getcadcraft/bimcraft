---
title: Risoluzione dei problemi
summary: Messaggi che BimCraft mostra, cosa li causa e cosa fare, per l'apertura di file e cartelle, modelli 3D, disegni e modifiche.
keywords: problema, errore, non funziona, impossibile aprire, non riuscito, incompleto, danneggiato, lento, arresto, vuoto, mancante, messaggio, aiuto
from: 5d2de915
---

I messaggi compaiono nella riga di stato in fondo all'area di lavoro, in rosso quando qualcosa non è riuscito. Trova il messaggio qui sotto.

## Apertura dei file

**"*name* is not an IFC, RVT, RFA, DWG or DXF file."**
BimCraft non ha riconosciuto il file. Controlla l'estensione e che il file non sia vuoto. I PDF, le immagini e i file da ufficio non si aprono.

**".ifczip is not supported yet. Save or export the model as a plain .ifc file."** (anche per `.ifcxml`)
Estrai il `.ifczip` (è un normale zip che contiene un `.ifc`) oppure esporta un IFC semplice.

**"… is a project file BimCraft does not read yet."**
Un file `.pln`, `.pla`, `.tpl` o `.bpn`. Esportane un IFC o un DWG e apri quello: vedi [Apri file di progetto .pln e .pla](topic:pln-project-files).

**"This IFC file could not be read."**
Il file IFC è danneggiato o non è davvero IFC. Aprilo con un editor di testo: un vero file IFC inizia con `ISO-10303-21;`. Esportalo di nuovo.

**"This file is incomplete: it is … MB, but its own index points to data at least … MB in. …"**
Il file di progetto o di famiglia è stato troncato durante la copia, il caricamento o la sincronizzazione. Un file di un drive in cloud "solo online" appare uguale. Un file aperto da solo si apre ancora, con questo messaggio in cima alla scheda e "Showing what was recovered; copy the original again for the full model.": la scheda mostra solo le parti di cui ogni byte è nel file ed elenca il resto sotto **Not in the file**. Rendi il file disponibile offline nel tuo drive in cloud, oppure copia di nuovo l'originale, e riaprilo. In una cartella BimCraft mostra invece il backup completo più recente.

**"… The file's own list of contents is in the missing part too, so nothing in it can be opened."**
Il file è stato troncato così presto che non c'è nemmeno il suo elenco di contenuti. Da questa copia non si può recuperare nulla. Copia di nuovo l'originale e riaprilo.

**"This compound file has no BasicFileInfo stream, so it is not a Revit file."**
Il file è un file composto di un altro tipo (i vecchi documenti da ufficio usano lo stesso contenitore). Controlla di aver scelto il file giusto.

**"Still working on the last one…"**
BimCraft sta ancora lavorando sul file o sulla cartella precedente. Attendi che la riga di stato finisca, poi riprova.

**Il selettore di file grigia il mio file.**
Il selettore offre solo `.ifc`, `.rvt`, `.rfa`, `.rte`, `.rft`, `.dwg` e `.dxf`. Trascina invece gli altri file nella pagina, e BimCraft ti dirà se è in grado di leggerli.

## Apertura delle cartelle

**"This folder has more than 20,000 files. Pick a smaller folder, such as one project."**
Hai scelto una cartella troppo in alto, come un intero drive. Scegli una cartella di progetto.

**"The browser did not give access to *name*. Choose it again with Open a folder."**
Hai cliccato {{ui:Reopen}} su una cartella recente e il permesso del browser è stato negato o è scaduto. Scegli di nuovo la cartella, oppure trascinala.

**Il browser dice che "caricherà" i file.**
È la formulazione del browser per la consegna dei file alla pagina. BimCraft non li invia da nessuna parte. Trascina la cartella per evitare la domanda.

**Non succede nulla su un telefono o un tablet.**
Molti browser mobili non sanno scegliere le cartelle. Apri singoli file, oppure usa un computer.

## BimCraft non termina l'avvio

**Una scheda dice "BimCraft could not finish starting. A file it needs did not load".**
Una parte dell'app non è arrivata al browser, quindi non può eseguirsi. La scheda indica il file. La causa più comune è un blocco di pubblicità o di tracciatori (un'estensione del browser come uBlock Origin o AdGuard, oppure il blocco proprio del browser): può bloccare un file a causa del suo nome. Consenti getcadcraft.com nel blocco, oppure apri BimCraft in una finestra senza estensioni, poi premi {{ui:Reload}}. Se si blocca ancora, la connessione potrebbe essere caduta durante il caricamento dell'app: ricarica ancora una volta.

## Il motore IFC si carica la prima volta

**La riga di stato resta su "Starting the IFC engine…", oppure mostra un errore come "Failed to fetch".**
Il motore IFC non si è potuto scaricare. Potresti essere offline, oppure un firewall o un filtro di contenuti lo blocca.

:::offline
Sei offline. Se il pulsante della barra dell'app non dice {{ui:Offline ready}}, il motore IFC non è mai stato salvato in questo browser. Riconnettiti, riapri il file, poi clicca {{ui:Save for offline}} in modo che funzioni offline la volta successiva. Vedi [Online e offline](topic:online-offline).
:::

:::online
Ricarica la pagina e riprova. Su una rete di lavoro, chiedi al tuo reparto IT di consentire i file `.wasm` del sito.
:::

## Salvataggio per l'uso offline

**Il pulsante dice {{ui:Could not save}}.**
Alcuni file non sono stati scaricati, di solito perché la connessione è caduta. Controlla la connessione e clicca di nuovo il pulsante. Una copia offline precedente viene conservata finché una nuova non è completa.

**Il pulsante dice {{ui:Offline not available}}.**
Questa finestra non può conservare una copia offline, per esempio una finestra privata o un computer di lavoro gestito. Vedi [Lavorare offline](common:offline).

**Il pulsante resta su "Saving *n* of *m*" per un po'.**
La copia di BimCraft pesa circa 11 MB, per la maggior parte il motore IFC. Tieni aperta la scheda finché non dice {{ui:Offline ready}}.

**BimCraft si è aperto offline ma sembra non aggiornato.**
La copia salvata risale a una visita precedente. Quando sei online, clicca {{ui:Offline ready}} e scegli {{ui:Save again (get the newest version)}}.

## Vista 3D

**Il modello non è dove me lo aspetto, oppure è minuscolo.**
Premi {{key:F}} oppure clicca {{ui:Fit}}. Fit inquadra sempre tutto nel modello, compresi i piani che hai tolto dalla selezione e gli elementi isolati lontani dall'edificio, quindi l'edificio può sembrare piccolo. Ingrandisci da lì.

**Cliccando non seleziona nulla.**
Tieni fermo il mouse mentre clicchi: un piccolo trascinamento ruota la vista. Gli elementi dei piani tolti dalla selezione non si possono selezionare. Con {{ui:Spaces}} attivo, gli spazi trasparenti vengono selezionati prima di ciò che c'è al loro interno.

**Il pulsante {{ui:Edges}} è grigio: "Edges are off for very large models".**
Il modello ha più di 1,5 milioni di triangoli. I bordi restano disattivati per risparmiare memoria.

**La scheda diventa lenta, bianca, oppure mostra la pagina di arresto del browser.**
Il modello è troppo grande per la memoria che il browser dà alla scheda. Chiudi le altre schede e ricarica. Esporta un IFC più piccolo: un edificio, una disciplina o meno piani. Vedi [Browser, dispositivi e memoria](topic:platforms).

**La vista 3D resta vuota.**
WebGL potrebbe essere disattivato o bloccato. Nelle impostazioni del browser, attiva l'accelerazione hardware (o l'accelerazione grafica) e riavvia il browser.

## Modifica di IFC

**"Use a number."** Il valore è numerico. Digita un numero semplice senza unità, come `2.4`.

**"Use a whole number."** Il valore è un conteggio o un intero. Togli i decimali.

**"Only single-value properties can be edited."** Liste, enumerazioni e quantità sono di sola lettura.

**{{key:Mod+S}} apre la finestra "Salva pagina" del browser.**
Non ci sono modifiche non salvate, quindi BimCraft ha lasciato il tasto al browser. Chiudi la finestra.

**{{key:Mod+Z}} non fa nulla.**
Funziona solo mentre hai modifiche non salvate e non stai scrivendo in un campo. Dopo un salvataggio non c'è più nulla da annullare.

**L'elenco {{ui:Changes}} mostra ancora modifiche che hai scartato dopo aver aperto un disegno o una cartella.**
Quando rispondi OK alla domanda "Discard them?" e poi apri qualcosa di diverso da un modello IFC, le vecchie modifiche restano in memoria, e {{ui:Save as IFC}} le salverebbe ancora. Per ricominciare davvero, apri di nuovo l'IFC originale, oppure ricarica la pagina.

**Una mia modifica ha cambiato più elementi di quelli che avevo selezionato.**
Hai cambiato una proprietà in un set contrassegnato "(type)". Le proprietà di tipo si applicano a ogni elemento del tipo. Clicca {{ui:Undo}}. Vedi [Cambia una proprietà di tipo per ogni elemento di un tipo](topic:type-vs-instance).

## Disegni

**"*name* could not be read. It may be damaged, or saved in a format the reader does not handle yet (…)."**
Salva il disegno dal programma che lo ha creato come DWG di una versione precedente (2018 o anteriore) oppure come DXF, e riprova.

**"This drawing has nothing to show."** oppure **"*name* is an empty drawing: it holds no lines, text or blocks."**
Il disegno è vuoto, oppure contiene solo cose che BimCraft non disegna ancora (vedi **Not drawn yet** a destra).

**"This drawing is very large; only part of it is shown."**
BimCraft ha smesso di disegnare per restare reattivo. Disattiva i layer che non ti servono, oppure apri le tavole che ti servono da un disegno più piccolo.

**Mancano parti di una tavola.**
Potrebbero mancare i disegni collegati: guarda sotto **Linked drawings** a destra. Vedi [Trova disegni e immagini collegati](topic:dwg-linked-files). Anche dei layer potrebbero essere spenti: clicca {{ui:All on}}.

**Un'immagine appare come un riquadro vuoto.**
Il suo file non è stato trovato, oppure è un TIFF ("TIFF cannot be shown in a browser"). Aggiungi una copia PNG o JPEG con {{ui:Add pictures…}}.

**Scorrere sul trackpad ingrandisce invece di spostare il disegno.**
È così che funzionano i disegni in BimCraft. Clicca e trascina per spostarti.

## Ancora bloccato

Leggi [Cosa non è ancora realizzato](topic:not-built-yet): ciò che cerchi potrebbe non esistere in questa versione.
