---
title: Scale e parapetti
summary: Disegna scale dritte, a L, a U e a ventaglio che dimensionano alzate e pedate dall'altezza tra i piani, con corrimano e balaustre, e il vano scala tagliato nel solaio superiore; disegna parapetti e muretti lungo i solai, attorno alle aperture e tra gli spazi.
keywords: muretto, muretto basso, muro basso, divisorio, muro a mezza altezza, cordolo, salire un dislivello, piattaforma, dislivello, palcoscenico, salire di un gradino, pavimento sopraelevato, scala in acciaio, cosciale, grigliato, lamiera a rilievo, recinzione, pali, tipo di recinzione, scala a chiocciola, scala circolare, scala, scale, rampa, alzata, pedata, pianerottolo, ventaglio, scala a L, scala a U, scala a doppio ritorno, corrimano, parapetto, balaustra, colonnina, newel, pilastrino, vano scala, altezza libera, solaio, balcone
from: 81dac672
---

## Cosa farai

Aggiungi scale tra i piani e parapetti dove servono alle persone. Una scala calcola da sola i propri gradini a partire dall'altezza tra i livelli, li mantiene entro i limiti residenziali consueti, mette corrimano sui lati aperti e taglia il proprio vano nel solaio superiore.

## Disegna una scala

1. Sul livello da cui parte la scala, attiva {{ui:Draw}} e scegli {{ui:Stair}} (nel menu **Stairs and ramps** del gruppo Draw: Stair e Ramp condividono un menu, entrambi invariati).
2. Scegli il tipo — **Straight**, **L with a landing**, **U with a landing** oppure **L with winders** — il verso in cui **gira**, la sua **larghezza** e dove vanno i suoi **corrimano**.
3. Clicca dove inizia la scala: il centro del bordo anteriore del primo gradino.
4. Muovi il puntatore nel verso in cui sale la scala; i gradini la seguono, con il numero di alzate e pedate. Si aggancia ai muri e a passi di 15°; tieni premuto {{key:Shift}} per mantenerla squadrata.
5. Clicca. {{key:Esc}} ricomincia.

## Salire su una piattaforma, un dislivello o un palcoscenico

Una scala normalmente sale dal suo livello a quello superiore. Per salire un'altezza tutta tua, senza cambiare livello, imposta **Top** su **Up a rise** nella riga sotto gli strumenti e digita il **Rise** (per esempio 2 ft per una piattaforma). Le alzate vengono calcolate da quel dislivello esattamente come lo sono da un'altezza tra i piani, e le pedate seguono; l'anteprima indica quante sono. Una scala che sale un dislivello non segue il livello superiore quando questo si sposta e non taglia alcun vano, e le sue **Properties** hanno le stesse caselle **Top** e **Rise**, così puoi cambiare una scala in entrambi i modi in seguito. **Up a rise** funziona per i tipi Straight, L, U e Spiral; il tipo Steel (e la casella) continua a usare i livelli. La L con winders richiede almeno sei alzate: con un dislivello breve lo segnala, e tu scegli una scala dritta o un dislivello più alto.

## Disegna una scala a chiocciola

1. Scegli {{ui:Stair}} nel menu **Stairs and ramps** del gruppo Draw, poi scegli **Spiral** come tipo.
2. Imposta **Turn**, il verso in cui si avvolge salendo (sinistra significa antiorario).
3. Clicca sul centro della sua colonna.
4. Clicca nel verso in cui punta il primo gradino.

Inizia con una larghezza di 30" (il gradino, dalla colonna all'esterno), con una colonna di 4½". Le alzate sono calcolate dall'altezza tra i piani, al massimo 9½" per impostazione predefinita. Le pedate sono profonde 7½" sulla linea di camminata, a 12" dalla colonna. Il corrimano corre sull'esterno.

In **Properties** una scala a chiocciola aggiunge **Center post**, il suo diametro. Il campo **Tread** è misurato sulla linea di camminata. I suoi controlli sono valori predefiniti etichettati per le scale a chiocciola: 26" di larghezza libera, almeno 6¾" di pedata sulla linea di camminata, alzate al massimo 9½" e corrimano tra 34" e 38". Non sono calcoli di ingegneria; decide il responsabile edilizio.

## Come si calcolano i gradini

L'altezza tra il pavimento del livello e il livello superiore viene divisa in alzate uguali non più alte di 7¾", e ogni pedata è profonda 10" (entrambi si possono cambiare in **Properties**). Un pianerottolo conta come un gradino; i winders sono tre gradini a ventaglio attorno all'angolo interno. Se cambi l'altezza di un livello, ogni scala che sale al livello superiore viene ricalcolata; una scala che sale **un dislivello** mantiene il proprio dislivello.

