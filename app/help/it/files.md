---
title: File che BimCraft apre e salva
summary: Ogni formato che BimCraft apre, cosa conserva, cosa salva, dove vanno i file salvati, e cosa cambia tra browser e quando si è offline.
keywords: formati, apri, salva, esporta, scarica, ifc, ifcopenshell, validatore, ifc valido, tag, tipo predefinito, rvt, rfa, rte, rft, dwg, dxf, step, stp, csv, carica, privacy, dimensione del file
from: da6d9d43
---

BimCraft legge i file sul tuo computer, nella scheda del browser. **Non viene caricato nulla** su CadCraft né su altri. Quando salvi, BimCraft consegna al browser un nuovo file da scaricare; non sovrascrive mai un file che hai aperto.

## Cosa apre

| Formato | Estensioni | Cosa ottieni |
|---|---|---|
| IFC | `.ifc` | Il modello in 3D, i piani, il conteggio degli elementi e le proprietà di ciascun elemento. Nomi, tag e singoli valori di proprietà possono essere modificati. |
| File di progetto e di famiglia | `.rvt` `.rfa` `.rte` `.rft` | Una scheda del file: rilascio, build, lavoro condiviso, informazioni di progetto, parametri di famiglia, file collegati e immagine di anteprima. Nessun 3D. |
| DWG | `.dwg` | Il disegno in 2D: spazio modello, ogni foglio, layer, disegni collegati, immagini e vista di stampa. Anche lo spazio modello in 3D. Sono verificati i formati da AutoCAD 2000 a 2018. |
| DXF | `.dxf` | Come DWG. |
| STEP | `.step` `.stp` | Una parte, un pezzo di apparecchiatura o il modello di un fornitore (AP203, AP214, AP242) in 3D: ogni solido diventa un elemento (un proxy di elemento edilizio) di un piccolo modello IFC su un piano, letto come triangoli alla sua vera dimensione, un assieme con ogni parte dove il file la pone. Da lì funziona come qualsiasi IFC: proprietà, sezioni, misura, salva come IFC. Colori e albero dell'assieme non vengono letti. |
| Nuvole di punti | `.las` `.laz` `.e57` `.ply` `.pcd` `.ptx` `.pts` `.xyz` | La scansione nella vista 3D, accanto a un modello o da sola: vedi [Show a point cloud beside the model](topic:point-clouds). |
| Pacchetto di progetto | `.ccbundle.zip` | Il modello con le sue viste, layout e gruppi di proprietà: vedi [Open a project bundle](topic:open-project-bundle). |
| Una cartella | qualsiasi | Un rapporto di ogni modello, disegno e pacchetto di progetto che contiene. Ogni IFC, modello, disegno o pacchetto nel rapporto si apre con un clic. |

[What BimCraft reads from each format](topic:file-formats) entra nei dettagli.

BimCraft decide cos'è un file guardando i suoi primi byte oltre che il nome, quindi un file di progetto con un'estensione insolita si apre comunque come scheda del file.

### Non aperti

- `.ifczip` e `.ifcxml`: BimCraft dice ".ifczip is not supported yet. Save or export the model as a plain .ifc file." Decomprimi il `.ifczip` (contiene un normale `.ifc`) o esporta di nuovo come IFC semplice.
- I disegni DGN sono elencati in un rapporto di cartella ma non si aprono.
- PDF, immagini e file di ufficio non si aprono da soli. Le immagini vengono usate come figure dentro un DWG, e {{ui:Build}} › {{ui:From a drawing…}} trasforma le pagine di un PDF o di una scansione in muri: vedi [Walls from a set of plans](topic:walls-from-plans).

## Cosa salva

{{ui:Close}} (nel menu {{ui:File}}, nel pannello a sinistra e nel gruppo {{ui:File}} della barra degli strumenti) chiude il modello o il disegno aperto e torna all'inizio, chiedendo prima se ci sono modifiche non salvate. Se hai nascosto la scheda di avvio con {{ui:Don't show this again}}, lo stage vuoto mostra ancora {{ui:New building}} e {{ui:Open}}, e il menu {{ui:File}} li ha entrambi.

| Clicchi su | Ottieni | Dove |
|---|---|---|
| {{ui:Save as IFC}} | Un nuovo file IFC con le tue modifiche, chiamato "*nome originale* (edited).ifc" | La cartella Download del tuo browser |
| {{ui:Download CSV}} nell'abaco delle apparecchiature | Un CSV degli elementi nell'elenco, chiamato "*nome del disegno* equipment.csv" | La cartella Download del tuo browser |

### Cosa controlla Save as IFC per i lettori rigorosi

Il file che salvi è fatto per superare il validatore di IfcOpenShell e i controlli di buildingSMART, così altri programmi e script possono leggerlo:

- I testi brevi, come il Tag di un elemento, sono scritti come testo semplice, come chiede lo schema (non come etichetta tipizzata).
- Un elemento con un tipo lascia il suo tipo predefinito (porta, muro, vaso, caldaia…) al suo tipo, e gli insiemi di proprietà di un tipo sono collegati al tipo stesso.
- Una forma che nessun elemento usa viene esclusa.

Questo viene fatto sul file in scrittura; il modello su cui lavori non viene modificato. Un modello senza una posizione sulla mappa riceve una nota nella riga di stato: {{ui:Measure}} › {{ui:Map origin…}} aggiunge un sistema di coordinate proiettate e una conversione di mappa (vedi [Georeference with any projection](topic:georeference-any-projection)).

### La versione IFC

