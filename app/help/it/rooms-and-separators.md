---
title: Locali e separatori di locali
summary: Scegli un locale per dargli nome e numero e leggerne superficie, perimetro e volume. Disegna un separatore di locale dove due locali si incontrano senza una parete tra loro.
keywords: confine dello spazio, IfcRelSpaceBoundary, altezza del locale, altezza del soffitto, volume del locale, locale, locali, separatore di locale, linea di separazione, spazio, IfcSpace, nome, numero, superficie, perimetro, volume, open space, dividere un locale, cucina e soggiorno, non chiuso
from: 41febf9d
---

## Cosa farai

Dai nome ai locali che formano le pareti, e dividi in due un locale aperto senza una parete.

## Dove si trovano gli strumenti

- Layout a nastro: {{ui:Architecture}} › **Room & Area** › {{ui:Room}} e {{ui:Room Separator}}.
- Layout classico: la barra Draw › menu {{ui:Rooms}}.
- Qualsiasi stile di menu: i comandi si chiamano Room e Room Separator; la palette dei comandi li trova.

## Passi

1. Disegna le pareti. Ogni anello chiuso di pareti è già un locale: BimCraft lo crea, lo numera e gli assegna la sua superficie man mano che disegni.
2. Scegli {{ui:Room}}. Passa sulla pianta: il locale sotto il puntatore si illumina con superficie, perimetro e volume.
3. Per dare nomi ai locali in fretta, digita prima nella riga un {{ui:Name}} e un {{ui:Number}}, poi clicca nel locale. Il numero aumenta di uno per il locale successivo (101, 102; A-09, A-10).
4. Oppure clicca semplicemente su un locale: viene selezionato, e Properties ne mostra nome, numero, superficie, perimetro, volume ed etichetta.
5. Per dividere un locale aperto, scegli {{ui:Room Separator}} e clicca su due punti: da parete a parete, oppure da parete a un altro separatore. Continua a cliccare per una catena; Invio, Esc o un doppio clic la chiudono.

## Cosa fa un separatore

- Delimita i locali come una parete senza spessore. Le superfici dei due locali sommate danno esattamente il locale di partenza.
- Il locale che contiene il centro del vecchio locale conserva il suo nome e il suo numero. L'altro è nuovo.
- Un separatore che si ferma in mezzo allo spazio, senza toccare nulla a un'estremità, non divide nulla. Prolungalo e lo farà.
- La parte di un separatore che sta dentro una parete viene ignorata, così puoi agganciarti alle linee di mezzeria dei muri.
- Seleziona un separatore e premi Delete per rimuoverlo: i due locali tornano uno solo. Annulla lo rimette.

## Se non c'è un locale dove clicchi

La riga di stato lo dice: le pareti non si chiudono in quel punto. Chiudi il varco, oppure disegna un separatore attraverso di esso. Nulla viene rifiutato; semplicemente non c'è ancora un locale chiuso.

## Nel file IFC

Un locale è un IfcSpace con il suo numero (Name), il suo nome (LongName) e Qto_SpaceBaseQuantities: NetFloorArea, NetPerimeter, Height, FinishCeilingHeight, NetVolume. La sua altezza è quella del soffitto disegnato al suo interno ({{ui:Build}} › {{ui:Ceiling}}) quando è più bassa del livello, altrimenti l'altezza fino al livello superiore; il volume è la superficie per quell'altezza. Cambia o elimina il soffitto e il locale segue.

Ogni locale è collegato a ciò che lo delimita con confini di spazio (IfcRelSpaceBoundary, denominati 1stLevel): uno per ogni parete lungo cui corre (marcato EXTERNAL per una parete sull'esterno dell'edificio, INTERNAL per una all'interno), e uno ciascuno per il suo pavimento e il suo soffitto quando sono disegnati. Ognuno porta la faccia come geometria: la faccia della parete fino all'altezza del locale, il pavimento e il soffitto come contorno del locale. Gli strumenti di superficie ed energia li leggono. Un modello salvato con una versione precedente di BimCraft li riceve la volta successiva in cui cambia qualcosa su quel livello.

Un separatore di locale è un IfcVirtualElement, l'entità che IFC usa per un confine non costruito. Ha una linea e nessun corpo, quindi un altro programma non legge alcun muro e non conta nulla per esso.

## Non ancora realizzato

- Separatori curvi.
- Un locale che segue un soffitto inclinato: il volume è superficie per una sola altezza.
- Confini di spazio per i separatori di locali (VIRTUAL), e confini di secondo livello (facce di parete con le porte e le finestre ritagliate, divise dove cambia l'altro lato).

Vedi anche [Etichette di locali e di aree](topic:room-and-area-tags), [Aree e confini di area](topic:areas-and-area-boundaries).