:::warning
Alzate di 7¾", pedate di 10", larghezza di 36", altezza libera di 6'-8" e corrimano tra 34" e 38" sono valori predefiniti etichettati, ricavati dal consueto codice residenziale, non calcoli di ingegneria. **Properties** indica quali sono rispettati; il responsabile edilizio decide cosa si applica.
:::

## Cambia una scala

Selezionala (cliccala sulla pianta o nella vista 3D) e cambia in **Properties**: il suo tipo e verso, larghezza, alzata massima, profondità della pedata, corrimano e la loro altezza, e **Cut the floor above** per il vano scala. Sotto sono mostrate le alzate e le pedate che ne sono risultate.

## Come sono disegnate le scale in una vista

Una scala può essere disegnata in modo diverso per ogni vista: un'impronta con una freccia su una panoramica 1:200, gli spigoli dei gradini, la parte sopra il taglio tratteggiata e le cosciali su un dettaglio 1:20. Apri le impostazioni della vista (i cursori accanto alla sua riga nell'elenco delle piante) e scegli sotto **Stairs in questa view**:

- **Outline**: l'impronta e la freccia.
- **Simple**: le pedate (quelle sopra il taglio tratteggiate), la freccia e una linea di interruzione dove il taglio attraversa la scala.
- **Full**: lo stesso, con una linea di spigolo su ogni pedata, cosciali lungo le rampe e le linee del parapetto.
- **By scale**: contorno a 1:200 e più piccole, semplice da 1:75 a 1:200, completa sotto 1:75. Una vista senza scala propria mantiene le scale esattamente come erano disegnate prima che scegliessi qualcosa.

Sotto la scelta, **Tread numbers** può essere nessuno, ogni pedata, ogni quinta oppure la prima e l'ultima; **Text beside the arrow** stampa UP; **Break line** e **Part above the cut, dashed** possono essere disattivati. L'impostazione viene conservata con la vista, in un suo duplicato, in un modello di vista e nel file; un progetto salvato prima che esistesse si apre con **By scale**. Le piante nelle tavole, il PDF e il DXF mostrano ciò che mostra la vista. Una scala letta da un altro programma come un unico solido semplice non ha pedate da cui disegnare: resta come la disegna il modello, e le impostazioni dicono quante sono. Le scale a chiocciola, a winders e schizzate disegnano le pedate e l'impronta in Full, ma non gli spigoli né i cosciali.

## Il vano scala

Tu disegni la scala; l'apertura sopra di essa viene calcolata per te. Dove un solaio del livello a cui sale la scala lascia meno di 6'-8" di altezza libera sopra i gradini, quel solaio viene tagliato. Funziona su un solaio creato con {{ui:Floor}} e su un solaio disegnato per contorno, sia che il solaio esistesse già sia che venga disegnato dopo. Il taglio segue ogni modifica della scala o del solaio, e scompare quando la scala viene eliminata. Togli la spunta da **Cut the floor above** in {{ui:Properties}} per lasciare i solai interi. I tetti piani non vengono tagliati, e una scala che sale **un dislivello** non taglia nulla.

## Disegna un parapetto