Accanto a {{ui:Save as IFC}} un elenco chiamato {{ui:IFC version}} indica in quale IFC viene salvato il file. Un file che hai aperto viene salvato nella sua versione: un file IFC4 come IFC4, un file IFC2x3 come IFC2x3, un file IFC 4.3 come IFC 4.3 (non viene mai riportato a una versione più vecchia). Per un file IFC4 puoi scegliere **IFC 4.3 (ADD2)**: BimCraft scrive il modello come IFC4, poi lo porta a 4.3 e verifica ogni valore rispetto allo schema 4.3. Se qualcosa non può essere trasferito esattamente (un valore che 4.3 non ammette, una classe che 4.3 non ha più), prima viene mostrato un elenco di note, e puoi salvare o annullare; nulla viene tolto senza una nota. La stessa scelta è usata per l'IFC nel pacchetto di consegna, nel pacchetto per il permesso e nei set emessi. La tua scelta di 4.3 viene ricordata per il successivo file IFC4.

Un file IFC2x3 può essere salvato come IFC2x3, IFC4 o IFC 4.3: BimCraft lo porta su uno schema alla volta e verifica il risultato rispetto allo schema che indica. IFC2x3 memorizzava le date come registrazioni separate e IFC4 le tiene come testo; un confine di spazio senza un elemento edilizio viene escluso (IFC4 lo richiede); una classe che IFC4 non ha un equivalente per essa blocca il salvataggio e viene nominata nel messaggio, così non ottieni mai un file a metà conversione. Gli insiemi di proprietà di georeferenziazione (ePSet_MapConversion, ePSet_ProjectedCRS) vengono trasportati come gli insiemi di proprietà che erano.

I file IFC 4.3 di CivilCraft si aprono così come sono. I loro tracciati (assi stradali e ferroviari con la loro progressiva) sono disegnati come linee nella vista 3D ed elencati, con la progressiva iniziale, la lunghezza, se hanno un profilo verticale e la pendenza trasversale, sotto {{ui:Quantity totals}} › {{ui:Infrastructure (IFC 4.3)}}. BimCraft conserva ogni linea di tracciato esattamente com'era quando salvi: il disegno e la modifica dei tracciati si fanno in CivilCraft.

Altre cose vengono salvate dove si producono, ciascuna nel suo argomento: {{ui:USD}} ([Export the model as USD](topic:usd)), {{ui:Collada}} (.dae e il .kmz di Google Earth: [Export the model as Collada or for Google Earth](topic:collada)), {{ui:FBX}} ([Export the model as FBX](topic:fbx)), il .glb {{ui:For rendering}}, le immagini renderizzate, tavole e piante in PDF, piante, prospetti e sezioni come DWG o DXF ([Save a plan, elevation or section as DWG or DXF](topic:save-dwg-dxf)), abachi ed elenchi come CSV, problemi BCF, il foglio di calcolo COBie, i file di famiglia e le scansioni registrate come LAS o E57. BimCraft non salva file di progetto di altri programmi e non modifica mai i file che hai aperto.

:::chromium
Chrome ed Edge salvano i download nella cartella impostata nelle loro impostazioni, di solito Download. Per essere chiesto dove salvare ogni file, attiva "Ask where to save each file before downloading" nelle impostazioni di download del browser.
:::

:::firefox
Firefox salva nella cartella Download, a meno che tu non l'abbia impostato su "Always ask you where to save files" nelle sue impostazioni.
:::

:::safari
Safari salva in Download, a meno che tu non scelga un'altra cartella in **Safari > Settings > General > File download location**.
:::

## Salvare una seconda volta

Ogni salvataggio scarica l'intero modello con **ogni modifica dall'apertura**, non solo le modifiche fatte dopo l'ultimo salvataggio. L'elenco {{ui:Changes}} riparte vuoto dopo ogni salvataggio, quindi non puoi annullare oltre un salvataggio. Per ripartire dall'originale, riapri il file originale.

## File grandi e memoria

- I file **IFC** vengono letti per intero nella memoria della scheda, e la geometria 3D occupa altra memoria. Un modello di alcune centinaia di megabyte può essere troppo per un portatile. Sopra 1,5 milioni di triangoli, gli spigoli vengono disattivati per risparmiare memoria ("Edges are off for very large models").
- I **file di progetto** non vengono letti per intero. BimCraft legge solo le piccole parti di cui ha bisogno, da circa 40 KB a 100 KB qualunque sia la dimensione del file, quindi un modello centrale da 500 MB su un'unità di rete si apre in un attimo.
- I file **DWG e DXF** vengono letti per intero. Un disegno molto grande mostra "This drawing is very large; only part of it is shown."
- Le **cartelle** fino a 20.000 file si aprono. Viene letto solo il pochissimo che ogni scheda di modello richiede.

Vedi [Browsers, devices and memory](topic:platforms) per saperne di più.

## Online e offline

Aprire i file non richiede mai internet. Un lettore si carica dal sito la prima volta che ne hai bisogno: il motore IFC, la prima volta che apri un modello IFC ("Starting the IFC engine…"). I lettori DWG e DXF fanno parte dell'app.

:::offline
Sei offline. Se il pulsante della barra dell'app dice {{ui:Offline ready}}, ogni formato si apre come al solito. Se no, un modello IFC non può aprirsi a meno che non ne sia già stato aperto uno in questa scheda: riconnettiti prima. Vedi [Online and offline](topic:online-offline).
:::

Per usare BimCraft senza connessione, clicca su {{ui:Save for offline}} nella barra dell'app mentre sei online e attendi {{ui:Offline ready}}. La copia salvata è di circa 33 MB; include il motore IFC, quindi anche i modelli IFC si aprono offline. [Working offline](common:offline) spiega in generale le copie salvate.

## Cloud

Il salvataggio su cloud non è ancora disponibile. Salva le copie modificate sul tuo computer o sul server di file del tuo ufficio, come faresti con qualsiasi altro file. Vedi [Your files](common:your-files).
