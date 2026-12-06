---
title: Composizioni di muro e quote di riferimento
summary: Costruisci i tuoi tipi di muro strato per strato con un nucleo esplicito, conserva una libreria di materiali di progetto, e quota a facce e linee di mezzeria che restano agganciate quando il muro cambia.
keywords: lod, livello di sviluppo, lod 200, lod 300, generico, composizione di muro, tipo di muro, strati, nucleo, faccia del nucleo, linea di mezzeria del nucleo, intercapedine, intercapedine d'aria, membrana, barriera al vento, libreria dei materiali, materiali, spessore, quota di riferimento, quota, associativa, linea di riferimento, rivestimento esterno, montante, cartongesso
from: 83c3f4d2
---

## Cosa farai

Crei un tipo di muro che corrisponde al muro che costruirai: rivestimento esterno, pannello di tamponamento, un nucleo a montanti da 5½ pollici e cartongesso, oppure mattone, un'intercapedine d'aria e un muro a telaio in legno. Indichi quali strati sono il nucleo, così una quota o una linea di riferimento può tenere il nucleo mentre le finiture attorno cambiano. Poi quoti i muri alle facce e alle linee di mezzeria che intendi.

## Crea un tipo di muro

1. Inizia un edificio oppure apri un modello IFC, attiva {{ui:Draw}}, poi scegli lo strumento {{ui:Wall}}.
2. Scegli un modello di partenza in {{ui:Wall type}} e apri {{ui:Wall assemblies…}}. Un modello di partenza si apre come copia; dai un nome al nuovo tipo.
3. Gli strati vanno dall'esterno, in cima all'elenco, all'interno, in fondo. Scegli il materiale di ogni strato, digita il suo spessore (unità del progetto, oppure valori espliciti come `12.7 mm` o `1/2"`), scegli la sua funzione (finitura, supporto, struttura, isolante, membrana) e spunta gli strati **Core**. Il nucleo deve essere un gruppo continuo.
4. {{ui:Add layer}} aggiunge uno strato, {{ui:Add cavity}} aggiunge un'intercapedine d'aria con la sua ventilazione (non specificata, non ventilata, ventilata), {{ui:Add membrane}} aggiunge uno strato senza spessore nominale, come una barriera al vento. Le frecce spostano uno strato verso l'esterno o verso l'interno.
5. L'anteprima disegna gli strati in scala con il nucleo sottolineato, numerati come le righe, e quota ogni strato, il nucleo e il totale. {{ui:Save type}}.

Il nuovo tipo è nell'elenco dello strumento Muro e nelle **Properties** di un muro selezionato. Salvare un tipo che modifichi cambia ogni muro che lo usa; {{ui:Duplicate type}} ne crea uno separato e lo assegna solo ai muri selezionati. Ogni salvataggio è un passo di annullamento, insieme ai muri che sposta, alle porte e finestre in essi e alle quote che ne dipendono.

Un'intercapedine aggiunge larghezza. Una membrana non ne aggiunge: resta nel tipo così un abaco può trovarla in seguito, e non conta nello spessore del muro o del nucleo. Un'intercapedine o una membrana non vengono mai contate come materiale pieno. In un file salvato come IFC2X3 una membrana è conservata nel record del tipo ma esclusa dai suoi strati fisici di materiale.

## Contrassegna un tipo con il suo livello di sviluppo (LOD)

Un tipo può dire quanto è sviluppato. Nell'editor, **Level of development (LOD)** offre la scala fissa 100, 200, 300, 350, 400 e 500, oppure **Not set**. Un muro generico ("Wall 230 generic") è LOD 100 o 200; una composizione specifica con i suoi veri strati ("230 clay brick, plastered both sides") è LOD 300 o più. Il contrassegno lo imposti tu: BimCraft non lo calcola, e i tipi di partenza non ne hanno.

