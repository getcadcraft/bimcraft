---
title: Tubi e canali
summary: Disegna tratte di tubi e canali nella pianta lungo la loro linea di mezzeria; i gomiti, i tee, i riduttori e le transizioni sono creati per te, le tratte appartengono a sistemi con bocche connesse nel file IFC, e compaiono in piante, abachi e computo.
keywords: canale flessibile, condotto flessibile, canale circolare, tipo di canale, tubo, tubi, tubazioni, canale, canali, condotte, hvac, mep, meccanico, gomito, tee, riduttore, transizione, raccordo, raccordi, valvola, valvole, valvola a saracinesca, valvola a sfera, valvola a globo, valvola di ritegno, colonna montante, pendenza, scarico, fognatura, sfiato, acqua fredda, acqua calda, acqua refrigerata, riscaldamento, gas, antincendio, aria di mandata, aria di ripresa, espulsione, sistema, sistemi, bocca, bocche, connettore, connettori, apparecchio sanitario, lavabo, lavello, WC, doccia, lavatoio, unità di apparecchio, uhc, dfu, dimensiona gli scarichi, dimensionamento degli scarichi, scarico principale, diramazione, ramal, coletor, portata d'aria, cfm, attrito, attrito uguale, dimensionamento, abaco, computo, nbr, nbr 5648, nbr 5688, nbr 8160, pvc soldável, esgoto, dn
from: a4f6edfb
---

## Cosa farai

Disegna tubi e canali di un edificio come disegni i muri: clicca sugli angoli della linea di mezzeria di una tratta all'altezza che imposti. BimCraft crea i raccordi, mette ogni parte nel suo sistema e la collega, così altri programmi leggono la tratta come un unico sistema connesso.

## Disegna un tubo

1. Attiva {{ui:Draw}}, apri {{ui:Build}} e scegli {{ui:Pipe}}.
2. Nella barra, scegli il **system** (acqua fredda, acqua calda, scarico fognario, gas…). Imposta un materiale usuale: rame per l'acqua, PVC per scarichi e sfiati, acciaio per riscaldamento, acqua refrigerata, gas e antincendio. Cambia **material**, **class** e **size** se ti servono. Dimensioni e spessori derivano da norme pubbliche: tubo d'acciaio ASME B36.10M, tubo di rame ASTM B88, PVC ASTM D1785 e PEX ASTM F876. I progetti brasiliani possono usare **PVC water pipe (NBR 5648)**, il PVC a saldatura a solvente per l'acqua fredda, e **PVC drain pipe (NBR 5688)**, serie normale o rinforzata, per scarichi e sfiati: le loro dimensioni sono indicate con DN (DN 25, DN 100). Una volta scelto uno di essi, scegliere un altro sistema mantiene i tubi brasiliani (tubo PVC da scarico per uno scarico fognario dopo il tubo PVC per l'acqua).
3. Imposta **At**: l'altezza dell'asse del tubo sopra il livello.
4. Clicca dove inizia il tubo, poi su ogni angolo. Fai doppio clic, oppure premi {{key:Enter}}, all'ultimo punto. {{key:Backspace}} riprende l'ultimo angolo; {{key:Esc}} annulla la tratta.

Il tubo si aggancia come fanno i muri, e alle altre tratte: inizia sull'estremità di un tubo per proseguire da esso, oppure termina sulla linea di un tubo per diramare. Una nuova tratta prende l'altezza del tubo a cui si aggancia.

Una tratta che inizia o termina su una bocca di un'apparecchiatura prende la sua dimensione e il suo sistema e resta fissata ad essa: vedi [MEP equipment with ports](topic:mep-equipment) e [Connect pipes and ducts to equipment](topic:mep-connections).

## Imposta lo standard idraulico del progetto

Il primo elenco nella barra del tubo è lo **standard idraulico** del modello: **US (IPC, inches)** oppure **Brazil (ABNT, DN)**. Viene salvato nel modello, quindi chiunque apra il file inizia le tratte allo stesso modo. Con **US**, una nuova tratta parte in rame (acqua) o PVC Schedule 40 (scarichi), in pollici, con la pendenza dell'International Plumbing Code. Con **Brazil**, l'acqua fredda parte come PVC soldável DN 25, gli scarichi fognari e meteorici e gli sfiati come PVC esgoto DN 100 con la pendenza della NBR 8160, e l'acqua calda in rame. Vale anche per una tratta iniziata su un connettore di un apparecchio sanitario o su una bocca di un'apparecchiatura. I tubi già disegnati mantengono il loro materiale e le loro tabelle; l'elenco dei materiali resta aperto, quindi puoi ancora disegnare una tratta brasiliana in un modello statunitense di proposito. Un file senza scelta si comporta come prima: una nuova tratta segue il materiale in uso.

