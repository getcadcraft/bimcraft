---
title: Impostazioni di BimCraft
summary: Scegli se locali e spazi si mostrano, se i bordi vengono disegnati e in quale vista si apre un modello, e inizia a posizionare con l'aggancio alle pareti attivo.
keywords: impostazioni, preferenze, opzioni, spazi, locali, ifcspace, bordi, linee, prestazioni, modello grande, vista di apertura, camera, vista dall'alto, aggancio alle pareti, agganci, cerca impostazioni, trova un'impostazione
from: 0963875b
---

Apri {{ui:Settings}} con l'ingranaggio nella barra dell'app oppure con {{key:Mod+,}}. La prima scheda, {{ui:BimCraft}}, contiene le impostazioni proprie di questa app; {{ui:General}} contiene quelle che condividono tutte le app di CadCraft (tema, barra degli strumenti, pannelli). Le impostazioni di BimCraft esistono solo nell'app: le cambi qui, e questo browser le ricorda. {{ui:Reset BimCraft settings}} in fondo alla finestra le riporta, insieme a quelle condivise, ai valori iniziali.

## Menu, tasti e mouse

Lo stile di menu (la barra degli strumenti propria di BimCraft, una barra dei menu da progettazione di interni, una barra a nastro BIM o una riga di comando da disegno), i tuoi tasti e menu, e cosa fanno la rotella e i pulsanti del mouse. Vedi [Menu, tasti e mouse](topic:menus-keys-and-mouse).

## Quando si apre un modello

