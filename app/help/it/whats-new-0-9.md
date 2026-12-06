---
title: Novità nella 0.9 (precedente)
summary: Forme di muro, divisione, distanza, allungamento e blocco alla griglia, livelli sotto terra, quote di griglia e Misura sulla pianta, viste duplicate con stili di lavoro e tabelle di penne, Report as, esportazione Collada e Google Earth, Scan to BIM, analisi del vento e sismica, add-on per la stampa a resina.
keywords: novità 0.9, versione precedente, novità, note di rilascio, forme di muro, rettangolo, poligono, arco, scegli linee, contorno di tracciamento, distanza, giunto, allungamento a scatola, allinea e blocca, divisione del muro, spazio, ricongiungi, blocca alla griglia, cresci da, misura da, aggiungi un livello sotto, seminterrato, comando livello, quote di griglia, misura sulla pianta, stile di lavoro, vista duplicata, copia propria, vista collegata, tabella delle penne, stampa come visto, riporta come, digita una scala, importa svg, posiziona in pianta, posiziona nel modello, collada, dae, kmz, google earth, scan to bim, carico da vento, sismica, elementi finiti, pannello documenti, stampa a resina, novità, registro modifiche, 0.8, 0.8.1, versione, nuove funzioni, evacuazione, persone, code, acustica, riverbero, risposta impulsiva, alluvione, vento, terremoto, pericolo, ciclo di vita, vita utile, ids, etichette, abachi, sposta, allinea, distribuisci, immagine, sfondo, scansione in muri, sito da civilcraft, disegni di pannelli, intelaiatura, solare, fotovoltaico, split, vrf, fan coil, dimensionamento dei tubi, passerella portacavi, illuminamento, calcestruzzo, sismica, confronta scansione, epsg, proiezione, documenti, modello, carbonio, costo, energyplus, motore di rendering, apri in, usd, glb, unreal, annulla, add-on, pcf, simboli, impianti, traccia, penne, nastro, browser di progetto, layout
from: fb736a9c
---

Questo è ciò che è cambiato in BimCraft 0.9, rispetto alla 0.8.1. I due grandi temi sono uno strumento muro vero e proprio e viste che si comportano come ci si aspetta da chi arriva dai grandi programmi BIM. Attorno ad essi ci sono l'esportazione Collada, assistenti che possono posizionare dispositivi elettrici, Scan to BIM, e lavori di vento, sismica ed elementi finiti nella scheda {{ui:Analysis}}.

## Novità

### Muri

