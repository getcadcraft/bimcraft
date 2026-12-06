---
title: Solai di qualsiasi forma, parti rialzate e ribassate, aperture e rampe
summary: Disegna un solaio o una soletta dal suo contorno (un balcone, uno sbalzo, un pianerottolo, una copertura piana), pratica aperture e disegna rampe con i loro pianerottoli.
keywords: solaio rialzato, solaio ribassato, ribassato, area ribassata, pedana, podio, gradino in discesa, area rialzata, vano scala, apertura della rampa, altezza libera, rampa curva, rampa a spirale, rampa elicoidale, rampa attorno a una cupola, solaio, soletta, copertura piana, soletta di copertura, contorno, balcone, sbalzo, pianerottolo, terrazza, apertura nel solaio, foro, cavedio, vuoto, rampa, pendenza, rampa accessibile, rampa per sedie a rotelle, 1:12, IfcRamp, IfcSlab
from: 5d1745d3
---

## Cosa farai

Crei solai che non seguono i locali, come un balcone oltre i muri, e disegni rampe tra i livelli.

## Disegna un solaio dal suo contorno

1. Attiva {{ui:Draw}}, scegli il livello, poi {{ui:Build}} › {{ui:Floor by outline}}.
2. Nella riga sotto gli strumenti, scegli il tipo (soletta in calcestruzzo o solaio in legno), il suo uso (solaio, pianerottolo o copertura piana), il suo spessore e dove sta la sua parte superiore rispetto al livello (0 = a filo del pavimento del livello; un valore negativo la abbassa).
3. Clicca sugli angoli. Lo strumento si aggancia a muri, linee di griglia e ai loro incroci; tieni premuto {{key:Shift}} per mantenere un lato squadrato. La lunghezza di ogni lato e la superficie compaiono mentre procedi. {{key:Backspace}} riprende l'ultimo angolo.
4. Clicca di nuovo sul primo angolo, fai doppio clic oppure premi {{key:Enter}} per finire.

## Alza o abbassa una parte di solaio

Disegna una pedana rialzata o un'area ribassata su un solaio che hai già, sia che sia stato fatto con {{ui:Floor}} sia disegnato dal suo contorno.

1. Nel gruppo Draw scegli {{ui:Floor}} e imposta la prima casella su **Raised or sunk area**. (La stessa scelta è in **Floor by outline** come uso, e un solaio per contorno selezionato ha un pulsante **Draw one on this floor** in {{ui:Properties}}.)
2. Scegli **Sunk** oppure **Raised** e digita **By** di quanto. Lascia vuoto lo spessore per renderlo spesso quanto il solaio sotto.
3. Clicca sugli angoli dentro il solaio e termina come per un solaio. L'intero contorno deve stare su un solo solaio; può toccare il bordo di quel solaio.

Il solaio attorno viene tagliato sul contorno. L'area è un oggetto proprio: cliccaci sopra per cambiare **Sunk/Raised**, **By**, il suo spessore, il materiale e **Edge face thickness**. Spostala, oppure trascina le sue maniglie, e il taglio segue; eliminala e il solaio torna intero. Quando cambia l'altezza del solaio, l'area mantiene il suo gradino. Le sue **facce di bordo** sono le facce verticali tra i due solai: i fianchi di una pedana, o i fianchi di un'area ribassata. Un'area può essere disegnata dentro un'altra area. 12 pollici è il valore iniziale per **By**: è nostro, non tratto da una norma.

**Guard the edge** nelle sue {{ui:Properties}} aggiunge un parapetto o un muretto mezzo alto tutt'intorno all'area, come elemento ordinario proprio che puoi poi modificare. Non segue l'area in seguito, gira tutt'intorno (eliminalo o ridisegnalo dove deve esserci un passaggio), e qui non si dice se un parapetto sia necessario o sufficiente. Se un'area viene trascinata solo in parte fuori dal suo solaio, viene tagliata solo la parte sul solaio. Se il solaio su cui era disegnata viene eliminato, l'area resta come un solaio a sé.

## Pratica un'apertura

Clicca sul solaio (nella vista 3D, oppure sul suo contorno nella pianta), poi in {{ui:Properties}} clicca su {{ui:Add an opening}} e clicca sugli angoli dell'apertura dentro il solaio, terminando come sopra. Le {{ui:Properties}} del solaio elencano le sue aperture, ciascuna con {{ui:Delete}}, e la sua superficie senza di esse.