- **Show rooms and spaces** (disattivato all'inizio): locali e spazi sono scatole trasparenti che possono nascondere i muri dietro di essi, quindi all'inizio sono nascosti. Il pulsante {{ui:Spaces}} sopra il modello li attiva e disattiva ancora per il modello aperto.
- **Edges**: {{ui:Edges on}} (predefinito) disegna le linee dei bordi che danno l'aspetto da disegno tecnico. {{ui:Small models only}} le disegna solo per i modelli sotto i 300.000 triangoli, il che mantiene più rapidi da ruotare i modelli grandi. {{ui:Edges off}} apre ogni modello senza di esse. Il pulsante {{ui:Edges}} le attiva e disattiva ancora per il modello aperto. Sopra 1,5 milioni di triangoli i bordi sono sempre disattivati.

## I disegni si aprono in

Come si mostra per primo un disegno DWG o DXF: {{ui:3D (fastest)}} (predefinito) disegna in fretta anche un disegno grande, oppure {{ui:Model (2D)}} apre la vista piana dello spazio modello. Le schede sopra il disegno passano in qualunque momento tra {{ui:Model}}, le tavole e {{ui:3D}}. Un disegno senza nulla nello spazio modello, oppure un browser che non sa mostrare il 3D, si apre sempre in 2D.

## Vista di apertura

La camera con cui si apre un modello: {{ui:Fit}} (predefinito, l'intero modello da un angolo), {{ui:Top}}, {{ui:Front}} oppure {{ui:Side}}. I pulsanti sopra il modello cambiano la vista in qualunque momento.

**Un edificio ruotato nel suo sito**: molti modelli arrivano con l'edificio inclinato rispetto agli assi del file (con coordinate di rilievo o condivise). {{ui:Square to the building}} (predefinito) mostra un tale edificio dritto: {{ui:Fit}}, {{ui:Top}}, {{ui:Front}}, {{ui:Side}}, le facce del cubo di vista e ogni nuova sezione seguono le sue pareti, e la bussola del cubo di vista continua a puntare al nord del modello. {{ui:As placed in the site}} mantiene gli assi del file. Un edificio i cui muri corrono lungo gli assi appare uguale in entrambi i casi.

## Agganci

{{ui:Snapping}} imposta a cosa si aggancia il puntatore nella pianta, in ogni strumento: ciascun tipo di aggancio (estremi, mezzeria, centri, incroci, perpendicolare, più vicino, bordi di porte e finestre, griglia, punti scansionati) attivo o no, il passo angolare, il passo di lunghezza, i nomi dei tipi accanto ai marcatori, e l'inizio con il tracking attivo. Ogni riga può **Use the Studio setting** (da {{ui:Global}}, {{ui:Snapping}}) oppure mantenere un proprio valore. Vedi [Agganci](topic:snapping).

## Posizionare elementi di libreria

**Start with wall snap on** (disattivato all'inizio): quando inizia il posizionamento o l'incollatura di un elemento di libreria, il suo dorso si aggancia alla parete più vicina, rivolto verso il locale. {{key:Tab}} oppure {{ui:Wall snap}} nella barra di posizionamento lo disattiva per il momento. Un piano senza muri inizia senza di esso.

## Riquadro di sezione

{{ui:Room round the pick}} è quanto spazio lascia {{ui:Section box round the pick}} su ogni lato degli elementi selezionati, in millimetri: 300 per cominciare, fino a 5000. Vedi [Tagliare un modello IFC con un piano di sezione](topic:section-plane).

## Posizione

{{ui:Latitude and longitude in}} sceglie il sistema in cui {{ui:Measure}} › {{ui:Location}} indica latitudini e longitudini: WGS 84 (EPSG:4326, predefinito, come usano GPS e mappe web), {{ui:The file's own datum}}, oppure uno tra ETRS89, NAD83, GDA94, GDA2020, NZGD2000, JGD2011 e CGCS2000. Il sistema di mappa e il datum propri del file vengono sempre mostrati. Vedi [Misura distanze, superfici di faccia e posizioni in 3D](topic:measure).

## Indicatore d'angolo

Ciò che sta nell'angolo in basso a destra delle viste 3D (un modello IFC, e un disegno commutato in 3D): {{ui:View cube}} (predefinito), {{ui:Axis icon}} (una piccola X, Y e Z) oppure {{ui:None}}. Cambia subito. La vista 2D del disegno non ne mostra mai uno.

Sul cubo di vista, clicca su una faccia, uno spigolo o un angolo per guardare da quel lato, trascina il cubo per orbitare, trascina l'anello per ruotare su se stessi, e clicca sulla casetta per la vista iniziale.

## Il tuo nome nelle segnalazioni

Con l'accesso eseguito, le segnalazioni portano il nome del tuo account e BimCraft non chiede nulla: questa parte mostra {{ui:From your account (<name>)}}. {{ui:Use another name}} apre una casella per un nome diverso, che prevale finché non scegli {{ui:Use my account name}}. Senza accesso, il modulo della segnalazione chiede un nome come prima. Vedi [Segnalazioni e file BCF](topic:issues-bcf).

## Assistenti

**Let AI assistants and scripts use BimCraft** (disattivato all'inizio) permette a un assistente sul tuo computer di raggiungere il modello aperto tramite CadCraft Studio: **Read** trova elementi e legge le loro proprietà, **Change the view** isola, nasconde e mostra. **Activity** elenca le sue chiamate. Vedi [Lascia che un assistente IA lavori con il tuo modello](topic:assistants).

:::note
Le altre impostazioni si applicano quando si apre un modello o inizia il posizionamento. Un modello già aperto mantiene il suo aspetto finché non usi i pulsanti della barra degli strumenti o non lo riapri.
:::

## Cerca nelle impostazioni

Scrivi nella casella **Search settings** in cima a {{ui:Settings}} (oppure premi {{key:Ctrl+F}} mentre Impostazioni è aperta) per trovare un'impostazione senza sapere in quale scheda o sezione si trova. La ricerca guarda il nome dell'impostazione, il suo testo di aiuto e il nome della sezione in cui si trova, su entrambe le schede. Ogni parola che digiti restringe l'elenco; una sezione il cui nome corrisponde mostra tutto ciò che contiene. Mentre cerchi, l'elenco delle sezioni si fa da parte e ogni corrispondenza viene mostrata una dopo l'altra, con le parti chiuse che contengono una corrispondenza aperte. Se nulla corrisponde, Settings scrive "No settings match". Premi {{key:Esc}} per svuotare la casella (premilo di nuovo per chiudere Impostazioni), oppure scegli una scheda per tornare alla vista normale.

## Collegati

- [Copia, incolla e duplica elementi di libreria](topic:copy-paste)
- [Posiziona attrezzature e arredi dalla libreria](topic:place-from-library)
- [La schermata di BimCraft](topic:workspace)
- [Lascia che un assistente IA lavori con il tuo modello](topic:assistants)
