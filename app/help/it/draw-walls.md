---
title: Disegna i muri
summary: Disegna i muri nella pianta di un livello cliccando sui loro angoli o digitando le lunghezze; gli angoli si uniscono da soli, e i muri vengono salvati come IFC.
keywords: tracciamento, tracciamento per oggetto, otrack, f11, curvo, arco, linea di posizione, allineamento, muro, muri, disegna, pianta, pianta del piano, locale, angolo, unione, tipo di muro, 2x6, 2x4, cmu, calcestruzzo, altezza, livello, livelli, piano, lunghezza digitata, ortho, snap
from: 5947040b
---

## Cosa farai

Disegna i muri di un edificio su una pianta di ogni livello. Clicca dove inizia un muro e poi su ogni angolo; BimCraft unisce gli angoli da solo, assegna a ogni muro i suoi strati (rivestimento, pannello di sottofondo, montanti, cartongesso …) e lo porta fino al livello superiore. La vista 3D mostra i muri man mano che li disegni.

## Apri la pianta

1. Avvia un nuovo edificio ([Start a new building](topic:start-a-new-building)) oppure apri un modello IFC.
2. Clicca su {{ui:Draw}} nella barra degli strumenti. Un nuovo edificio si apre già con esso attivo.
3. La pianta di un livello compare a sinistra e la vista 3D a destra. Scegli il livello nell'elenco in cima alla pianta, oppure con il pulsante tondo accanto nel pannello **Levels**.
4. {{ui:Plan}}, {{ui:Split}} e {{ui:3D}} sono strumenti nella riga {{ui:View}} della barra (i comandi PLAN, SPLIT e i tasti funzionano come prima). Usa {{ui:Plan}} per la sola pianta, {{ui:Split}} per entrambe, {{ui:3D}} per chiudere la pianta. Quando la finestra è stretta (o la dimensione dell'interfaccia è grande), {{ui:Split}} mette la pianta sopra la vista 3D invece che accanto.

La pianta taglia il livello a 4'-0" (1200 mm) sopra il suo pavimento, come fa una pianta di piano. Scorri per ingrandire, trascina con il pulsante centrale o destro (oppure tieni premuto {{key:Space}} e trascina) per spostare la vista; con {{ui:Select}} attivo, un trascinamento semplice sposta anche la vista. {{key:F}} con il puntatore sulla pianta la adatta.

## Disegna un locale

1. Clicca su {{ui:Wall}} (oppure premi {{key:W}}).
2. Scegli il tipo di muro nel primo elenco, per esempio **Exterior 2×6** o **Interior 2×4**.
3. Scegli la sua altezza: **Up to the level above** (il muro segue quel livello se si sposta), **Up to** un livello più in alto per un muro che attraversa più livelli (un vano scala, un locale a doppia altezza, un timpano alto), oppure **Fixed height** e digitala. Un muro del genere appartiene al livello su cui l'hai disegnato; le piante dei livelli che attraversa lo mostrano più chiaro, i locali lì si chiudono contro di esso, e puoi cliccare porte e finestre al suo interno dalle piante di quei livelli (una porta appoggia sul pavimento di quel livello). Per spostare o rimodellare il muro stesso, vai al livello da cui parte.
4. Clicca dove inizia il primo muro.
5. Clicca su ogni angolo. Ogni clic crea un muro; il successivo parte dove è finito il precedente. Lunghezza e angolo compaiono accanto al puntatore.
6. Clicca di nuovo sul primo punto per chiudere il locale. La riga di stato indica quanti muri ha il locale, e in modalità di mezzeria ogni muro riceve il suo strato esterno sul lato esterno del locale.
7. Premi {{key:Esc}} (oppure clic destro, oppure doppio clic) per fermarti senza chiudere.

Gli angoli si uniscono da soli: due muri si incontrano con un giunto a 45 gradi, un muro che finisce su un altro si ferma sulla sua faccia (una T), e tre o più muri in un punto condividono l'angolo. I muri che si incrociano restano come sono.

Un intero locale in una volta: apri {{ui:Shapes}} per un rettangolo, un rettangolo ruotato, un poligono, archi, muri su linee scelte o intorno a un contorno (vedi [Wall shapes, split, offset, stretch and lock](topic:wall-tools)).

## Scegli il riferimento di disegno

Scegli **Centerline**, **Inside face** o **Outside face** prima del primo clic. Con una faccia selezionata, i tuoi clic e le lunghezze digitate descrivono quella faccia; BimCraft sposta la linea di mezzeria del muro di metà dello spessore totale e unisce gli angoli consecutivi. Scegli **Outside on left** o **Outside on right** rispetto alla direzione in cui disegni. Per un contorno chiuso disegnato in senso antiorario, l'esterno è a destra; in senso orario, a sinistra. Con **Inside face** il corpo del muro va sul lato esterno della tua linea; con **Outside face**, sull'altro lato. Il disegno per faccia mantiene il lato esterno scelto quando chiudi il ciclo. Sulla mezzeria, i muri che non chiudono un locale prendono il lato esterno che hai scelto; chiudere un locale imposta da solo il lato esterno di ogni muro verso l'esterno del locale, comunque l'abbia disegnato.

Cambiare il tipo di muro, il riferimento o il lato esterno chiude la catena corrente. Vicino a un angolo che si inverte, i giunti lunghi vengono chiusi lasciando estremità squadrate.

Mentre disegni, un punto finale nello spazio vuoto può allinearsi orizzontalmente o verticalmente con un'estremità di muro o con un angolo precedente. Una guida tratteggiata unisce quel punto al puntatore agganciato. {{key:Shift}} mantiene squadrata la direzione di disegno; l'allineamento si ferma allora lungo quella direzione. Le estremità, i punti medi e le intersezioni dei muri vicini hanno la precedenza sull'allineamento di punti lontani.

## Traccia da un angolo

Attiva {{ui:Tracking}} (il pulsante a bersaglio nella riga {{ui:View}} della pianta, oppure {{key:F11}} con il puntatore sulla pianta) per allineare i punti agli angoli su cui ti sei fermato, senza disegnare linee di aiuto. Funziona in {{ui:Wall}}, negli strumenti di disegno ({{ui:Line}}, {{ui:Polyline}}, {{ui:Rectangle}}, {{ui:Hatch region}}) e negli altri strumenti che si agganciano alla pianta.

1. Avvia uno strumento, poi appoggia il puntatore su un'estremità di muro, su un angolo della faccia, su un punto medio o su un incrocio della griglia per mezzo secondo, senza cliccare. Compare una piccola croce che lo contrassegna: è acquisito. Appoggiaci sopra di nuovo per rilasciarlo.
2. Muoviti in linea retta da esso, in orizzontale o in verticale. Una linea punteggiata passa per esso e per il puntatore, e l'etichetta aggiunge `Track: 1200 < 0°`. Clicca, oppure digita una lunghezza e premi {{key:Enter}}: la lunghezza viene misurata lungo la linea punteggiata dal punto acquisito.
3. Acquisisci un secondo punto e muoviti fino al punto in cui una linea che passa per il primo incontra una linea che passa per il secondo (oppure una linea dall'ultimo punto cliccato): il puntatore si aggancia a quell'incrocio.

Fino a sette punti vengono conservati finché non cambi strumento. {{key:Shift}} mantiene invece la direzione squadrata dall'ultimo punto. L'interruttore viene ricordato in questo browser.

## Linea di posizione

Con **Reference** impostato su **Outside face** o **Inside face**, il muro mantiene quella faccia come linea di posizione. Più tardi, se il muro diventa più spesso o se il suo esterno viene invertito, quella faccia resta dov'è e il muro cresce o si inverte attorno a essa. Un muro dritto che la incontra in un angolo la segue, così l'angolo resta chiuso. Puoi cambiare la linea di posizione in seguito in **Properties**: vedi [Change a wall, door or window](topic:change-a-wall-or-door).

## Disegna un muro curvo

1. Clicca su {{ui:Wall}}, poi scegli **Curved** nell'elenco **Shape** della riga delle opzioni.
2. Clicca dove inizia il muro, poi dove finisce.
3. Clicca su un punto del suo arco. Oppure digita l'altezza dell'arco e premi {{key:Enter}}.
4. La catena prosegue dalla fine del muro. Premi {{key:Esc}} per terminarla.

Un muro curvo si unisce ai muri alle sue estremità (funzionano gli angoli e le giunzioni a T), delimita locali e ospita porte e finestre lungo il suo arco. Restano unità dritte, squadrate rispetto al muro nel loro punto medio, e la loro distanza viene misurata lungo l'arco. Un muro può girare al massimo di tre quarti di cerchio. Si aggancia alle sue estremità e al punto medio del suo arco.

Non ancora implementato per i muri curvi: {{ui:Trim / extend}} e {{ui:Corner}}, l'ossatura, le quote automatiche della pianta e l'aggancio lungo l'arco. Vedi [What is not built yet](topic:not-built-yet).

## Digita una lunghezza invece di cliccare

Dopo il primo clic, digita e premi {{key:Enter}}:

| Digita | Disegna |
|---|---|
| `12'6"` oppure `3810` | un muro di quella lunghezza, nella direzione che indica il puntatore |
| `12'6"<90` | lungo quanto indicato, con quell'angolo (gradi, in senso antiorario dalla destra) |
| `@3000,0` | fino a un punto a quella distanza dall'ultimo, in orizzontale e in verticale |
| `1200,3400` | fino a quel punto nella pianta |

Digitare un numero mentre lo strumento Wall è attivo va direttamente nella casella {{ui:Length}}. In piedi e pollici un numero semplice indica pollici; in millimetri, millimetri. Puoi sempre digitare l'unità: `3.5 m`, `10 ft`, `6 1/2"`.

## Agganci

Ogni strumento che sceglie un punto nella pianta (Wall, {{ui:Move}}, {{ui:Rotate}}, {{ui:Mirror}}, {{ui:Array}}, gli strumenti di quota e di testo, le linee di disegno, i pilastri, le travi, i solai) si aggancia con un'unica lista. Vedi [Snapping](topic:snapping) per ogni tipo, il suo indicatore e le impostazioni. Per i muri:

- Le estremità dei muri e gli angoli della faccia, e il punto medio di un muro, si agganciano quando il puntatore è vicino (un quadrato, un triangolo).
- Dove due muri si incrociano, linea di mezzeria con linea di mezzeria o faccia con faccia, il puntatore si aggancia all'incrocio (una croce in un quadrato). L'incrocio ha la precedenza sul punto medio di un muro e sul punto più vicino di un muro.
- Dall'ultimo punto, il puntatore si aggancia al piede della perpendicolare su un muro, così un nuovo muro lo incontra a 90 gradi (un angolo retto).
- Il puntatore si aggancia alla linea di mezzeria di un muro o a una delle sue facce (una croce).
- Dall'ultimo punto, la direzione tiene ogni 15 gradi quando è vicina (cambia il passo in {{ui:Settings}}, {{ui:Snapping}}); tieni premuto {{key:Shift}} per mantenerla a 0, 90, 180 o 270 gradi.
- Le direzioni libere arrotondano la lunghezza a 1/2" (oppure 10 mm); imposta il tuo passo in {{ui:Settings}}, {{ui:Snapping}}.

## Modifica, annulla, elimina

- Ogni muro è un passo in **Changes**: {{ui:Undo}} e {{ui:Redo}} riportano indietro i muri e li rimettono.
- Con {{ui:Select}} attivo, clicca su un muro nella pianta per selezionarlo; la vista 3D e **Properties** lo seguono. {{key:Delete}} elimina i muri selezionati, e i muri che erano uniti ad essi vengono di nuovo sistemati.

## Livelli

Il pannello **Levels** elenca ogni livello con la sua quota e la sua altezza.

- Digita un nuovo nome, quota o altezza e premi {{key:Enter}}. Cambiare l'altezza (o la quota) di un livello sposta di altrettanto i livelli sopra di esso, e i muri che salgono fino a un livello lo seguono.
- {{ui:Add a level on top}} aggiunge un livello sopra quello più alto, alto quanto esso.
- {{ui:Add a level below}} aggiunge un livello sotto quello più basso (un seminterrato), alto quanto quello: la sua quota è negativa quando il livello più basso è a 0, e nessun altro livello si sposta. Annulla lo toglie di nuovo.
- {{ui:Copy this level…}} disegna di nuovo ciò che è sul livello che stai guardando su un altro livello, oppure su uno nuovo sopra: i suoi muri con le loro porte e finestre, i solai e i soffitti (non le coperture). I muri che salivano fino al livello superiore salgono fino al livello sopra il nuovo; i locali compaiono da soli. Un {{ui:Undo}} riporta tutto indietro. Se l'altro livello ha già dei muri, la copia si aggiunge ad essi.
- {{ui:Units}} nella barra degli strumenti sceglie le unità (piedi e pollici, pollici, piedi decimali, millimetri, centimetri o metri) per tutto ciò che gli strumenti di disegno mostrano e leggono.

## Salva

Clicca su {{ui:Save as IFC}}. Ogni muro è un muro IFC con la sua linea di mezzeria, la sua forma unita, il suo tipo e i suoi strati, `Pset_WallCommon` e le quantità di base (lunghezza, altezza, superfici e volumi), così gli altri programmi BIM lo aprono e lo inseriscono in un abaco.

## Da sapere

- I muri sono disegnati sulla loro linea di mezzeria. Lo spessore deriva dal tipo di muro.
- La pianta mostra i muri disegnati qui pieni, e tutto il resto (elementi della libreria, modelli di altri programmi) tagliato dallo stesso piano, con ciò che sta sotto il taglio in linee sottili.
- I muri creati da altri programmi compaiono nella pianta ma non possono ancora essere modificati con questi strumenti.
