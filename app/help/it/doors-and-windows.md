---
title: Porte e finestre
summary: Inserisci porte e finestre nei muri disegnati: punta un muro, guarda il verso di apertura e le distanze dagli angoli, clicca; l'apertura nel muro si ricava da sola.
keywords: nicchia, nicchie, incasso, mensola, mensola doccia, porta, porte, finestra, finestre, apertura, apertura di battuta, cardine, mano, inverti, porta scorrevole, porta a scomparsa, porta del garage, porta doppia, a battente, a ghigliottina singola, a ghigliottina doppia, scorrevole, finestra fissa, davanzale, architrave, pieghevole, porta dell'armadio, porte francesi, porta a fienile, fianchi laterali, porta d'ingresso, a bilico, finestra a quadro, sopraluce, frangisole, pensilina, sporgenza, alette, lamelle, brise-soleil, ombreggiatura
from: 6f7d69d0
---

## Cosa farai

Inserisci porte e finestre nei muri che hai disegnato ([Draw walls](topic:draw-walls)). Punta un muro e la porta o la finestra mostra dove andrebbe, da che parte si apre e quanto dista da ciascun angolo. Clicca, e l'apertura si ritaglia da sola nel muro, nella pianta e in 3D.

## Inserire una porta

1. Con {{ui:Draw}} attivo, clicca su {{ui:Door}} (oppure premi {{key:D}}).
2. Scegli il tipo: **Single swing door**, **Double swing door**, **Sliding door**, **Pocket door**, **Garage door**, **Bifold closet door**, **French doors**, **Barn door (on the wall)** oppure **Entry door with sidelites**. La sua dimensione usuale riempie **W** e **H**; sceglierne un'altra dall'elenco delle dimensioni accanto, oppure digitarne altre, per esempio `2'-8"` o `800`. L'elenco offre anche le famiglie di porte di questo modello (vedi [Families and their sizes](topic:families)).
3. Punta un muro. Il simbolo della porta segue il puntatore lungo il muro, e la distanza da ciascuna estremità di quella faccia compare nella pianta.
4. La porta si apre verso il lato del muro su cui si trova il puntatore. Premi {{key:H}} (oppure clicca su {{ui:Flip}}) per mettere i cardini all'altra estremità.
5. Clicca. La porta viene inserita e lo strumento resta attivo per la successiva. Punta il centro di un muro e la porta si centra da sola.

