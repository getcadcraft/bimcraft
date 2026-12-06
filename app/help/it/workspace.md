---
title: La schermata di BimCraft
summary: Un giro di ogni barra, pannello e pulsante, per il nome che hanno sullo schermo, e come cambia la schermata per ogni tipo di file.
keywords: schermata, layout, pannelli, barra degli strumenti, interfaccia, ui, giro, pannello proprietà, browser, barra dell'app
from: 272817ea
---

La schermata di BimCraft ha una barra in alto e tre aree sotto di essa: un pannello a sinistra, la scena al centro e il pannello {{ui:Properties}} a destra. Ciò che appare in ogni area dipende da ciò che hai aperto: un modello IFC, un file di progetto o di famiglia, un disegno o una cartella.

## La barra dell'app

La sottile barra in alto appartiene al sito di CadCraft, non a BimCraft stesso. Da sinistra a destra:

- Il marchio CadCraft: porta alla pagina iniziale di CadCraft.
- Il nome dell'app e un menu di versioni. Nella build interna mostra quale build stai eseguendo e permette di passare a una versione rilasciata.
- {{ui:About BimCraft}}: la pagina dell'app sul sito.
- {{ui:Settings}}: le impostazioni proprie di BimCraft e quelle che condividono tutte le app. Vedi [Impostazioni di BimCraft](topic:settings).
- {{ui:Full screen}}: passa tra le modalità dello schermo. Vedi [Modalità dello schermo](topic:workspace#screen-modes) più sotto.
- {{ui:Paper}} e {{ui:Model}}: i temi chiaro e scuro. La vista 3D e i disegni 2D seguono il tema che scegli.

## Il pannello di sinistra

Il pannello di sinistra inizia sempre con **Open a file or folder**:

- L'area di rilascio, {{ui:Choose a file, or drop a file or folder here}}. Clicca per scegliere un file, oppure rilascia un file o una cartella su di essa (o in qualunque punto della pagina).
- {{ui:Open a folder}}: scegli un'intera cartella di progetto. Vedi [Apri un'intera cartella di progetto](topic:open-project-folder).
- {{ui:Recent folders}}: compare in Chrome ed Edge dopo che hai aperto una cartella con il selettore di cartelle o rilasciandola. Clicca {{ui:Reopen}} e il nome della cartella per riaprirla, oppure la piccola × per dimenticarla.

Sotto di esso compaiono sezioni, secondo ciò che si applica:

| Sezione | Quando compare | Cosa contiene |
|---|---|---|
| {{ui:Changes}} | È aperto un modello IFC | Le tue modifiche non salvate, dalla più recente, con {{ui:Undo}} e {{ui:Save as IFC}} |
| {{ui:File}} | È aperta una scheda di modello o di file | Dati del file: dimensione, schema o rilascio, progetto, autore, numero di elementi |
| {{ui:Drawing}} | È aperto un DWG o DXF | Formato, unità, conteggi di entità e layer, tavole, disegni collegati, attrezzature |
| {{ui:Folder}} | È aperta una cartella | Conteggi di file e modelli, dimensione, problemi trovati |
| {{ui:Back to the folder}} | Hai aperto un file da una cartella | Torna al rapporto della cartella |
| {{ui:Layers}} | È aperto un disegno | Una casella per ogni layer, con {{ui:All on}} e {{ui:All off}} |
| {{ui:Storeys}} | È aperto un modello IFC | Una casella per ogni piano, dal piano più alto |
| {{ui:Elements}} | È aperto un modello IFC | Quanti elementi di ogni tipo contiene il modello (i 30 più comuni) |

## La scena

Il centro dello schermo mostra il file aperto.