Il contrassegno compare accanto al nome del tipo nell'elenco tipi dello strumento Muro, nelle Properties di un muro e nell'elenco di [Cambia tipo](topic:wall-tools); il rapporto dopo un cambio dice se il livello è salito o sceso. Per vederlo nell'abaco **Walls by type** e nel suo CSV, spunta **Show each wall type's LOD in the wall schedule** in Settings › BimCraft › Walls: si aggiunge un'ultima colonna, LOD. È salvato nel file IFC con il tipo (nel set di proprietà `CadCraft_WallType` del tipo, come proprietà `LOD` e dentro il record del tipo), quindi c'è quando riapri il file. Per ora il contrassegno vale solo sui tipi di muro, non sui singoli elementi o su altri tipi di elemento.

## Muri generici per la fase di schizzo

L'elenco Type dello strumento Muro inizia con due muri **generici**: **Generic wall 200 mm (exterior)** e **Generic wall 100 mm (interior)**. Ciascuno è uno strato del materiale generico, contrassegnato LOD 200. Usali quando sai dove vanno i muri e non ancora di che cosa sono fatti.

Un muro il cui tipo è contrassegnato **LOD 100** o **LOD 200** viene disegnato in ogni pianta come **una sola fascia tratteggiata**, a ogni livello di dettaglio: senza strati, senza linee di strato. Vale per i muri generici e per ogni tipo tuo contrassegnato LOD 100 o 200. Il muro in sé è completo: ha il suo spessore, le sue porte e finestre, i suoi locali e le sue quantità.

Per svilupparlo, cambia il suo tipo (Edit › Walls › **Swap type**, oppure Type in Properties). Il muro non viene mai ridisegnato: lo stesso muro prende il nuovo tipo, e il rapporto dice cosa si è spostato. Un tipo contrassegnato LOD 300 o superiore viene disegnato con i suoi strati come prima.

Per disegnare ogni muro per i suoi strati indipendentemente dal contrassegno: Settings › BimCraft › Walls, togli la spunta da **Draw walls of an LOD 100 or LOD 200 type as one hatched band**.

Anche le porte e finestre di partenza sono tipi generici (una dimensione e un modo di apertura, non un prodotto). Con **Show each wall type's LOD in the wall schedule** attivo, gli abachi Doors e Windows mostrano LOD 200 per esse.

## Dai a un tipo i suoi dati di computo

Nell'editor del tipo di muro, **Takeoff data** raccoglie ciò che un computista deve sapere sul muro, una volta per il tipo: l'**unit** di cui è fatto (un mattone o un blocco: nome, lunghezza, altezza e larghezza), la **mortar** (nome e spessore del giunto) e una **rate** con il suo codice di valuta (tre lettere, come USD, EUR o ZAR) e a che cosa si riferisce: un metro quadrato o un piede quadrato di superficie netta di muro, un metro o un piede di lunghezza di muro, oppure a ciascun muro. Tutto è facoltativo.

È salvato con il tipo nel file. Ogni muro del tipo lo riporta: {{ui:Schedules}} › **Wall types: takeoff data** elenca l'unità, la malta, la tariffa e la tariffa per la quantità misurata, e il computo consegnato a TakeoffCraft porta queste informazioni sulla voce di quel tipo di muro. Cambialo sul tipo e ogni muro lo segue.

Tre altri campi servono a contare mattoni o blocchi e malta:

- **Waste on units, %** si aggiunge al numero di unità. Lascialo vuoto per usare il dato del metodo di misura del progetto, oppure nessuno se il metodo non ne ha. Inserisci 0 per non avere scarto qualunque cosa dica il metodo.
- **Extra mortar, %** è per i fori o le perforazioni che assorbono malta. Si aggiunge al volume di malta. Lascialo vuoto per nessuno.
- **Layers built of this unit**: spunta ogni strato che è una foglia di questo mattone o blocco. Un muro a cassa vuota ne ha due. Con nessuno spuntato, si contano gli strati del nucleo.