Per inserirla a una distanza esatta, punta il muro vicino all'angolo da cui misuri, digita la distanza (per esempio `2'` o `600`) e premi {{key:Enter}}. La distanza va dall'estremità più vicina della faccia del muro fino al bordo della porta.

## Inserire una finestra

1. Clicca su {{ui:Window}} (oppure premi {{key:N}}).
2. Scegli il tipo: **Fixed window**, **Single hung window**, **Double hung window**, **Casement window**, **Sliding window**, **Awning**, **Picture window** oppure **Transom**, e la sua **W**, la sua **H** e il suo **Sill** (l'altezza del fondo della finestra sopra il pavimento).
3. Punta un muro e clicca, oppure digita una distanza e premi {{key:Enter}} come per le porte. Una finestra sta sul lato esterno del muro.

## Impostare come si apre dal disegno

Seleziona una porta o una finestra e **Properties** mostra una piccola **Picture** di essa nel suo muro: il muro dall'alto (la sua faccia esterna contrassegnata a colore) con l'apertura disegnata come la disegna la pianta, e l'apertura vista di fronte in basso. Punta un punto nell'immagine in alto e il risultato appare in trasparenza, con una riga di parole che dice cosa è; clicca e i cardini e il verso di apertura sono impostati. Pianta e 3D seguono, e un {{ui:Undo}} lo riporta indietro.

- **Una porta a un battente** ha quattro posizioni, una in ogni quarto: l'estremità dove sono i cardini, e la faccia verso cui si apre. La faccia sinistra è il lato sinistro del muro guardando dal suo inizio alla sua fine.
- **Le porte scorrevoli, a scomparsa e a fienile** hanno due posizioni: a quale estremità del muro si aprono.
- **Le porte doppie, francesi, pieghevoli e i portoni del garage** hanno due posizioni, una per ciascuna faccia verso cui si aprono o si collocano.
- **Una finestra a battente** ha due posizioni sull'anta (da quale bordo sono i cardini) e due sul muro (da quale faccia si trova il telaio). Le altre finestre hanno il lato del telaio.
- **Più elementi selezionati:** l'immagine mostra il primo; un clic imposta tutti.
- **Con la tastiera:** premi {{key:Tab}} per arrivare all'immagine, i tasti freccia si spostano tra le posizioni (ciascuna viene letta ad alta voce), {{key:Enter}} la imposta.
- **Prima di inserire:** gli strumenti {{ui:Door}} e {{ui:Window}} mostrano la stessa immagine nelle loro opzioni. Un clic imposta come entrerà la successiva; {{key:H}} inverte i cardini e l'immagine lo segue. Dopo che hai cliccato su un lato, la porta mantiene quel lato ovunque sia il puntatore: premi **Follow the pointer** per restituire il lato al puntatore.

I pulsanti Flip restano. Porte e finestre dalla Libreria hanno una forma propria e non mostrano un'immagine; usa i loro pulsanti Flip. L'immagine mostra un muro curvo come dritto. Non si imposta dall'immagine: tipo, dimensione e davanzale.

## Spostare, invertire, eliminare

- Con {{ui:Select}} attivo, trascina una porta o una finestra lungo il suo muro. Trascinala su un altro muro per spostarla lì.
- {{key:Delete}} elimina le porte e le finestre selezionate; il muro si richiude.
- Spostare o eliminare un muro sposta o elimina ciò che contiene. Quando l'inizio di un muro si sposta lungo la sua linea, le sue porte e finestre mantengono la loro posizione.
- {{ui:Undo}} e {{ui:Redo}} annullano e ripristinano ogni inserimento, spostamento o eliminazione.

## Nicchie

Una nicchia è un incasso in una faccia di un muro, come una mensola in una parete della doccia. Si inserisce come una porta o una finestra, ma non attraversa il muro.

1. Clicca su {{ui:Niche}}.
2. Digita la sua **Width**, la sua **Height**, il suo **Sill** (l'altezza del suo bordo inferiore sopra il pavimento) e la sua **Depth** nella barra. La barra indica la regola: la profondità è di almeno 20 mm, e il muro mantiene sempre un fondo di almeno 40 mm. Una profondità che lascia meno viene riportata alla massima consentita, e una riga di testo lo dice.
3. Punta il muro. L'incasso va sul lato del muro su cui si trova il puntatore; scegli **Left face** o **Right face** nella barra per fissare un lato. Clicca per inserirlo.

Clicca su una nicchia con {{ui:Select}} per cambiarne le dimensioni, la profondità o la posizione lungo il muro in Properties, per **Flip side**, oppure per eliminarla. Trascina la maniglia al centro per farla scorrere lungo il muro: si ferma davanti a una porta, una finestra o un'altra nicchia. Annulla e ripeti funzionano per ciascuna di queste operazioni.

In una pianta il cui piano di taglio attraversa la nicchia, il contorno del muro rientra della profondità sulla larghezza della nicchia; quando la nicchia è interamente sopra o sotto il taglio, il suo contorno è tratteggiato sulla faccia del muro. Sezioni, prospetti e 3D tagliano il muro solo per la profondità. L'elenco Schedules ha una tabella **Niches**.

Il volume netto del muro nelle Quantities è il suo volume meno larghezza × altezza × profondità. La sua superficie laterale non cambia: le facce interne della nicchia non vengono contate. Una nicchia viene salvata come elemento di apertura IFC di tipo recess senza riempimento, e si riapre con le sue dimensioni. I muri curvi non accettano nicchie (lo strumento lo dice). Gli incassi scritti da altri programmi restano come sono. Non sono ancora costruite le nicchie ad arco, le mensole e i rivestimenti, né gli strati del muro che si avvolgono nell'incasso.

## Cosa viene rifiutato

- **It doesn't fit in that wall.** La porta o la finestra è più larga del muro, oppure sporgerebbe da una sua estremità. Prova una larghezza minore o un muro più lungo.
- **It is taller than the wall.** Il davanzale più l'altezza superano la sommità del muro.

## Cosa viene salvato

Ogni porta o finestra è una porta o una finestra IFC con la sua dimensione, il suo funzionamento (per esempio a battente singolo sinistro), il suo tipo di dimensione (un tipo per ogni dimensione della sua famiglia), `Pset_DoorCommon` o `Pset_WindowCommon` e le quantità di base, e riempie un'apertura IFC nel suo muro. La superficie laterale netta e il volume del muro escludono l'apertura. Gli altri programmi BIM la aprono come una porta in un muro.

## Da sapere

- La pianta mostra le porte aperte a 90° con il loro verso di apertura, le porte scorrevoli come due pannelli, le porte a scomparsa che scorrono nel muro, i portoni del garage come una linea tratteggiata in alto, e le finestre con le linee del telaio e del vetro.
- La larghezza è la larghezza complessiva del telaio; l'anta della porta è la larghezza meno i due stipiti.
- Copiare porte e finestre disegnate non è ancora implementato: inseriscine un'altra.

## Forme delle etichette

La marca di una porta o di una finestra (D1, W3) su prospetti, sezioni e prospetti interni, e quindi sulle loro tavole, PDF e file DXF, è disegnata in una forma che scegli una volta per l'edificio. Nel Project browser, sotto Sheets, scegli **Annotation sizes…**; sotto **Door tags** e **Window tags** imposta:

- **Shape**: Box, Circle, Hexagon oppure Pill (un rettangolo con le estremità semicircolari). Un edificio per cui non è stato impostato nulla disegna le porte in un rettangolo e le finestre in un esagono, come prima.
- **Second line**: None, Size (larghezza × altezza nell'unità di lunghezza dell'edificio), Type name, oppure una proprietà che hai definito come tag (per esempio Fire rating). La marca è disegnata sopra una sottile linea e la seconda riga sotto, più piccola; la forma cresce per contenere entrambe. Una seconda riga lunga viene rimpicciolita, poi troncata con … così resta dentro la forma. Un elemento senza il valore mostra solo la marca.

La scelta viene salvata nel file dell'edificio, quindi ogni tavola la segue; Save nella finestra è un passo di annullamento.

Non ancora implementato: forme che disegni tu, linee di riferimento, e forme per le etichette dei locali.

## Finestra di uscita di emergenza dal seminterrato e pozzetto

Scegli **Basement egress with well** nell'elenco dei tipi di finestra. Parte come un battente di 36 × 48 pollici con un davanzale a 36 pollici dal livello. Il pozzetto è sull'esterno del muro, con almeno 48 pollici di larghezza libera, 36 pollici di sporgenza, e un fondo 6 pollici sotto il davanzale. Appare come linee tratteggiate in pianta e come tre lati aperti in alto in 3D. Il pozzetto fa parte del corpo IFC della finestra, quindi salvare, spostare, ridimensionare o eliminare la finestra lo porta con sé. Il ridimensionamento mantiene almeno 6 pollici accanto a ogni stipite.

Sono impostazioni di modellazione, non una certificazione di conformità dell'uscita di emergenza. Verifica separatamente la luce netta effettiva del produttore, i requisiti locali, il livello del terreno, lo scarico e qualunque scala di sicurezza richiesta. Profondità e altezza del pozzetto sono dimensioni preimpostate; non seguono il terreno.

## Frangisole

Una finestra può avere un frangisole. Seleziona la finestra e, nella parte **Sunshade** di Properties, imposta **Kind**:

- **Canopy**: una soletta sopra la finestra, sporgente dal muro per il suo **Projection**, con la sua parte inferiore a una distanza impostata sopra la testa della finestra e che si estende per una distanza impostata oltre ciascun lato.
- **Fins**: due o più piastre verticali, alte quanto la finestra e sporgenti dal muro. Due stanno una per ogni stipite, fuori dall'apertura.
- **Louvres**: una serie di lamelle sull'altezza della finestra, ciascuna di una profondità impostata, distanziate di un passo impostato e a una distanza impostata dal muro, inclinate verso il basso verso l'esterno se lo chiedi, con un montante per ciascun lato.

Il frangisole fa parte del corpo della finestra: si vede in 3D e nei prospetti (i prospetti non sono ancora stati verificati), è disegnato tratteggiato nella pianta fuori dal muro, e si sposta, si ridimensiona e viene eliminato insieme alla finestra. Ogni modifica è un passo di annullamento. Le cifre iniziali sono nostre, numeri tondi che puoi cambiare.

### Calcola

**Work out** imposta la **Projection** (pensilina) o la **Blade depth** (lamelle) sulla cifra più piccola, arrotondata per eccesso a 10 mm, che tiene il sole lontano da tutto il vetro. Calcola un solo momento: **il mezzogiorno solare del giorno più lungo**, 21 giugno a nord dell'equatore e 21 dicembre a sud di esso. Usa:

- la **latitudine**: il luogo del progetto se ne ha uno, altrimenti il numero che digiti nel campo Latitude, che viene conservato con la finestra;
- la direzione in cui guarda la faccia esterna della finestra: dalla direzione del muro nella pianta, il lato dove si trova il telaio della finestra (il suo esterno) e il nord del progetto, che può essere ruotato;
- l'altezza del sole e la direzione sulla bussola in quel momento, e da esse l'angolo dell'ombra attraverso il muro: un sole da un lato sta più alto in sezione, quindi serve meno sporgenza.

Tre valori di lettura mostrano il sole di mezzogiorno ("Noon sun on 21 June: 73.4° high"), la cifra necessaria per la piena ombra, e se la cifra che hai digitato la ottiene (**Shaded**: yes o no). Una pensilina deve raggiungere il davanzale con l'ombra del suo bordo anteriore; le lamelle devono tenere il sole lontano dal vetro tra ogni coppia di lamelle.

Si rifiuta in due casi. Quando il muro non è al sole a mezzogiorno di quel giorno (è rivolto dalla parte opposta al sole), lo dice e non calcola nulla. Per **Fins**, non calcola nulla: un sole dritto davanti passa tra di esse, quindi la parte dice che le alette non vengono calcolate.

Calcolato solo per il mezzogiorno solare del giorno più lungo. Non è un calcolo di energia o di luce naturale.

### Abaco

L'abaco **Sunshades** elenca ogni finestra che ne ha uno: marca della finestra, livello, tipo, larghezza, sporgenza o profondità delle lamelle, la cifra necessaria, ombreggiata, e l'altezza del sole usata. Si scarica come CSV e va nelle tavole come tabella. Vedi [Schedules, sheets and PDF](topic:plan-schedules-and-pdf).

### Non ancora implementato

Tende a vela, pergole, schermi e tende; altri giorni o ore; il frangisole come elemento di ombreggiatura proprio nel file IFC; il suo effetto negli studi di luce naturale e di carico termico; frangisole su porte e pareti continue. Non ancora provato: finestre in muri curvi, progetti con il nord ruotato (verificato solo in Node), disegni in sezione, finestre di Studio.