## Rimodella un solaio

Clicca su un solaio nella pianta (con {{ui:Select}} attivo). Compare una maniglia quadrata a ogni angolo e una maniglia tonda al centro di ogni lato lungo.

- **Sposta un angolo:** trascina la sua maniglia quadrata. I due lati che si incontrano lì seguono. Si aggancia come fa lo strumento Wall; tieni premuto {{key:Shift}} per gli angoli retti. Le lunghezze dei due lati e la superficie compaiono mentre trascini. Digita una lunghezza e premi {{key:Enter}} per impostare il lato che viene allungato (misurato dall'angolo precedente; tieni premuto {{key:Alt}} per misurare dal successivo).
- **Sposta un lato:** trascina la sua maniglia tonda. Tutto il lato si sposta parallelamente a sé stesso e i lati accanto si allungano, che è il modo di rendere un rettangolo più largo. Digita una distanza e premi {{key:Enter}} per uno spostamento esatto.
- **Aggiungi un angolo:** tieni premuto {{key:Ctrl}} (oppure {{key:Alt}}) e trascina la maniglia tonda di un lato: lì compare un nuovo angolo che segue il puntatore. Un clic con {{key:Ctrl}} senza muovere aggiunge l'angolo e lo lascia dov'è.
- **Rimuovi un angolo:** trascinalo sull'angolo accanto, oppure clicca sulla sua maniglia quadrata (si riempie) e premi {{key:Delete}}. Un solaio mantiene sempre almeno tre angoli.
- {{key:Esc}} annulla un trascinamento. Ogni trascinamento è un passo: {{key:Mod+Z}} lo annulla.

Una modifica che farebbe incrociare il contorno con se stesso, lascerebbe un'apertura fuori dal solaio o ridurrebbe il solaio sotto 0,1 m² (circa 1 piede quadrato) viene rifiutata con un messaggio, e il contorno torna indietro. Le aperture restano dove sono. Lo spessore, il tipo, l'uso, il livello e **Top above the level** non cambiano; il corpo, il simbolo di pianta, la superficie negli abachi, i locali che delimita e ciò che segue il solaio vengono aggiornati come dopo ogni altra modifica.

Il contorno di un solaio disegnato è fatto di lati dritti, quindi non ci sono spigoli curvi da modificare. Un solaio con molti lati corti (i solai circolari del generatore Dome ne hanno 48) è più facile da gestire dopo **Simplify the outline** in {{ui:Properties}}: digita una tolleranza e premi {{ui:Simplify}}. Gli angoli che stanno entro quella distanza dal nuovo contorno vengono eliminati; non cambia nulla finché non premi il pulsante, e valgono gli stessi rifiuti. {{ui:Properties}} mostra anche il numero di angoli.

## Disegna una rampa

1. Attiva {{ui:Draw}} e scegli {{ui:Ramp}} (nel menu **Stairs and ramps** del gruppo Draw). Imposta la sua larghezza, e se va **to the level above** oppure **up a rise** che digiti.
2. Scegli come è impostata: **by slope** (1:12 all'inizio; la rampa è lunga quanto serve la salita) oppure **by length** (il tuo secondo clic imposta la lunghezza, e la pendenza segue).
3. Clicca sul piede della rampa (il centro del suo bordo inferiore), poi clicca nel verso di salita. L'anteprima mostra la sua lunghezza, le sue rampe e la sua pendenza.

Una salita superiore a 30 pollici (760 mm) viene divisa in rampe con un pianerottolo di 5 piedi (1525 mm) tra di esse. Sono valori di pianificazione comuni, non il tuo codice: verifica le regole dove costruisci. Una rampa più ripida di 1:12 viene segnalata nelle sue {{ui:Properties}}.

## Disegna una rampa curva

1. Scegli {{ui:Ramp}} nel menu **Stairs and ramps** del gruppo Draw e imposta **Shape** su **Curved**. Compare una casella **Way round** (**Where I click**, **Counter-clockwise** o **Clockwise**). **Top**, **Rise** e **W** (larghezza) funzionano come per una rampa dritta.
2. Scegli come è impostata: **Slope** (1:12 all'inizio; la rampa si avvolge quanto serve la salita) oppure **Angle swept** (l'angolo tra il tuo secondo e terzo clic, pianerottoli compresi; la pendenza segue).
3. Clicca sul centro della curva, poi sul piede della rampa: la sua distanza dal centro è il raggio della linea di mezzeria, e la linea dal centro attraverso il piede è dove inizia la rampa. Poi clicca nel verso di avvolgimento. Per pendenza, quel clic sceglie solo orario o antiorario; per angolo imposta anche di quanto si avvolge la rampa.

La pendenza è misurata sulla linea di mezzeria. Il bordo interno è più ripido (la pendenza centrale per il raggio interno diviso il raggio) e quello esterno più piatto: l'anteprima, la pianta e {{ui:Properties}} mostrano la pendenza al bordo interno, e compare una nota quando è più ripida di 1:12, un valore di pianificazione comune, non il tuo codice. Un raggio così piccolo che il bordo interno sarebbe più ripido di 1:4, oppure un raggio interno pari o inferiore a zero, viene rifiutato con un messaggio. Una salita superiore a 30 pollici (760 mm) viene divisa in rampe, con un pianerottolo lungo 5 piedi (1525 mm), misurato lungo la linea di mezzeria, tra di esse. Una rampa curva può avvolgersi fino a quattro volte.

In {{ui:Properties}} una rampa curva ha **Radius**, **Way round**, **Slope** oppure **Angle swept**, e mostra la pendenza al suo bordo interno; cambiarne una la ridisegna. Nel file IFC è un IfcRamp (rampa a spirale) fatto di IfcRampFlight (a spirale) e di solette di pianerottolo.

## Il taglio nel solaio sopra

Tu disegni la rampa; l'apertura sopra di essa viene calcolata per te. Con **Cut the floor above** spuntato (lo è, per una rampa che disegni), ogni solaio di un livello più alto viene tagliato sulla parte della rampa in cui lo spazio tra la rampa e l'intradosso del solaio è inferiore all'**Headroom** che digiti. Funziona sui solai fatti con {{ui:Floor}} e sui solai disegnati dal loro contorno, disegnati prima o dopo la rampa. Se cambi la rampa, la sua altezza libera o i solai, il taglio segue; se togli la spunta o elimini la rampa, i solai tornano interi. La pianta del livello superiore mostra il taglio tratteggiato. La altezza libera iniziale di 7 piedi è una cifra nostra, non tratta da una norma.

Cosa non fa: i solai sul livello della rampa stessa (una pedana a cui la rampa sale) e le coperture piane non vengono mai tagliati; il taglio è della larghezza della rampa, senza margine extra; muri, soffitti e travi che sono di intralcio non vengono tagliati né segnalati; e la superficie netta del solaio negli abachi non viene ridotta da un'apertura per scala o rampa. Una rampa fatta prima di questa versione, o fatta da un add-on, non taglia nulla finché non spunti la casella.

## Cosa dovresti vedere

- Ogni solaio, apertura e rampa è un passo: {{key:Mod+Z}} lo annulla.
- Nella pianta, il contorno di un solaio disegnato (un'apertura è disegnata barrata), e il contorno di una rampa, le sue rampe, i pianerottoli e una freccia verso l'alto con la sua pendenza.
- Properties per un solaio disegnato (tipo, uso, spessore, sommità, superficie, angoli, semplifica, aperture); maniglie su un solaio selezionato e per una rampa (larghezza, sommità, salita, pendenza o lunghezza; una rampa curva aggiunge raggio, verso di avvolgimento e la pendenza al bordo interno); {{key:Delete}} rimuove entrambi.
- Una rampa verso il livello superiore, dritta o curva, segue quel livello quando cambia la sua altezza.
- Nel file IFC: un solaio disegnato è una soletta (IfcSlab, un solaio, un pianerottolo o, con l'uso **Flat roof**, una copertura: PredefinedType ROOF, chiamata "Flat roof", contrassegnata come esterna) con le sue aperture ritagliate (IfcOpeningElement); una rampa è un IfcRamp fatto di rampe inclinate (IfcRampFlight) e solette di pianerottolo, con la sua pendenza e la sua larghezza.

:::note
I solai disegnati in questo modo restano dove li hai disegnati. I solai fatti con {{ui:Floor}} seguono i locali quando i muri si spostano: vedi [Rooms, floors, ceilings and roofs](topic:floors-and-roofs).
:::