- **Vuota**: "Open a building model." con {{ui:Choose a file}} e {{ui:Open a folder}}, e una breve descrizione di ogni formato.
- **Modello IFC**: la vista 3D con una barra degli strumenti in alto, in gruppi con nome come quelli dell'app di disegno CadCraft, con l'icona di ogni strumento sopra il suo nome: {{ui:File}} ({{ui:New}}, {{ui:Open}} e {{ui:Save as IFC}}); {{ui:Edit}} ({{ui:Undo}}, {{ui:Redo}}, {{ui:Copy}}, {{ui:Paste}} e {{ui:More}}, vedi [Copia, incolla e duplica elementi di libreria](topic:copy-paste)); {{ui:Model}} ({{ui:Units}} e {{ui:Draw}}); {{ui:View}} ({{ui:Fit}}, {{ui:Top}}, {{ui:Front}}, {{ui:Side}}, {{ui:Edges}}, {{ui:Spaces}}); {{ui:Library}} ({{ui:Library}}, {{ui:Equipment}}, {{ui:Updates}}, {{ui:Credits}}); {{ui:Review}} ({{ui:Show}}, {{ui:Section}}, {{ui:Walk}}, {{ui:Measure}}; vedi [Taglia un modello IFC con un piano di sezione](topic:section-plane)); e {{ui:Output}} (rendering, vista in tempo reale, VR, esportazioni, pittura e viste salvate). Con {{ui:Draw}} attivo, la barra Draw sotto di essa ha lo stesso aspetto: {{ui:View}} (il livello e il tipo di pianta), {{ui:Draw}}, {{ui:Edit}} e {{ui:Library}}. Un cubo di vista si trova nell'angolo in basso a destra. Vedi [Apri un modello IFC e guardati intorno in 3D](topic:open-ifc-model). {{ui:Settings}}, {{ui:General}} sceglie se su questi pulsanti compaiono icone, etichette o entrambe, mostra o nasconde i nomi dei gruppi, e clic destro sulla barra degli strumenti per disporre i suoi strumenti e gruppi. In una finestra bassa la barra toglie i nomi sotto le icone.
- **File di progetto o di famiglia**: la scheda del file, con l'immagine di anteprima, le informazioni di progetto e i file collegati. Vedi [Leggi un file di progetto o di famiglia](topic:read-rvt-file).
- **DWG o DXF**: una fila di schede ({{ui:Model}}, poi una per ogni tavola, poi {{ui:Equipment}} quando il disegno ha attrezzature etichettate, {{ui:3D}}, {{ui:Fit}} e {{ui:Print view}}), il disegno, e le coordinate X e Y in tempo reale in un angolo. Vedi [Visualizza un disegno DWG o DXF](topic:view-dwg) e [Vedi un disegno DWG o DXF in 3D](topic:dwg-in-3d).
- **Cartella**: il rapporto della cartella, con il riquadro {{ui:Start here}} e le tabelle di modelli, collegamenti, modelli IFC e disegni. Vedi [Apri un'intera cartella di progetto](topic:open-project-folder).

La **riga di stato** in fondo alla scena ti dice cosa sta facendo BimCraft ("Reading the model…", "Building geometry: 1200 of 5400 elements") e cosa è andato storto, in rosso, quando qualcosa non riesce. I messaggi di successo svaniscono dopo pochi secondi.

## Il pannello Properties

Il pannello di destra mostra:

- Per un modello IFC: l'elemento su cui hai cliccato, con il suo nome, tipo, etichetta, GlobalId e ogni set di proprietà. I valori che puoi cambiare appaiono come pulsanti. Vedi [Campi del pannello Properties](topic:properties-panel).
- Per un disegno: come muoversi, i disegni collegati e le immagini del disegno e se ciascuno è stato trovato, e un elenco di ciò che **Not drawn yet**.
- Per una scheda di file o una cartella: una breve nota su cosa aprire dopo.

## Su uno schermo piccolo

Quando la finestra è più stretta di uno schermo da portatile, BimCraft impila le sue aree: la scena in cima, poi i pannelli sotto. Scorri la pagina per raggiungere i pannelli. Su un telefono formano una colonna; su un tablet, due.

## Modalità dello schermo

Il pulsante {{ui:Full screen}} nella barra dell'app, oppure {{key:Ctrl+Shift+F}} su ogni piattaforma, passa tra tre modalità:

1. Normale.
2. Schermo intero, con le barre ancora visibili.
3. Schermo intero con la barra dell'app nascosta. Porta il puntatore sul bordo superiore, oppure toccalo, per farla tornare.

Premi {{key:Esc}} per tornare alla modalità normale. I browser senza supporto allo schermo intero (come su un iPhone) passano solo tra normale e barre nascoste.

## Collegati

- [Tasti e mouse](topic:keyboard)
- [File che BimCraft apre e salva](topic:files)
