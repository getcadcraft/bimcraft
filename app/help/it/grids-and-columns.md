---
title: Griglie e pilastri
summary: Traccia linee di griglia con cerchietti numerati e con lettere, per passo o una alla volta, disegna muri e pilastri lungo di esse, e vedile in pianta, prospetti e sezioni.
keywords: griglia, griglie, linea di griglia, griglia dei pilastri, asse, assi, cerchietto, linea di griglia, griglia strutturale, 1 2 3, A B C, pilastro, colonna, montante, palo, snap, IfcGrid, IfcColumn
from: 23d81fc1
---

## Cosa farai

Imposta un edificio su una griglia, poi disegna muri e posiziona pilastri lungo le sue linee.

## Posiziona una griglia intera

1. Attiva {{ui:Draw}}, poi scegli {{ui:Build}} › {{ui:Grid}}.
2. Clicca su {{ui:Place a grid…}}. Indica quante **numbered lines** (1, 2, 3…) e quante **lettered lines** (A, B, C…) vuoi e a quale distanza. Digita un passo, oppure più passi separati da virgole per campate disuguali (per esempio `20', 24', 20'`). {{ui:Past the last lines}} è di quanto ogni linea va oltre le linee esterne dell'altro tipo, e {{ui:Turned (degrees)}} ruota l'intera griglia.
3. Clicca su {{ui:Place it}}, poi clicca dove va il primo incrocio (1 / A). L'anteprima segue il puntatore.

Le linee numerate salgono nella pianta e sono distribuite in orizzontale; le linee con lettere corrono in orizzontale e sono distribuite in verticale. Le lettere saltano I e O, come nei disegni, così non si confondono con 1 e 0.

## Disegna le linee di griglia una alla volta

Con {{ui:Grid}} attivo, clicca dove inizia una linea e dove finisce. Riceve l'etichetta successiva tra quelle delle linee lungo cui corre (dopo 3 viene 4; dopo B viene C). Premi {{key:Esc}} per fermarti.

## Cambia una linea di griglia

Con {{ui:Grid}} attivo, clicca su una linea per selezionarla. Digita una nuova {{ui:Label}} e premi {{key:Enter}}, oppure clicca su {{ui:Delete this line}} (o premi {{key:Delete}}). {{ui:Bubbles}} mette i cerchietti a entrambe le estremità, all'inizio o alla fine di ogni linea, oppure da nessuna parte. Ogni modifica è un passo: {{key:Mod+Z}} la annulla.

## Scegli, sposta ed elimina linee di griglia nella pianta

Non ti serve lo strumento {{ui:Grid}} per questo. Con {{ui:Select}} attivo, clicca su una linea di griglia per selezionarla (una linea di un altro programma non si può selezionare). Tieni premuto {{key:Shift}} e trascina un riquadro per sceglierne più: da sinistra a destra prende le linee e i muri completamente contenuti, da destra a sinistra prende tutto ciò che il riquadro tocca. Per trascinare un riquadro senza {{key:Shift}}, come in altri programmi CAD, imposta {{ui:Settings}} › {{ui:BimCraft}} › {{ui:Drag on empty space in the plan}} su {{ui:Selects (window or crossing)}}; poi sposti la vista con il pulsante centrale o destro, oppure tenendo premuto {{key:Space}} e trascinando.

Per allineare la linea di griglia successiva alle estremità della prima, attiva {{ui:Tracking}} (il pulsante a bersaglio nella barra della pianta, oppure {{key:F11}} sopra la pianta), appoggia il puntatore su un'estremità della prima linea finché compare una piccola croce, poi muoviti: una linea punteggiata passa per quell'estremità e il puntatore vi si aggancia.

- **Spostala:** trascina la maniglia centrale e la linea scorre squadrata rispetto a sé stessa, oppure trascina una maniglia di estremità per allungarla o accorciarla. I muri vincolati alla linea (vedi [Wall tools](topic:wall-tools)) si spostano con essa. Mentre una linea è selezionata, le quote mostrano la sua distanza dalla linea su ciascun lato: cliccane una, digita l'interasse che vuoi (per esempio `2500` o `8'-3"`) e premi {{key:Enter}}. Quella linea si sposta squadrata rispetto a sé stessa, le altre restano, e i muri vincolati ad essa la seguono. {{key:Esc}} lascia la cifra com'era. È un passo di annullamento. Lo strumento {{ui:Move}} sposta anche le linee scelte, e con {{key:C}} (Copia) ne crea una nuova con l'etichetta successiva.
- **Cambiala in {{ui:Properties}}:** l'etichetta, la distanza dal vicino, uno spostamento squadrato sulla linea e la sua lunghezza.
- **Eliminala:** premi {{key:Delete}}, oppure usa {{ui:Edit}} › {{ui:Delete}}. Ogni modifica è un passo: {{key:Mod+Z}} la annulla.
- Le estremità delle linee di griglia possono essere agganciate, e gli strumenti di disegno possono tracciare da esse (il pulsante Tracking nella barra del modello).

## Disegna lungo la griglia

Lo strumento {{ui:Wall}}, lo strumento {{ui:Column}} e gli altri strumenti di disegno si agganciano alle linee di griglia e ai loro incroci (il segno di aggancio è un piccolo cerchio con una croce).

**Pilastri:** scegli {{ui:Build}} › {{ui:Column}}, scegli la forma (rettangolare, tonda o **steel section**), la dimensione, e se il pilastro va **to the level above** o a un'altezza fissa, poi clicca. Per un profilo in acciaio scegli la famiglia (W, HSS, IPE, HEA, HEB, UB, UC e gli altri del catalogo dei profili) e poi la dimensione; per un pilastro rettangolare o tondo scegli calcestruzzo o legno. {{ui:Base}} è dove il pilastro inizia, misurato dal suo livello: digita `-300` per farlo iniziare 300 mm sotto il pavimento, su un plinto (vedi [Pad footings, pile caps and piles](topic:footings-and-piles)). {{ui:At every grid crossing}} posiziona un pilastro in ogni incrocio che ancora non ne ha. Clicca su un pilastro per cambiarne forma, profilo, materiale, dimensione, altezza, {{ui:Base offset}} o {{ui:Top offset}} in {{ui:Properties}}; {{key:Delete}} lo rimuove. Le travi tra i pilastri si disegnano con {{ui:Build}} › {{ui:Beam}} (vedi [Beams](topic:beams)). I pilastri che salgono fino al livello superiore lo seguono quando cambia la sua altezza.

## Cosa dovresti vedere

- La griglia nella pianta di ogni livello, con un cerchietto e la sua etichetta alle estremità di ogni linea.
- Linee di griglia nel set di tavole: nelle piante, e nei prospetti e nelle sezioni dove una linea si vede di punta, con il suo cerchietto sopra l'edificio. Vedi [Elevations, sections and sheets](topic:sheets).
- Nel file IFC: una griglia per l'edificio (IfcGrid, con le sue linee numerate in una lista e quelle con lettere nell'altra), e pilastri come IfcColumn con la loro dimensione, altezza e quantità. Ogni pilastro ha un tipo (IfcColumnType) chiamato come la sua dimensione, per esempio `W10x49` o `Concrete 300 x 300`, con il suo profilo e il suo materiale (un IfcMaterialProfileSet), così altri programmi BIM e di analisi possono inserirlo in un abaco. Gli altri programmi BIM mostrano entrambi.

:::note
Una griglia che arriva in un file di un altro programma viene mostrata e gli strumenti vi si agganciano, ma le sue linee non possono essere cambiate qui.
:::