## Disegna un canale

1. Scegli {{ui:Duct}}. Scegli il sistema (mandata, ripresa, espulsione o aria esterna) e la forma: circolare, rettangolare o ovale piatto.
2. Digita la larghezza e l'altezza (la larghezza di un canale circolare è il diametro), e **At** per l'altezza dell'asse.
3. Per dimensionarlo a partire dalla portata, digita la **Airflow** e il tasso di **Friction** e clicca su {{ui:Size it}}. Il canale viene dimensionato con attrito uguale, il metodo del capitolo sui canali dell'ASHRAE Handbook, e arrotondato al formato commerciale superiore, così l'attrito risulta pari o inferiore al tasso che hai digitato. Senza un tasso digitato usa 0,08 pollici d'acqua per 100 piedi (0,8 Pa/m). Un canale rettangolare mantiene l'altezza che hai digitato e ottiene una larghezza; BimCraft lo dice quando i suoi lati superano il rapporto 4 a 1.
4. Clicca sugli angoli come per un tubo.

## Canale flessibile

Nella barra dello strumento Duct, l'elenco Shape ora ha **Flexible round** accanto a Round, Rectangular e Flat oval. Scegilo, digita il diametro e clicca sulla tratta come per ogni canale; una tratta che inizia sul collo di un diffusore o di una griglia prende la dimensione del collo e resta flessibile quando il collo è circolare. Le curve sono raccordi morbidi di raggio pari a un diametro, non gomiti rigidi, e il corpo è disegnato più chiaro di un canale rigido così li distingui in 3D. Il canale flessibile ha una propria scabrezza (3 mm, completamente esteso) nei calcoli di perdita di carico e in Size it, quindi perde più pressione della stessa dimensione in lamiera. È elencato come Flexible nell'abaco dei canali con la sua lunghezza, e l'elenco di taglio dei canali conta ogni tratta come una lunghezza invece che come pezzi da 1,5 m. Nel file IFC è un IfcDuctSegment di tipo FLEXIBLESEGMENT.

## Apparecchi sanitari

{{ui:Build}} › {{ui:Place family}} offre cinque apparecchi da cui partire, ciascuno con uno scarico e un connettore di acqua fredda: un **Water closet**, un **Lavatory**, un **Kitchen sink**, un **Shower tray** e un **Laundry tub**. La loro parte anteriore è rivolta verso di te mentre li posizioni e il loro retro va contro il muro. I loro scarichi sono al diametro più piccolo dello scarico dell'apparecchio della NBR 8160 (DN 100 per il WC, DN 50 per il lavello da cucina, DN 40 per gli altri); l'acqua è DN 20. Cambia le loro dimensioni, o modificali, come una qualsiasi famiglia: vedi [Families and their sizes](topic:families).

Una famiglia indica quale apparecchio è sotto **Plumbing fixture** nella scheda **Connectors** dell'editor di famiglie. Il suo scarico viene allora contato in unità di apparecchio: 6 UHC per un WC, 1 per un lavabo, 3 per un lavello da cucina o un lavatoio, 2 per una doccia (NBR 8160), oppure le unità di scarico dell'IPC Table 709.1.

## Da un connettore di apparecchio