- **Disegna forme intere.** In {{ui:Draw}}, apri {{ui:Shapes}} (oppure scegli una forma nell'elenco Shape della riga Wall) per un rettangolo, un rettangolo ruotato, un poligono da 3 a 64 lati, un arco per centro, un arco tangente, muri su linee scelte, oppure muri attorno a un'area chiusa su cui clicchi all'interno. Un rettangolo sono quattro muri con quattro angoli uniti e un passo di annullamento. Vedi [Forme di muro, divisione, distanza, allungamento e blocco](topic:wall-tools).
- **Imposta prima di disegnare, cambia dopo.** La riga Wall ha {{ui:Offset}} e {{ui:Join}} (togli la spunta per disegnare muri autoportanti). Dopo, usa {{ui:Offset}}, {{ui:Box stretch}} e {{ui:Align and lock}} sui muri disegnati. Un muro spostato o allungato mantiene le sue porte, finestre e quote. Ogni ricetta è un passo di annullamento.
- **Dividi i muri.** {{ui:Split}}, {{ui:Gap}}, {{ui:Free ends}}, {{ui:Delete segment}} e {{ui:Rejoin}} tagliano un muro con un clic oppure dove vi attraversa un altro muro. Un taglio attraverso una porta viene rifiutato. Vedi [Forme di muro, divisione, distanza, allungamento e blocco](topic:wall-tools).
- **Blocca i muri alle linee di griglia.** Seleziona un muro lungo una linea di griglia e spunta {{ui:Lock to grid}} in {{ui:Properties}}. Con lo strumento Grid attivo, digita una distanza in {{ui:Move by}} per una linea scelta, e i muri bloccati la seguono in un solo passo di annullamento.
- **Forma un solo muro.** Nelle {{ui:Properties}} di un muro puoi agganciarne la sommità o la base a un tetto, un solaio o un soffitto, modificare il suo profilo di prospetto, inclinarlo, oppure tagliare un'apertura nel muro senza porta né finestra. Vedi [Forma del muro](topic:wall-shape).
- **La lunghezza dice quale estremità tiene.** {{ui:Grow from}} imposta se restano fermi l'inizio, la fine o il centro quando cambi la lunghezza.
- **Lunghezza e quota di pianta concordano.** {{ui:Measure from}} (linea di mezzeria, faccia interna o faccia esterna) guida sia il campo Length sia le quote dei muri della pianta. Parte dalla linea di mezzeria, quindi le quote dei muri della pianta ora leggono la linea di mezzeria dove prima leggevano la faccia esterna. Cambialo nella riga Wall, in {{ui:Properties}} oppure in {{ui:Settings}} › {{ui:BimCraft}} › {{ui:Walls}}.

### Livelli, griglie e misura

- **Aggiungi un livello sotto.** {{ui:Add a level below}} nel pannello {{ui:Levels}} aggiunge un livello sotto quello più basso, alto quanto esso, a una quota negativa (Level -1, Level -2). Nient'altro si sposta. {{ui:Add levels…}} ora accetta altezze negative. Digitando LEVEL, LEVELS, STOREY o STOREYS sulla riga di comando si apre {{ui:Add levels…}}, e c'è un pulsante {{ui:Levels}} nei menu e nelle schede del nastro. Vedi [Siti, edifici e livelli](topic:site-building-and-levels).
- **Quote di griglia sulla pianta.** Con lo strumento {{ui:Grid}} attivo, spunta {{ui:Dimensions}} per disegnare l'interasse tra linee vicine e l'ingombro complessivo oltre le bolle, sulla pianta di ogni livello. Vedi [Quota una griglia](topic:grid-dimensions).
- **Misura sulla pianta.** {{ui:Measure}} nel gruppo {{ui:Draw}} dà una distanza con le differenze X e Y tra due clic. Nulla viene salvato nel modello. Vedi [Misura sulla pianta](topic:measure-on-the-plan).
- **Cambia più colonne insieme.** Seleziona colonne insieme a un muro e la selezione elenca ogni tipo con {{ui:Keep only these}}. Un clic mantiene le colonne e mostra i loro campi comuni.
- **Un'unica unità di visualizzazione ovunque.** Coordinate, misure, sezioni, scale delle tavole, i carichi e i risultati della scheda telaio e il testo dei Problemi seguono l'unità che scegli. Le esportazioni restano in SI.

### Viste, tavole e stampa

- **Stile di lavoro.** {{ui:Settings}} › {{ui:BimCraft}} › {{ui:Working style}} sceglie tra ogni vista che ha le proprie annotazioni e tabelle di penne, oppure che le condivide. Vedi [Stile di lavoro, viste duplicate, penne su carta, Report as e modelli](topic:working-style).
- **Duplica una vista.** Piante, piante del soffitto, ingrandimenti, prospetti e sezioni possono essere duplicati come {{ui:Own copy}} oppure {{ui:Linked}}; {{ui:Make own copy}} rende indipendente una vista collegata. Vedi [Stile di lavoro, viste duplicate, penne su carta, Report as e modelli](topic:working-style).
- **Stampa come visto, oppure tramite una tabella di penne.** Le sostituzioni di penna sono conservate nell'IFC con la vista, e tavole e PDF le disegnano come lo schermo. Lo stesso argomento copre le tabelle di penne.
- **Riporta come.** {{ui:Report as}} nelle {{ui:Properties}} scrive nell'IFC una soletta disegnata come strada, un muro come pannello o un tetto come rampa, come la classe che scegli, e la conta così in abachi, Quantities, Find, Color by e Problemi.
- **Modifica in prospetti e sezioni.** Disegna e sposta muri, aperture, livelli, quote e note direttamente in un prospetto o in una sezione, con le tue dimensioni di tavola e i tuoi cartigli. Vedi [Modifica in prospetti e sezioni](topic:edit-in-elevations).
- **Tavole.** Ogni tavola può essere orizzontale o verticale. Accanto all'elenco delle scale, su ogni vista inserita, c'è una casella {{ui:Type a scale}} (1:64, 2:1, 1/4" = 1'). Puoi trascinare un disegno inserito oppure spostarlo con i tasti freccia, e {{ui:Formats…}} › {{ui:Import SVG…}} trasforma il tuo disegno di tavola in un cartiglio con campi digitati per ogni tavola.
- **Crediti di libreria su una tavola.** Un set di disegni con elementi di libreria ottiene un abaco dei Crediti di libreria che puoi posizionare su qualunque tavola. Vedi [Crediti di libreria](topic:library-credits).

### Libreria: posizionamento

- **Il posizionamento segue la vista.** Nella vista Plan la libreria mostra {{ui:Place in plan}}; in 3D mostra {{ui:Place in model}}; in Split mostra un pulsante diviso con {{ui:Place in plan}} come azione principale. Entrambi i modi scrivono lo stesso elemento IFC. Puoi anche trascinare una scheda della libreria sulla pianta o sulla vista 3D; con una penna o un dito, premi e tieni, poi trascina. Vedi [Posiziona dalla libreria](topic:place-from-library).

### File e assistenti

- **Collada e Google Earth.** {{ui:Collada}} nella barra degli strumenti (menu File negli stili di menu) scrive un .dae, oppure un .kmz posizionato dove si trova il modello sulla mappa. Vedi [Esporta il modello come Collada o per Google Earth](topic:collada).
- **Gli assistenti possono posizionare dispositivi elettrici.** Il tuo assistente connesso ha nuovi strumenti per aggiungere, elencare, cambiare ed eliminare dispositivi e per impostare le luci. Gli assistenti restano disattivati finché non li attivi in {{ui:Settings}}. Vedi [Lascia che un assistente IA lavori con il tuo modello](topic:assistants).
- **Scan to BIM (add-on).** Disattivato per impostazione predefinita e richiede l'add-on Point clouds. Propone solai, muri, porte e finestre da una scansione con lo scostamento misurato per ciascuno; accettare è un passo di annullamento.

### Analisi

- **Dati sismici e di vento del sito.** Nella scheda {{ui:Analysis}}: carichi da vento secondo ASCE 7-10 o 7-16 per un edificio rigido chiuso, con una forza su ogni piano come casi di carico, e dati sismici del sito con una ricerca USGS e lo spettro di progetto.
- **Seguito strutturale ed elementi finiti.** Verifiche del calcestruzzo secondo ACI 318-19, forze laterali equivalenti secondo ASCE 7-22, spostamento di piano, solette e muri come piastre, e combinazioni di carico da ASCE 7 e EN 1990. Il nostro motore di elementi finiti fa gusci, tetraedri e analisi modale. Vedi [Verifica elementi in calcestruzzo e carichi sismici](topic:concrete-and-seismic) e [Analisi di telai](topic:frame-analysis).

### Altri add-on e documenti

- **Illuminazione interna (add-on).** Posiziona apparecchi di illuminazione e scrive il lux come numeri nella pianta di ogni livello, con una stima dell'abbagliamento e un rapporto stampabile.
- **Pannello documenti.** {{ui:File}} › {{ui:Documents…}} ha check out e in con un file di blocco, lettere di revisione, stati di rilascio e cronologia.
- **Regioni e acciaio.** Pacchetti sudafricani di disegno e di normativa edilizia nell'add-on Regulations, e 976 misure di acciaio britanniche nella tabella delle sezioni condivisa.
- **Add-on gratuiti per la stampa a resina.** Slicer, supporti e zattera, prova di esposizione, e i formati di file GOO, SL1, Chitubox e Anycubic, tutti disattivati per impostazione predefinita.

## In ogni app

- Passando sopra un pulsante o un controllo compare una descrizione comandi Bootstrap.
- Il suggerimento iniziale su un'area di disegno vuota ha un pulsante di chiusura; BimCraft ricorda che è stato chiuso.
- La fila di schede di un pannello che non entra ora scorre invece di essere tagliata.
- Con un documento aperto la scheda del browser legge "<document> - BimCraft | CadCraft".
- In {{ui:Settings}} › {{ui:General}} › {{ui:Layout}} i layout sono un menu a discesa di scelte su due righe.
- L'elenco delle lingue in {{ui:Settings}} offre più lingue rispetto alla 0.8; le lingue diverse dall'inglese sono bozze automatiche.

## Corretto

- **Move funziona su scale,** e su rampe, parapetti, piani di tetto, dispositivi autoportanti, immagini e percorsi.
- **Trascinare un muro non inclina più il locale.** La maniglia centrale sposta il muro squadrato rispetto a sé stesso e i suoi angoli scorrono lungo i muri uniti. Tieni premuto {{key:Mod}} per il vecchio spostamento libero; {{ui:Square up}} riporta indietro i 90 gradi.
- **Un cambio di spessore o di tipo in un nodo unito** ora mantiene chiuso l'angolo in una L, in una T, in un nodo a tre muri e accanto a un muro curvo.
- **Spostare o copiare un gruppo di locali** mantiene uniti fuori dal gruppo i muri uniti.
- **Ripeti mantiene l'identità di una quota di muro.**
- **Selezionare un muro con Draw disattivato** non genera più un errore nelle Properties.
- **Render ripiega su WebGL** quando la GPU non riesce a partire, invece di fermarsi.
- **Il controllo EnergyPlus può essere riattivato.**
- **Documents si apre come finestra di dialogo centrata.** {{key:Esc}}, la X oppure un clic sulla pagina oscurata la chiudono.
- **I pulsanti {{ui:Plan}}, {{ui:Split}} e {{ui:3D}} compaiono** non appena un modello è aperto, non solo dopo che Draw era stato attivato almeno una volta.

## Limiti onesti

- Nulla è stato stampato su hardware reale. I supporti per la resina sono nuovi e non provati.
- I risultati di vento, sismica, calcestruzzo ed elementi finiti sono ausili di verifica per un ingegnere, controllati con forme chiuse, non con un edificio reale.
- Scan to BIM è stato provato su un edificio sintetico, non su una scansione reale, e trova solo locali rettilinei.
- Collada non è stato aperto qui in Blender o Google Earth.
- La stima dell'illuminazione è verificata con la nostra traccia, non con altri programmi di illuminazione.
- I numeri sudafricani non sono verificati.
- Gli stili di giunto dei muri (butt, miter, square off) e la priorità degli strati non sono realizzati; gli angoli sono smussati.
- Le lingue diverse dall'inglese sono bozze automatiche.

Tutto il resto è in [Cosa non è ancora realizzato](topic:not-built-yet). Le modifiche precedenti sono nelle note 0.8 e 0.8.1 più sotto in questa pagina.

## Precedenti: 0.8 e 0.8.1

Questo è ciò che è cambiato in BimCraft 0.8 (2026-11-01) e 0.8.1 (2026-11-02), rispetto alla 0.7. BimCraft ora può rispondere a domande su un edificio e metterlo alla prova, con persone, suono, acqua, vento e terremoti, e disegnarlo con più strumenti; la 0.8.1 è una versione di correzione.

### Novità

**Metti alla prova l'edificio**

- **Persone nell'edificio.** La sezione {{ui:People in the building}} del pannello a sinistra fa camminare un'evacuazione o l'afflusso di una normale giornata attraverso i tuoi locali, porte e scale. Vedi le code dove l'edificio si restringe, la camminata più lunga verso un'uscita da ogni locale e quanto ci mette l'ultima persona. Spunta {{ui:Shut}} su una porta per vedere cosa cambia, e spunta {{ui:Show the people in the 3D view}} per guardare i pedoni. I risultati finiscono nei Problemi. È un modello grossolano di folla per decisioni di progetto, non un certificato di sicurezza antincendio. Vedi [Fai camminare le persone nell'edificio](topic:people-in-the-building).
- **Acustica dei locali, e ascoltala.** La sezione {{ui:Room acoustics}} dà il tempo di riverbero di ogni locale per banda di ottava (Sabine ed Eyring) a partire dalle sue dimensioni e dalle finiture che scegli, e con un obiettivo proprio dice quanto assorbimento servirebbe per raggiungerlo. {{ui:Play it in this room}} riproduce una voce, un battito di mani, note pizzicate o un tuo file audio attraverso una risposta impulsiva calcolata per il locale. Le cifre di assorbimento sono valori tipici pubblicati, da sostituire con i tuoi. Vedi [Acustica dei locali](topic:room-acoustics).
- **Riproduzione di alluvione, vento e terremoto.** {{ui:Hazard playback}} fa salire l'acqua nei locali, mostra la pressione del vento su ogni piano e un terremoto che scuote i piani, su una pianta o un prospetto con un cursore temporale. Modelli semplici con le loro ipotesi nel pannello; non è una verifica normativa. Vedi [Riproduci un'alluvione, il vento o un terremoto](topic:hazard-playback).
- **Cosa si logora in cinquant'anni.** {{ui:Life-cycle view}} elenca finestre, porte, finiture e copertura con una vita utile ciascuna, gli anni in cui vengono sostituite e, quando digiti un costo per unità, il costo per anno e il suo valore attuale. {{ui:Save the schedule (CSV)}} lo scrive. Le vite utili sono cifre di pianificazione. Vedi [Vedi cosa si logora in cinquant'anni](topic:life-cycle-view).
- **Verifiche di calcestruzzo e sismiche.** I blocchi {{ui:Concrete members}} e {{ui:Seismic loads}} della scheda {{ui:Analysis}} verificano travi e pilastri in calcestruzzo secondo ACI 318-19 e calcolano le forze laterali equivalenti secondo ASCE 7-22 su solai rigidi, con lo spostamento di piano. Per un ingegnere che le verifichi. Vedi [Verifica elementi in calcestruzzo e carichi sismici](topic:concrete-and-seismic).

**Verifica e riporta**

- **Verifica con un IDS.** Carica il file `.ids` che ti ha dato un committente e vedi in Problemi ogni elemento che non lo soddisfa, prima di consegnare l'IFC. Apri {{ui:Check against an IDS}} sotto {{ui:Model checks}}. Vedi [Verifica un modello con l'IDS di un committente](topic:check-against-ids).
- **Etichette e abachi.** Definisci le tue etichette, impostale su molti elementi insieme e crea abachi le cui colonne, filtri e raggruppamenti le leggono; le etichette sono conservate nell'IFC. Vedi [Etichette e abachi](topic:tags-and-schedules).
- **Documenti dal modello.** {{ui:Documents from the model}} riempie un modello di specifica dall'IFC aperto e lo salva come PDF, documento Word o Markdown. Vedi [Documenti dal modello](topic:documents-from-the-model).
- **Confronta una scansione con il modello.** Con una nuvola di punti aperta, {{ui:Compare}} giudica ogni elemento come costruito, parzialmente costruito, mancante o non raggiunto, e mostra la percentuale costruita. Vedi [Confronta una scansione con il modello](topic:compare-scan-with-model).
- **Carbonio e costo.** Il pannello Carbon somma il carbonio incorporato a partire da una tabella di fattori che puoi modificare, e il pannello Cost distribuisce i prezzi sull'abaco 4D. I fattori forniti con BimCraft sono generici e contrassegnati come non verificati. Vedi [Carbonio incorporato e costo](topic:embodied-carbon-and-5d-cost).
- **Qualunque proiezione cartografica.** {{ui:Measure}} › {{ui:Coordinate system…}} accetta un numero EPSG, una zona UTM, un nome oppure una tua definizione di proiezione. Vedi [Georeferenzia con qualunque proiezione](topic:georeference-any-projection).

