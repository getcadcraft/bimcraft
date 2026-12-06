---
title: Abachi, quote e un PDF della pianta
summary: Abachi di porte, finestre, muri e locali che cambiano mentre disegni, quote sulla pianta, e la pianta di un livello salvata come PDF a una scala standard.
keywords: abaco, abaco delle porte, abaco delle finestre, abaco dei muri, abaco dei locali, quantità, computo, superficie, csv, foglio di calcolo, quote, quota, stampa, pdf, plot, scala, 1/4", 1:50, tavola
from: 2167f7d9
---

## Cosa farai

Vedi a cosa si sommano gli edifici che disegni, mentre li disegni: quante porte e finestre di ogni misura, quanto muro di ogni tipo, quanto è grande ogni locale. Metti quote sulla pianta e salvala come PDF da stampare o inviare.

## Abachi

Con {{ui:Draw}} attivo, **Schedules** nel pannello a sinistra mostra una tabella alla volta:

- **Doors** e **Windows**: ciascuna con la sua marca (D1, D2 … e W1 …, assegnate man mano che le posi), il suo tipo, larghezza, altezza (e davanzale), livello e il muro in cui si trova.
- **Walls by type**: per ogni tipo di muro, quanti muri, il loro spessore, la loro lunghezza totale e la loro superficie laterale come **Gross area**, **Deductions** e **Net area**, con un totale.
- **Rooms**: numero, nome, livello, superficie e perimetro, con la superficie totale.
- **Floors**: ogni solaio con il suo livello, tipo e spessore, e la sua superficie lorda, detrazioni e superficie netta.
- **Stretch ceilings**: una riga per ogni soffitto impostato come soffitto teso: livello e locale, strisce di pellicola, lunghezza delle giunte, pellicola da ordinare, lunghezza e barre del profilo, angoli interni ed esterni, piattaforme e altezza finita, con i totali. Come si conteggiano è in [Rooms, floors, ceilings and roofs](topic:floors-and-roofs).
- **Beam-and-block floors**: una riga per ogni solaio impostato come trave e blocco: livello, superficie, travi, lunghezza totale delle travi, blocchi interi e tagliati e il getto in m3, con i totali; e **Beams by length to order** per l'intero progetto. Conta; non verifica luce, carico o inflessione. Vedi [Floors and roofs](topic:floors-and-roofs).
- **Sunshades**: una riga per ogni finestra che ha un frangisole: marca della finestra, livello, tipo, larghezza, sporgenza o profondità delle lamelle, la cifra necessaria per la piena ombra, ombreggiata, e l'altezza del sole usata. Calcolato per il mezzogiorno solare del giorno più lungo soltanto; non è un calcolo di energia o di luce naturale. Vedi [Doors and windows](topic:doors-and-windows).
- **Finishes**: ogni strato di finitura dei tipi di muro (per materiale e lato del muro) e dei soffitti, con il numero di facce e la lorda, le detrazioni e la netta.
- **Wall types: takeoff data**: ciò che è stato inserito una volta su ogni tipo di muro (unità, malta, tariffa), con il numero di muri, la loro lunghezza e superficie netta, e la tariffa per la quantità misurata. Vedi [Wall assemblies](topic:wall-assemblies).

- **Finishes by room**, **Finishes by wall**, **Finishes by zone** e **Finish quantities**: ciò che copre ogni locale, con superfici, conteggi di piastrelle comprese le tagliate e volumi del supporto. Vedi [Room finishes and finish schedules](topic:room-finishes).
- Le tue **set-ups**: un abaco che hai raggruppato, totalizzato e salvato con un nome. Vedi [Lay out, save and export a schedule](topic:schedule-layouts).