La tariffa può essere anche per unità da ordinare, per 1000 unità da ordinare o per m³ di malta. Dove l'unità ha una lunghezza e un'altezza, **Wall types: takeoff data** mostra le unità per m² (o ft²) di un paramento, le unità da ordinare e il volume di malta; le formule sono in [Mattoni, blocchi e malta](topic:plan-schedules-and-pdf#bricks-blocks-and-mortar). Un tipo ha una sola unità: due paramenti di unità diverse (un paramento esterno di mattoni e uno interno di blocchi) non si possono ancora contare su un solo tipo.

## Tieni fermo il nucleo

Nelle **Properties**, imposta la **Location line** di un muro su una faccia del nucleo o sulla linea di mezzeria del nucleo. Quando in seguito aggiungi o ispessisci una finitura, quella linea resta dov'è e il muro cresce attorno ad essa; i muri che la incontrano in un angolo la seguono, quindi gli angoli diritti restano chiusi.

## Materiali di progetto

{{ui:Material library…}} elenca i materiali del progetto: nome, categoria, lo spessore con cui parte uno strato, colore di visualizzazione, motivo di riempimento per i tagli e note. La libreria viene salvata nell'IFC con il progetto. Scegliere un materiale per uno strato dà a quello strato lo spessore predefinito del materiale, che puoi poi cambiare; modificare la libreria in seguito non ridimensiona mai i muri che hai già disegnato. Puoi anche creare un materiale dall'elenco dei materiali dello strato con {{ui:+ New material…}}.

## Quote di riferimento

Per una quota tra due punti qualsiasi (un bordo di porta, un pilastro, una linea di griglia), una catena, un angolo, una quota puntuale o un testo, vedi [Quote e note sulla pianta](topic:plan-dimensions).

{{ui:Annotate}} › {{ui:Reference dimension}}: scegli orizzontale, verticale o allineata, e un riferimento: la faccia esterna o interna della finitura, la faccia esterna o interna del nucleo, la linea di mezzeria del muro o la linea di mezzeria del nucleo. Scegli il primo muro, cambia il riferimento se vuoi, scegli il secondo, poi clicca dove va la linea di quota. Due riferimenti su un muro ne misurano lo spessore totale o quello del nucleo. {{ui:Reference dimensions…}} elenca le quote della vista, compreso ogni quota che ha perso un muro, con Properties, Rebind references e Delete.

### Quota l'intera pianta con regole

{{ui:Annotate}} › {{ui:Dimension the plan…}} quota l'esterno della pianta di piano che stai guardando: l'ingombro complessivo in ogni direzione, una fila di quote lungo ciascun bordo esterno (estremi dei muri, muri che incontrano il bordo, e porte e finestre in esso), con le file collocate libere dall'edificio. Spunta ciò che vuoi, leggi il conteggio, poi {{ui:Add the dimensions}}. Sono normali quote di riferimento, quindi seguono i muri quando si spostano e puoi selezionare, spostare o eliminare ciascuna; l'intero insieme è un passo di annullamento, e rieseguirlo non ne crea di doppie.

Quota solo l'esterno: le stanze all'interno dell'edificio, i muri curvi e i muri non squadrati rispetto alla pianta sono lasciati agli strumenti manuali, e le linee di griglia non sono muri, quindi le quote tra le griglie non vengono create qui. Il tuo assistente connesso può fare lo stesso con `plan_dimension`.

La quota è agganciata ai muri, non a un punto dello schermo: quando un muro si sposta o cambia il suo tipo, il valore segue. Se un muro viene eliminato, la quota dice che non è risolta e non mostra alcun numero, finché non la riagganci o annulli. La casella della lunghezza accetta anche coordinate di pianta come `10',12'` per una linea di quota in un punto esatto.

Le quote servono per i muri disegnati da BimCraft, nelle viste di pianta. Non ancora realizzate: quote nelle sezioni e nei prospetti, verso porte, finestre e altri componenti, e strati di composizione disegnati in pianta e in sezione; vedi [Cosa non è ancora realizzato](topic:not-built-yet).

## Vedi anche

[Disegna muri](topic:draw-walls), [Cambia un muro, una porta o una finestra](topic:change-a-wall-or-door), [Properties](topic:properties-panel).