**Disegna e modifica**

- **Move, Align e Distribute.** Sotto {{ui:Build}}; {{key:Shift+M}} avvia Move (il semplice {{key:M}} è ancora Measure). Move copia man mano che procedi con {{key:C}}, ogni passo è un annullamento, e viaggia in una sessione Live TeamWork. Vedi [Sposta, copia, allinea e distribuisci](topic:move-align-distribute).
- **Immagini sotto la pianta.** {{ui:Build}} › {{ui:Picture}} posiziona un PNG, JPEG o WebP sotto la pianta di un livello oppure su un piano verticale. Imposta la scala con due punti, e sposta, ruota, attenua e blocca. Un'area copiata in MarkupCraft viene incollata alla scala della sua tavola. Vedi [Metti un'immagine sotto la pianta](topic:pictures-as-backgrounds).
- **Muri da una scansione.** Con una scansione aperta, muri, porte e locali arrivano come proposte che conservi o rifiuti una per una, in un solo passo di annullamento. Si trovano solo muri in due direzioni perpendicolari. Vedi [Trasforma una scansione in muri](topic:scan-to-walls).
- **Traccia, penne e scala a mano libera.** {{ui:Trace}} mostra un altro livello tratteggiato sotto la pianta, {{ui:Pens}} dà a muri, porte e finestre il proprio spessore di linea in una sola vista, e {{ui:Sketch stair}} trasforma una linea di percorso in una scala. Si apre una mesh Wavefront OBJ. Vedi [Traccia un livello, penne e una scala da uno schizzo](topic:trace-pens-stairs-obj).
- **Edifici attorno a un indirizzo.** Gli edifici e il lotto trovati da Address to site di CivilCraft arrivano come suggerimenti; spunti quelli da aggiungere. Vedi [Inizia dal sito di CivilCraft](topic:site-from-civilcraft).
- **Disegni di pannelli.** {{ui:Build}} › {{ui:Panel drawings}} inquadra muri, solai e tetti in legno o in acciaio leggero, e salva una distinta di taglio come CSV e disegni di officina come PDF. Valori di partenza, non un progetto strutturale. Vedi [Disegni di pannelli](topic:panel-drawings).
- **Tavolozza dei simboli e impianti.** {{ui:Build}} › {{ui:Symbol palette}} trova simboli elettrici e idraulici per nome; la sorgente {{ui:Plants}} della {{ui:Library}} elenca circa 400 impianti con simboli in pianta. Vedi [Tavolozza dei simboli](topic:symbol-palette) e [Posiziona un impianto](topic:plant-list).