**Un modello di un altro programma.** Quando apri un file IFC invece di disegnare il modello, **Doors**, **Windows**, **Walls by type** e **Rooms** elencano anche le porte, le finestre, i muri e gli spazi del file. Le loro dimensioni provengono dall'elemento stesso (la larghezza e l'altezza complessive di una porta), altrimenti dagli insiemi di quantità del file, altrimenti sono misurate dalla forma dell'elemento: la lunghezza e lo spessore di un muro dal più piccolo rettangolo che lo circonda in pianta, la sua altezza dalla sua forma. La superficie di un locale è la superficie netta del pavimento del file, quando ne dichiara una, altrimenti misurata dal contorno dello spazio. La marca è il tag dell'elemento, oppure il suo nome.

Le tabelle cambiano con ogni modifica. Clicca su una riga, o su una singola cifra, per selezionare gli elementi da cui proviene. **Download CSV** salva la tabella, da aprire in un foglio di calcolo; **Download Excel** e **Copy for Google Sheets** si trovano sotto di essa. **Room finishes** e **Specification** ([Write the specification from the model](topic:specification)) si aprono dallo stesso punto.

## Superficie e volume di ogni strato

Scegli **Layers: area and volume** nell'elenco Schedules. Ha una riga per ogni strato di ogni tipo di muro, solaio, copertura e soffitto in uso: l'elemento, il tipo e il suo LOD, lo strato (contato dal lato esterno di un muro, dall'alto di un solaio, copertura o soffitto), il suo materiale e la sua funzione, il suo spessore, quanti elementi, la **net area** e il **volume**.

- La superficie è la superficie netta degli elementi di quel tipo, misurata esattamente come in Walls by type, Floors e Finishes, secondo il metodo di misura del progetto. Una copertura è misurata sulla falda; nessun metodo di misura ha una regola per le coperture.
- Il volume è quella superficie per lo spessore proprio dello strato.
- Un solaio, una copertura o un soffitto senza tipo è una sola riga: uno strato del suo spessore.
- Un'intercapedine d'aria è elencata con la sua superficie ed esclusa dal volume totale. Una membrana ha una superficie e nessun volume.

Clicca su una riga per selezionarne gli elementi. **Download CSV** salva la tabella.

## Come si misurano le superfici

Ogni superficie è tre numeri che si sommano: lorda meno detrazioni è la netta. La regola è scritta sopra ciascuna di queste tabelle, ed è una sola regola: gli abachi, le quantità salvate nel file IFC e il computo consegnato a TakeoffCraft usano tutti la stessa.

- **Un muro**: la lorda è una faccia del muro, la sua lunghezza lungo la linea di mezzeria per la sua altezza (la faccia reale per un muro con una sommità o una base sagomata). Ogni porta, finestra e altra apertura viene detratta, larghezza per altezza, una volta per ciascuna.
- **Un solaio o un soffitto**: la lorda è la superficie dentro il suo contorno. Ogni apertura e ogni vuoto dentro di esso viene detratto una volta.
- **Una finitura di parete**: ogni strato di finitura del tipo di muro copre una faccia del muro, misurata come il muro, con le stesse aperture detratte. Una finitura è uno strato del muro: è elencata sotto Finishes e non viene aggiunta alla superficie del muro, quindi un muro con una porta non viene mai contato due volte.

Questo è il **CadCraft default**: ogni apertura viene detratta, qualunque sia la sua dimensione; le lunghezze dei muri sono lungo la linea di mezzeria; le ghiere non sono misurate. È ciò che usa ogni progetto finché non ne scegli un altro.

## Scegli un metodo di misura

Sopra l'abaco, **Measurement method** elenca i metodi forniti con BimCraft, e **Load a method file** carica quello del tuo ufficio. La scelta viene salvata nel file IFC, come un passo di annullamento, e tre cose la seguono subito: gli abachi, le quantità nette salvate nel file e il computo consegnato a TakeoffCraft. La regola sopra ogni tabella inizia allora con il metodo, la sua fonte, la data in cui la fonte è stata letta e le parole **Unchecked by a quantity surveyor**.

Un metodo è un piccolo file di fatti, non codice di programma. Per ciascuna quantità indica:

- **la più piccola apertura detratta**: per esempio, un'apertura di 0,5 m² o meno resta nella superficie del muro;
- **come si misurano le giunzioni tra i muri**: lungo la linea di mezzeria; oppure con un muro che termina contro un altro misurato fino alla faccia di quel muro; oppure con ogni estremità di muro che incontra un altro muro misurata fino alla faccia vicina;
- **se si misurano le ghiere** per una finitura (i risvolti della finitura nelle aperture), come superficie o, quando sono poco profonde, come lunghezza. La profondità di una ghiera è presa come metà dello spessore del muro;
- **cosa dice sulla muratura**: come viene misurata, e qualunque percentuale di scarto o di malta che dichiara.

I metodi forniti con BimCraft:

| Metodo | Muri: la più piccola apertura detratta | Finiture di parete | Soffitti | Muratura |
|---|---|---|---|---|
| CadCraft default | ogni apertura | ogni apertura | ogni vuoto | nessuna percentuale |
| RICS NRM 2 (Regno Unito), 2ª edizione 2021 | 0,5 m² o meno resta dentro | 1 m² o meno resta dentro | 1 m² o meno resta dentro | per superficie; nessuna percentuale dichiarata |
| AAQS Standard Method for Africa 2015 | 0,5 m² o meno resta dentro | 0,5 m² o meno resta dentro | 0,5 m² o meno resta dentro | per superficie; misurata netta, scarto 0% |
| IS 1200 (India), 1976, muratura in mattoni | 0,1 m² o meno resta dentro | predefinito (vedi sotto) | predefinito | per volume |
| BIA Technical Note 10 (Stati Uniti), 2009 | ogni apertura | predefinito | predefinito | scarto del 5% sulle unità, del 15% sulla malta |

Leggi questi limiti prima di farvi affidamento:

- **Nessun computista ha verificato nessuno di essi.** Ciascuno è stato fatto leggendo la fonte indicata e registrando i suoi numeri con l'articolo da cui derivano. Se sei un computista e ne puoi verificare uno, gli autori dell'app sarebbero felici di sentirti.
- Dove una regola non poteva essere letta dalla fonte, il metodo dice **not confirmed** per essa e si usa il CadCraft default. Nessun metodo fornito con BimCraft ha una regola confermata per le giunzioni tra muri, le ghiere o i solai, quindi questi vengono misurati nel modo predefinito con tutti.
- IS 1200 detrae le aperture nell'intonaco in tre fasce. Un file di metodo non può ancora contenere fasce, quindi le finiture di parete usano il predefinito con quel metodo, e la regola lo dice.
- Lo Standard System of Measuring Building Work sudafricano **non** è tra questi: il suo testo non poteva essere letto. Il metodo AAQS per l'Africa dice di essere basato sull'edizione 1991 di quel sistema, ma è un documento diverso.
- BIA Technical Note 10 è una nota di stima del settore, non un metodo standard di misura.
- Un'apertura esattamente della dimensione minima segue le parole del metodo stesso ("not exceeding", "less than"). Le dimensioni entro 2 parti su 10 000 da essa contano come esattamente quella.
- Con un metodo, la superficie laterale netta del file per un muro e la superficie netta di un solaio o soffitto seguono il metodo, e l'insieme di quantità ne riporta il nome. Le superfici lorde e i volumi nel file restano come disegnati.

**Note su questo metodo**, sotto il selettore, dice cosa lascia aperto ciascuna fonte. **Open the source** apre il documento.

### Il metodo di misura del tuo ufficio

Un file di metodo è un JSON nel formato `cadcraft-measurement-method`. Ogni valore in esso indica l'articolo da cui deriva; un valore senza articolo viene rifiutato. Il file viene controllato quando lo carichi: un campo sbagliato viene indicato per nome, e nulla viene usato da un file che non supera il controllo. Una volta scelto, il file viene salvato nel progetto, quindi il progetto si apre allo stesso modo su un altro computer. Il suo id è un nome semplice a tua scelta (non può essere l'id di un metodo che l'app fornisce).

## Mattoni, blocchi e malta

**Wall types: takeoff data** conta le unità e la malta di ogni tipo di muro la cui unità ha una lunghezza e un'altezza (vedi [Give a type its takeoff data](topic:wall-assemblies#give-a-type-its-takeoff-data)). Queste sono le formule, esattamente come calcolate:

- **Unità per superficie di un paramento** = 1 / ((lunghezza dell'unità + giunto) × (altezza dell'unità + giunto)). Un mattone di 215 × 65 mm con giunto di 10 mm: 1 / (225 × 75 mm) = 59,26 per m².
- **Unità in larghezza attraverso un paramento** = (spessore del paramento + giunto) / (larghezza dell'unità + giunto), arrotondato a un numero intero, almeno 1. Un paramento di 102,5 mm di mattoni da 102,5 mm è 1; un muro di 215 mm degli stessi mattoni è 2.
- **Unità** = unità per superficie × unità in larghezza × la superficie netta della faccia del muro, sommata sui paramenti in muratura del tipo.
- **Unità da ordinare** = unità × (1 + scarto % / 100), arrotondato per eccesso a un'unità intera. Lo scarto è quello inserito sul tipo; se non ne è inserito, quello del metodo, se ne dichiara uno; altrimenti 0%.
- **Malta** = superficie netta × spessore del paramento, meno il volume delle unità (unità × lunghezza × altezza × larghezza), poi più la percentuale extra inserita sul tipo per fori o perforazioni, poi più l'eventuale tolleranza del metodo. Richiede la larghezza dell'unità.

Cosa si assume: ogni paramento in muratura di un tipo è costruito con l'unica unità del tipo; un paramento più spesso di una larghezza di unità viene contato come quel numero di larghezze di unità, ciascuna come un paramento posato in lunghezza, quindi i mezzi mattoni, i chiusini e le forme speciali non vengono contati a parte; dove nessuno strato è contrassegnato come costruito con l'unità, si prendono come paramenti gli strati del nucleo, e la nota sopra la tabella lo dice. **Amount** è la tariffa per ciò a cui la tariffa si riferisce, che ora può anche essere un'unità da ordinare, 1000 unità da ordinare o un m³ di malta.

Le marche sono il tag IFC degli elementi: cambiane una in **Properties** (Tag) e l'abaco la segue. Per ogni modello IFC, disegnato o no, [Add up quantities, list elements and schedule spaces](topic:quantity-totals) somma qualunque proprietà.

## Quote

La pianta mostra la lunghezza di ogni muro disegnato lungo la sua faccia esterna (un muro interno: lungo una faccia) e, per un muro con porte o finestre, una catena dagli angoli a ciascuna apertura. {{ui:Dimensions}} nella barra del modello le nasconde e le mostra di nuovo.

## Salva la pianta come PDF

1. Mostra il livello che vuoi e imposta le unità nel pannello **Levels**.
2. Clicca su {{ui:Print}} nella barra del modello.
3. BimCraft salva "<file> — <level>.pdf": la pianta in bianco e nero alla più grande scala standard che entra nella pagina (1/4" = 1'-0", 1/8" = 1'-0" … su Letter in piedi e pollici; 1:50, 1:100 … su A4 in millimetri), con i muri riempiti, porte, finestre, nomi e superfici dei locali, quote, e una striscia del titolo con il livello, il file, l'altezza di taglio, la data e la scala.

Il PDF è disegnato come linee e testo, quindi resta nitido a ogni zoom e il suo testo si può cercare.

## Da sapere

- Gli abachi elencano ciò che hanno disegnato gli strumenti di disegno. Porte e finestre di un altro programma compaiono invece in Quantity totals.
- Per fare il preventivo, consegna le quantità a TakeoffCraft: vedi [Quantities to TakeoffCraft](topic:takeoff). Il download CSV resta per un foglio di calcolo.