1. Apri {{ui:Build}} e scegli {{ui:Rail or half wall}}.
2. Scegli **Guardrail** (36" di altezza) oppure **Handrail** e la sua altezza.
3. Clicca lungo il bordo — un solaio, un balcone, attorno a un vano scala — e fai doppio clic oppure premi {{key:Enter}} per finire.

I parapetti hanno montanti alle estremità e agli angoli, e balaustre con spazi inferiori a 4". Selezionane uno per cambiarne tipo, altezza o quanto in alto rispetto al pavimento inizia.

## Disegna un muretto

Un muretto separa gli spazi come un parapetto, e si disegna nello stesso modo.

1. Apri {{ui:Build}}, scegli {{ui:Rail or half wall}} e imposta il tipo su **Half wall**.
2. Digita la sua **Height** e il suo **Thickness**. Lascia spuntato **Cap** per un cordolo in cima. Spunta **Bounds rooms** solo se il muretto deve dividere un locale in due.
3. Clicca lungo il suo percorso e fai doppio clic, oppure premi {{key:Enter}}.

Inizia alto 36" e spesso 4½", con un cordolo di 1½" che sporge ¾" per lato. Sono cifre di partenza nostre, non tratte da una norma: digita le tue. Un muretto è un vero muro: è nell'abaco dei muri, nei computi e nel file IFC, e puoi selezionarlo, spostarlo, tagliarlo e cambiarne altezza e spessore in {{ui:Properties}} come ogni muro. Le sue {{ui:Properties}} aggiungono **Bounds rooms**, **Cap**, **Cap thickness** e **Cap overhang each side**; questi valgono per ogni tratto disegnato nello stesso percorso. Il cordolo resta sul muro quando il muro cambia ed è eliminato con esso. Dove un'estremità del percorso inizia al termine di un muro a tutta altezza, quell'estremità resta squadrata, così il muro alto mantiene il suo angolo.

Un percorso che disegni è composto da un muro per ogni tratto rettilineo, quindi altezza e spessore si cambiano tratto per tratto (seleziona più tratti per cambiarne insieme l'altezza). Il cordolo è una parte separata: non viene smussato agli angoli, dove due cordoli si sovrappongono. Nulla qui dice che un muretto sia un parapetto abbastanza resistente o abbastanza alto.

## Disegna una recinzione

Scegli **Fence** nello stesso strumento Rail or half wall, imposta la sua altezza (1800 mm per cominciare) e il suo stile (**Panels**, **Rails** o **Pickets**), clicca lungo la linea della recinzione e premi {{key:Enter}}.

- La recinzione ha un palo a ogni estremità e a ogni angolo, e un palo al massimo ogni 2,4 m tra di essi. Una recinzione a pannelli ha un pannello tra i pali; una recinzione a correnti ha due correnti; una recinzione a stecche ha stecche tra due correnti. Queste misure sono scelte usuali, non un requisito di codice: le norme locali limitano l'altezza di una recinzione.
- Ogni parte è un elemento proprio: pali, correnti e stecche sono membrature IFC, ciascun pannello un parapetto IFC. Ogni parte porta il set di proprietà {{ui:CadCraft_Fence}} (il nome della recinzione, la parte e il tipo). Tutta la recinzione è un passo di annullamento.
- **Fence type from the Library (Types, Barriers)** prende lo stile, l'altezza, l'interasse dei pali e i correnti di un tipo di recinzione. I tipi di recinzione sono Library Types nella categoria Barriers con il sottotipo fence. Scegline uno tra quelli che elenca la Libreria, oppure **From a Library item file…** per leggere un tipo di recinzione salvato dalla Libreria. Mentre un tipo è scelto si usa la sua altezza, non il campo altezza. I tipi di parapetto, corrimano, balaustra e guardrail stradale in Barriers non sono ancora usati dallo strumento Railing.
- Non disegnati qui: cancelli (il generatore di CivilCraft li dispone) e il terreno (la recinzione poggia sul livello).

## Disegna una scala in acciaio

1. Scegli {{ui:Stair}} nel menu **Stairs and ramps** del gruppo Draw, poi scegli **Steel (generator)** come tipo.
2. Scegli il **Rule set** che limita alzata e pedata, il **Tread** (lamiera piegata, lamiera a rilievo o grigliato), la larghezza e dove vanno i corrimano.
3. Clicca al centro della base della scala, poi clicca nel verso in cui sale.

Il generatore di scale in acciaio (lo stesso usato da DetailCraft) calcola alzate e pedate a partire dall'altezza tra i piani e dal rule set, e aggiunge un pianerottolo dove il rule set limita il dislivello di una rampa. La scala è un'unica scala IFC il cui corpo contiene ogni parte: cosciali, pedate, telai dei pianerottoli, pali, corrimano e balaustre. Il suo set di proprietà {{ui:CadCraft_SteelStair}} conserva le impostazioni della scala, il rule set, il peso dell'acciaio e i valori del rule set che non sono stati letti nel testo stesso della norma.

:::warning
I rule set limitano solo la forma della scala; nulla viene verificato sulla resistenza. Alcuni valori al loro interno sono stati ricavati da guide o dalla memoria, non letti nella norma, e il set di proprietà li elenca. I disegni di officina, i tagli di testata e i fori si fanno in DetailCraft.
:::

## Cosa viene salvato

Una scala viene salvata come scala IFC composta da rampe (con le loro alzate, pedate, altezza dell'alzata e lunghezza della pedata), pianerottoli, winders e corrimano; il vano scala è un'apertura nel solaio superiore. I parapetti sono parapetti IFC con la loro lunghezza e il numero delle loro balaustre e colonnine.