**Tubi, canali ed energia**

- **Split, VRF e fan coil.** Unità interne ed esterne con i loro collegamenti, e linee frigorifere dimensionate da una tabella di valori tipici di esempio che puoi cambiare. Vedi [Split, VRF e fan coil](topic:split-vrf-fan-coils).
- **Calcoli.** Il pannello Calculations verifica le dimensioni dei tubi di mandata e dei canali con la perdita di pressione, instrada i cavi attraverso passerelle e canaline e ne mostra il riempimento, e calcola l'illuminamento a partire da file IES o EULUMDAT. I valori predefiniti sono etichettati; digita i valori del tuo codice. Vedi [Calcoli su tubi, canali, cavi e luce](topic:mep-calculations).
- **File PCF.** {{ui:Export PCF}} dello strumento Pipe scrive le tratte per i programmi di sollecitazione delle tubazioni e isometrici, e un file PCF riletto disegna il suo tubo. Vedi [File di componenti di tubazione](topic:piping-pcf).
- **Fotovoltaico.** Installa campi di moduli su tetti o a terra, ombreggiali a partire dal modello, stima l'energia annua, verifica le stringhe e crea i dati di uno schema unifilare. Il modulo di partenza e le perdite sono generici. Vedi [Fotovoltaico](topic:solar-pv).
- **File EnergyPlus.** Il pannello Check with EnergyPlus scrive il modello come IDF da eseguire nel tuo EnergyPlus. Eseguirlo nel browser richiede una build che ospiti tu e di cui digiti l'indirizzo; BimCraft non la include. Vedi [Verifica riscaldamento e raffrescamento con EnergyPlus](topic:check-with-energyplus).