Gli elementi posati da una famiglia con connettori (lo scarico e il rubinetto di un lavabo, il collo di un terminale d'aria: vedi [Edit a family](topic:family-editor)) mostrano i loro connettori liberi come punti mentre {{ui:Pipe}} o {{ui:Duct}} è attivo, e il puntatore vi si aggancia.

- **Inizia su un connettore**: la tratta prende il suo sistema e la sua dimensione (il tubo del materiale della barra al pari o appena sopra la dimensione del connettore; un canale circolare del suo diametro). Quando il connettore è rivolto verso il basso o verso l'alto, come uno scarico sotto un lavabo, la tratta va prima dritta in giù o in su fino all'altezza di **At**, poi prosegue con i tuoi clic.
- **Termina su un connettore**: la tratta scende o sale fino ad esso e termina lì.

La tratta è collegata all'elemento nel file IFC, quindi altri programmi vedono l'apparecchio come parte del suo sistema. Un elemento posato in seguito con un connettore sull'estremità di una tratta è collegato anch'esso. Una tratta spostata via da un connettore non vi è più collegata.

## I raccordi, creati per te

| Dove | Cosa crea BimCraft |
|---|---|
| Una tratta gira | Un gomito. Tubo d'acciaio al raggio lungo di ASME B16.9 (1,5 × la dimensione), altro tubo a un diametro esterno, canale circolare a 1,5 diametri, canale rettangolare sul lato che sta nella curva: la sua larghezza per una curva in pianta, la sua altezza per una curva verso l'alto o il basso, la sua larghezza di nuovo quando una colonna montante gira attraverso il suo lato largo |
| Una tratta termina sulla linea di un'altra tratta, oppure al suo interno | Un tee; l'altra tratta viene spezzata lì. Una diramazione di scarico che il routing automatico ha contrassegnato come **wye** e che arriva inclinata nel verso del flusso, a 60 gradi o meno dallo scarico, riceve invece un corpo a Y più lungo. Un'estremità che si avvicina solo a una tratta (accanto o sotto di essa) non si unisce ad essa |
| Due tratte si incontrano testa a testa con dimensioni diverse | Un riduttore (tubi) oppure una transizione (canali); il tratto dritto si accorcia della sua lunghezza. In un angolo: un gomito della prima dimensione, poi il riduttore sulla tratta in cui gira |
| Due tratte della stessa dimensione si incontrano testa a testa con un angolo | Un gomito |

Quando cambi, sposti o elimini una tratta, ogni raccordo su quel livello viene rifatto. Se una gamba è troppo corta per i raccordi alle sue estremità, BimCraft lo dice e non cambia nulla. Il messaggio indica la gamba, i raccordi (tee, gomiti, riduttori, valvole) e quanto spazio richiedono, e la pianta contrassegna in rosso la gamba e ciascuno di quei raccordi: sposta un angolo o un tee più lontano.

:::note
I raccordi e le valvole sono generici: disegnati a partire dalla dimensione del tubo o del canale, non da un catalogo di un costruttore. Raccordi a manicotto, a pressione e scanalati, corpi delle valvole e apparecchiature hanno dimensioni proprie dei costruttori; verificali con il tuo fornitore prima di ordinare.
:::

## Colonne montanti

Mentre disegni, digita una nuova altezza in **At** e premi {{key:Enter}}: la tratta sale o scende dritta all'ultimo angolo, con un gomito a ciascuna estremità. Una colonna può salire fino al livello superiore. Ogni livello mostra le parti di una tratta che il suo intervallo di vista raggiunge, con **UP** o **DN** sulla colonna.

## Scarichi e loro pendenza

Gli scarichi fognari e meteorici partono dalla pendenza minima che l'International Plumbing Code consente per la loro dimensione: 1/4 di pollice per piede fino a 2-1/2 pollici, 1/8 di pollice per piede da 3 a 6 pollici, 1/16 di pollice per piede da 8 pollici. Il tubo PVC da scarico brasiliano parte dalla pendenza della NBR 8160: 2 % fino a DN 75, 1 % da DN 100. Digita un'altra pendenza nella barra o in Properties: `1/4"/ft`, `2 %` oppure `1:50`. La tratta scende dal suo primo punto, quindi disegna gli scarichi nel verso in cui scorrono. La pianta mostra la caduta e una freccia. Properties avvisa quando uno scarico è più piatto del minimo del codice.

## Dimensiona gli scarichi per unità di apparecchio

Scegli uno scarico fognario: **Fixture units** in Properties dice quante ne trasporta e la dimensione più piccola di cui ha bisogno. Conta ogni apparecchio sanitario il cui connettore di scarico è sulla tratta, e conta anche ogni scarico che vi confluisce: disegna gli scarichi nel verso in cui scorrono, ciascuno terminante sullo scarico in cui confluisce.

- Gli scarichi in tubo PVC brasiliano contano **UHC** e seguono la NBR 8160; gli altri contano **DFU** e seguono l'International Plumbing Code.
- **Drain**: un **Branch** viene dimensionato dalla tabella del codice per le diramazioni degli apparecchi; uno **Building drain** dalla sua tabella per pendenza, quindi conta la sua **Slope**.
- Uno scarico non è mai più piccolo degli scarichi degli apparecchi che serve (un WC richiede DN 100, cioè 3 pollici), né di uno scarico che vi confluisce. Con la NBR 8160 uno scarico principale è di almeno DN 100.

{{ui:Size the drains}} rende la misura necessaria ogni scarico fognario del modello che è troppo piccolo per le sue unità di apparecchio, come un unico passo che puoi annullare. Uno scarico disegnato più grande del necessario viene lasciato com'è. Quando uno scarico porta più di quanto possa portare la dimensione più grande del suo tubo alla sua pendenza, BimCraft lo dice: dagli una pendenza maggiore o un altro tubo.

:::note
Le tabelle sono quelle degli scarichi orizzontali. Colonne di scarico, sfiati e scarichi meteorici non vengono dimensionati qui: verificali, insieme a tutto il progetto, con il codice che si applica al progetto.
:::

## Valvole

1. Scegli {{ui:Valve}} e il tipo: a saracinesca, a sfera, a globo o di ritegno.
2. Clicca su un tubo dove va. Il tubo viene tagliato attorno ad essa e la valvola è collegata a entrambi i lati.

Le Properties della tratta elencano le sue valvole, ciascuna con {{ui:Remove}}.

Altri tipi di valvola, un filtro a rete, serrande sui canali, le tue specifiche di tubi e le famiglie di costruttori: vedi [Pipe specs, valves, dampers and manufacturers' families](topic:pipe-specs).

## Cambia una tratta

Seleziona una parte qualsiasi di una tratta, nella pianta o nella vista 3D. In Properties:

- **System**, **Material**, **Class** e **Size** (tubi), oppure **Shape**, **Width**, **Height** (canali).
- **Height above the level** sposta tutta la tratta su o giù.
- **Insulation**: il suo spessore, mantenuto per il controllo delle distanze e l'elenco delle aperture (non viene disegnato nulla): vedi [Check pipes and ducts against the structure](topic:mep-against-structure).
- Tubo d'acciaio: **Cut into spools**: vedi [Steel pipe spools and spool sheets](topic:pipe-spools).
- **Slope** (tubi).
- **Flow** con {{ui:Size it}}: per l'acqua, la dimensione più piccola che mantiene l'acqua a 8 ft/s (2,4 m/s), oppure 5 ft/s (1,5 m/s) per l'acqua calda; a 3 m/s per il tubo PVC brasiliano dell'acqua (NBR 5626). Per i canali, la velocità e il tasso di attrito del canale come disegnato. Gli scarichi fognari vengono invece dimensionati dalle loro unità di apparecchio: vedi **Size the drains by fixture units** più sotto.

Ogni modifica è un passo di {{ui:Undo}}. {{key:Delete}} rimuove l'intera tratta.

## Piante

- I tubi più piccoli di 150 mm (circa 6 pollici) sono disegnati come una linea sulla loro linea di mezzeria; quelli più grandi e tutti i canali come due linee alla loro larghezza.
- Ogni sistema ha il proprio colore; il PDF della pianta li stampa in nero.
- Ogni tratta è etichettata con la sua dimensione e il suo sistema (per esempio `2" CW` oppure `16×10 SA`).
- L'intervallo di vista di una pianta decide quali tratte mostra, e {{ui:Shown in this plan}} può escludere **Pipes** o **Ducts**: vedi [Views, view ranges and your own sheets](topic:views-and-sheets).

## Abachi e computo

Il pannello {{ui:Schedules}} aggiunge **Pipes** (per sistema, materiale e dimensione, con le loro lunghezze), **Ducts** (per sistema, forma e dimensione, con lunghezze e superficie esterna) e **Fittings and valves** (per tipo e dimensione, contati). Clicca su una riga per selezionare ciò che elenca; {{ui:Download CSV}} la scarica.

{{ui:Takeoff}} porta le tratte in TakeoffCraft: tubi e canali per dimensione come tratte disegnate in pianta (gli scarichi in pendenza misurati lungo la loro pendenza), raccordi e valvole contati dove si trovano: vedi [Send the model's quantities to TakeoffCraft](topic:takeoff). Le colonne montanti sono escluse da quel foglio, perché una pianta non può misurarle; l'abaco Pipes ne ha la lunghezza.

## Nel file IFC

Ogni tratta è un assieme che contiene le sue parti: segmenti di tubo e di canale, raccordi e valvole, ciascuno con il suo tipo, materiale, un colore per il suo sistema e le sue bocche. Le bocche che si toccano sono collegate, e ogni parte appartiene al suo sistema di distribuzione (i file IFC2X3 ricevono lo stesso come segmenti di flusso, raccordi e controllori in un sistema). Gli altri programmi che leggono i sistemi IFC vedono una tratta connessa per sistema. La definizione propria della tratta viene conservata con essa, così BimCraft la ricrea nello stesso modo quando la modifichi.