**Immagini e file**

- **Scegli il motore di rendering.** {{ui:Render}} ha una scelta {{ui:Engine}}. I nostri due motori integrati (Fast e Path tracer) restano quelli predefiniti. **Open in** salva la scena come file USD o glTF, e una cartella di progetto Unreal come .zip; in CadCraft Studio un add-on può aggiungere un motore. Il plug-in Unreal che apre il progetto non è ancora rilasciato. Vedi [Scegli quale programma disegna l'immagine](topic:render-engines).
- **Annulla in Studio.** All'interno di CadCraft Studio, BimCraft comunica a Studio ogni passo completato, così Studio può annullare il tuo ultimo passo in qualunque finestra tu abbia usato per ultima. Vedi [Annulla tra le app](topic:undo-across-apps).
- **Add-on nel tuo file.** Un IFC registra quali add-on vi hanno scritto, e propone quelli che ti mancano quando lo apri. Vedi [Add-on nel tuo file](topic:add-ons-in-your-file).

**In ogni app**

- **Collega la tua IA.** Il tuo assistente può guidare BimCraft tramite la connessione di Studio e rispondere a domande sul modello, per esempio quali locali si trovano sotto una data superficie. Studio non ha una propria IA. Vedi [Lascia che un assistente IA lavori con il tuo modello](topic:assistants).
- **Righe della barra degli strumenti.** {{ui:Settings}} › {{ui:General}} › {{ui:Toolbar rows}} offre Wrap, 2 rows o 1 row; Wrap resta predefinito.
- **Dispositivi di input.** Le impostazioni di trackpad, penna, mouse 3D, controller e MIDI sono condivise da tutte le app.
- **Problemi e Live.** Il pannello degli avvisi e le sessioni Live funzionano come prima, con i nuovi controlli qui sopra che alimentano i Problemi.
- **Lingue.** 54 lingue, dieci delle quali nuove. Quelle diverse dall'inglese sono bozze automatiche non ancora lette da un madrelingua; i testi di aiuto sono in gran parte in inglese.

### Corretto nella 0.8.1

- **Layout a nastro + browser di progetto.** Insert › Import CAD, Insert › Image e Manage › Project Units dicevano "Not built in BimCraft yet". Image ora apre lo strumento Picture, Import CAD apre {{ui:Build}} › {{ui:From a drawing…}} (DWG, DXF, PDF o una scansione), e Project Units apre {{ui:Settings}} › {{ui:Global}} › {{ui:Units}}. Move e Align avviano gli strumenti Move e Align, Level apre {{ui:Add levels…}}, Phases apre la sezione Renovation phases, e Materials apre la libreria dei materiali.
- **Sezione delle classi DWG.** Veniva letta come il tipo sbagliato; corretto in BimCraft e nelle altre app che leggono DWG.
- **Lingua in esecuzione.** Studio e le edizioni confezionate ora possono cambiare lingua senza riavvio. Non ancora provato su ogni piattaforma; dicci se la lingua non cambia.
- **Script del pacchetto Archicad.** `archicad_bundle.py`, un download separato, ora trova il percorso di Archicad, controlla la cartella per fino a 20 secondi e riprova accanto al pacchetto.

### Non in questa versione

- **Ausili di sicurezza e di progetto.** People in the building non ha un limite di distanza di percorrenza da un codice edilizio (lo digiti tu) e non è stato verificato a mano su una pianta reale. Le cifre di acustica, ciclo di vita e pericolo sono valori di pianificazione, non una verifica normativa.
- **Scenari climatici ed EnergyPlus.** Nessuno scenario climatico integrato: puoi caricare un file di scenario per la simulazione di alluvione. La simulazione EnergyPlus nel browser non fa parte di questa versione.
- **Layout a nastro.** Material Takeoff resta "Not built" perché BimCraft non ha un elenco delle quantità di materiali, e altri 54 strumenti del nastro in grigio non hanno ancora uno strumento BimCraft dietro di essi.
- **Firma e piattaforme.** I programmi di installazione per Windows e il .dmg per macOS non sono firmati, quindi SmartScreen mostra {{ui:More info}}, poi {{ui:Run anyway}}, e macOS richiede clic destro e poi {{ui:Open}}. La build per iPad e iPhone non è stata ricostruita per la 0.8.1.
- **Prove sulle pagine reali.** Alcune prove più vecchie del browser BimCraft falliscono ancora nella nostra pagina di prova, come accadeva prima della 0.8.1.

Tutto il resto è in [Cosa non è ancora realizzato](topic:not-built-yet). Le modifiche precedenti sono in [Novità nella 0.7](topic:whats-new-0-7).
