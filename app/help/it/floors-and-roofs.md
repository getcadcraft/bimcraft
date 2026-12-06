---
title: Locali, solai, soffitti e coperture
summary: I locali nascono dai muri che li chiudono; dai a un locale o all'intero edificio un solaio e un soffitto, e metti una copertura a padiglione o a capanna sui muri. Seguono tutti quando i muri si spostano.
keywords: locale, locali, spazio, superficie, perimetro, solaio, soletta, sottofondo, soffitto, copertura, copertura a padiglione, copertura a capanna, pendenza, sbalzo, gronda, colmo, compluvio, 6/12
from: 20a6a03e
---

## Cosa farai

Completa l'involucro dell'edificio. I locali nascono da soli dai muri; solai, soffitti e copertura richiedono un clic ciascuno. Poiché sono ricavati dai muri, seguono quando i muri si spostano.

## Locali

Ogni spazio chiuso dai muri disegnati è un locale. Compare non appena l'ultimo muro lo chiude, con un numero (101, 102 … al primo livello, 201 … al successivo) e un nome (**Room 1**, **Room 2** …), e la sua superficie compare al centro della pianta.

- Con {{ui:Select}} attivo, clicca dentro un locale per selezionarlo. In **Properties** cambia il suo **Name** (per esempio `Kitchen`) e il suo **Number**; superficie e perimetro sono mostrati.
- Elimina un muro tra due locali e diventano uno; disegna un muro attraverso un locale e diventa due. Un locale mantiene il nome e il numero mentre i muri attorno ad esso si spostano.
- Un locale non può essere eliminato da solo: è lo spazio che fanno i muri.

Le superfici sono misurate all'interno delle facce dei muri. I locali sono salvati come spazi IFC con la loro superficie di pavimento, il perimetro, l'altezza e il volume, così gli abachi li leggono (vedi [Add up quantities, list elements and schedule spaces](topic:quantity-totals)).

## Solai

1. Clicca su {{ui:Floor}}. (La sua prima casella ha anche **Raised or sunk area**, per una pedana o una parte ribassata di un solaio che hai: vedi [Floors of any shape, raised and sunk areas, openings and ramps](topic:floors-by-outline-and-ramps).)
2. Scegli **This room** oppure **The whole building**, il **Kind** (solaio in legno o soletta in calcestruzzo) e il suo spessore.
3. Punta dentro un locale (o un punto qualunque dentro l'edificio). Ciò che il solaio coprirebbe viene evidenziato con la sua superficie.
4. Clicca. La parte superiore del solaio è il pavimento del livello; scende del suo spessore. Un solaio dell'intero edificio raggiunge le facce esterne dei muri.

## Soffitti

1. Clicca su {{ui:Ceiling}}.
2. Scegli **This room** oppure **The whole building**, e la sua **Height** sopra il pavimento.
3. Punta dentro e clicca.
4. Per vederlo dal basso, con la sua griglia e le luci, passa la pianta alla sua pianta del soffitto: vedi [Views, view ranges and your own sheets](topic:views-and-sheets).

### Un soffitto per contorno, e un soffitto in ogni locale

- **Per contorno.** Nella prima casella dello strumento Ceiling scegli **By outline** (oppure apri il menu degli strumenti aggiuntivi e scegli **Ceiling by outline**). Clicca sugli angoli del soffitto nella pianta, dove vuoi (una parte di un locale, un soppalco, un locale tecnico sopra un corridoio); clicca di nuovo sul primo angolo, fai doppio clic oppure premi {{key:Enter}} per finire, Backspace riprende l'ultimo angolo e {{key:Esc}} ricomincia. L'altezza è la casella **Height**: quanto l'intradosso del soffitto è sopra il pavimento del livello. Un soffitto per contorno è un IfcCovering CEILING come gli altri: selezionalo e cambia altezza, spessore o griglia in **Properties**, oppure scegli **Draw the outline again**. Un locale sotto di esso è alto quanto il soffitto.
- **Riempi i locali.** Il pulsante **Fill the rooms** dello strumento Ceiling mette un soffitto all'**Height** in ogni locale del livello che ancora non ne ha, in un unico passo (un Undo le rimuove tutte). Un locale che ha già un soffitto lo mantiene, e lo dice quando ogni locale ne ha già uno.
- Un soffitto per contorno resta dove l'hai disegnato quando i muri si spostano; un soffitto per locale o per edificio segue i muri.

### La pianta del soffitto e una griglia di controsoffitto

Il lavoro sui soffitti ha una vista propria. Nel gruppo View scegli **Ceiling plan** nel secondo elenco: il riquadro della pianta mostra il livello dal basso, e nella barra degli strumenti compare un gruppo **Ceiling** di strumenti: **Ceiling**, **Ceiling by outline**, **Fill the rooms** e **Ceiling grid**. Torna a **Floor plan** e il gruppo scompare; gli strumenti della pianta di piano restano com'erano.

Per realizzare un controsoffitto con pannelli:

1. Metti un soffitto nel locale: **Fill the rooms**, oppure **Ceiling by outline**.
2. Scegli **Ceiling grid**. Nella sua riga scegli la dimensione del pannello: 600 × 600, 600 × 1200, 2' × 2', 2' × 4', oppure **Custom size** e digita **Panel width** e **Panel length**. Digita un **Grid angle** in gradi se la griglia deve essere inclinata.
3. Clicca sul soffitto nella pianta del soffitto, nel punto in cui dovrebbe essere un angolo di pannello. La griglia parte da lì e i pannelli compaiono subito. I pannelli tagliati dal bordo del soffitto sono contrassegnati con una sottile linea diagonale, così vedi quali sono tagliati. Ogni clic è un passo di annullamento; clicca di nuovo per spostare l'inizio della griglia.

Gli stessi pannelli sono disegnati sulle tavole della pianta del soffitto. Un soffitto conserva la sua griglia nel file (come semplici proprietà del soffitto), quindi c'è ancora quando riapri il progetto. Seleziona il soffitto per vedere, cambiare o cancellare la griglia in **Properties**: **Pattern**, la dimensione personalizzata, **Grid angle**, **Grid origin** (con **Center the grid** per cancellare un inizio selezionato) e **Panels**, il conteggio dei pannelli interi e tagliati. Le apparecchiature luminose si posano dalla Libreria con **Mount: ceiling**, e compaiono nella pianta del soffitto.

### Soffitti tesi

Un soffitto teso è una pellicola saldata da strisce, tesa su un profilo lungo le pareti. Seleziona un soffitto e imposta **Ceiling type** su **Stretch ceiling** in **Properties**. Un soffitto teso non ha una griglia di pannelli; le sue impostazioni sono **Film width** (3,20 m all'inizio), **Shrink allowance** (7 %), **Profile bar length** (2,50 m), **Drop below the structure** (50 mm) e **Strips run**. Scegliere **Plain or panel grid** lo riporta a un soffitto normale.

Cosa mostrano Properties e l'abaco **Stretch ceilings**:

- **Strisce di pellicola e giunte.** Le strisce sono posate a fasce della larghezza della pellicola lungo gli assi del soffitto (il **Grid angle** le ruota). **Strips run: Fewest strips** sceglie la direzione che richiede meno strisce; quando entrambe ne richiedono lo stesso numero, quella con le giunte saldate più corte. Oppure scegli **Along x** o **Along y** tu stesso. Un locale più stretto della pellicola ha una striscia e nessuna giunta. Esempio: 5,00 × 4,00 m con pellicola da 3,20 m sono 2 strisce in entrambi i casi; lungo y la giunta è di 4,00 m, lungo x di 5,00 m, quindi Fewest strips va lungo y con una giunta di 4,00 m.
- **Pellicola da ordinare.** La somma dei rettangoli di delimitazione delle strisce (larghezza × lunghezza), **meno** la percentuale di restringimento: la pellicola viene tagliata più piccola del soffitto e tesa per adattarsi. Il locale 5,00 × 4,00 m: 20,00 m² di strisce × (1 − 7 %) = 18,60 m².
- **Profilo a parete.** La lunghezza attorno al contorno e attorno a ogni pilastro o altro foro, e le barre: quella lunghezza divisa per la lunghezza della barra, arrotondata per eccesso (18,00 m con barre da 2,50 m sono 8 barre).
- **Angoli.** Gli angoli interni sono quelli dove il locale si volta verso l'interno, come ciascun angolo di un rettangolo (4); gli angoli esterni si voltano nell'altro senso, come l'angolo interno di un locale a L (un rettangolo: 4 e 0; una L: 5 e 1). Un pilastro nel locale aggiunge 4 angoli esterni. I punti su un muro dritto non ne aggiungono.
- **Piattaforme.** Una per ogni apparecchio appeso al soffitto all'interno del soffitto e fuori da ogni pilastro: ogni luce fatta con lo strumento Electrical (plafoniere, faretti, lineari, di emergenza e di uscita) e gli altri dispositivi che vi mette sopra (sensori di movimento, rilevatori di fumo e di calore, scatole di derivazione). Spostane uno fuori dal locale e il conteggio scende. Le bocchette dell'aria e gli apparecchi importati da altri programmi non vengono contati.
- **Altezza finita.** L'**Height** del soffitto sopra il pavimento.

Nella pianta del soffitto le giunte saldate sono disegnate come linee tratteggiate dove si collocherebbe la griglia dei pannelli; cambia **Strips run** e cambiano. Le impostazioni sono conservate nel file come semplici proprietà del soffitto. Non coperto: soffitti su due livelli, profili curvi e pellicola stampata; i locali con muri curvi non vengono verificati.

## Una copertura

1. Sul livello i cui muri sostengono la copertura, clicca su {{ui:Roof}}.
2. Digita la **Pitch** come salita su 12 (`6/12`) o in gradi (`30`), e l'**Overhang**.
3. Scegli gli **Ends**: **Hip roof** (ogni lato è in pendenza), **Gables on the short sides** o **Gables on the long sides** (un edificio con quattro lati), oppure **Shed**.
4. Punta dentro l'edificio: la gronda e il colmo compaiono nella pianta. Clicca.

La copertura poggia sopra i muri, sul livello sopra di essi, e il suo intradosso incontra la faccia esterna dei muri. I frontoni sono riempiti con un muro di timpano spesso quanto il muro sottostante. Un edificio a L, a T o a U riceve una copertura a padiglione le cui ali si incontrano in compluvi.

## Un solaio costruito con travetti

Un solaio non deve essere una soletta piena. In **Properties** (oppure nella riga dello strumento Floor) imposta **Construction** su **Framed: joists**: il solaio è allora costituito da un tavolato su travetti. Il suo spessore è quello del tavolato e dei travetti insieme, così ogni sezione, abaco e altezza di locale che legge lo spessore del solaio resta corretto.

- **Joist depth**, **Joist spacing** (da asse ad asse), **Joists run at** (la direzione, in gradi dall'asse x; la direzione iniziale attraversa il lato più corto), **Sheathing** e **Joist width**.
- I valori iniziali (interasse 16 pollici oppure 400 mm, larghezza del travetto 1,5 pollici oppure 38 mm, tavolato da 3/4 pollici, un'altezza che rende il solaio spesso 10 pollici) sono nostri, **non tratti da una norma**: digita i tuoi in ogni casella. Niente qui verifica una luce o una resistenza.
- **Joists in 3D** disegna ogni travetto come un suo solido; senza di esso la zona dei travetti è un unico blocco sotto il tavolato, quindi una sezione mostra ancora due strati.
- Properties conta i travetti e la loro lunghezza totale, e il file porta questi dati nelle quantità del solaio (`CadCraft_FloorFrameQuantities`: numero di travetti, lunghezza dei travetti, superficie del tavolato, volume dei travetti). Un foro praticato nel solaio taglia i travetti che lo attraversano. I solai dei generatori Dome usano la stessa costruzione.
- **Concrete slab** riporta il solaio a un unico solido.

Un'apertura di ispezione può essere tagliata in un soffitto o in un solaio: vedi [Access hatches in ceilings and floors](topic:access-hatches).

## Solai in travi e blocchi

Un piano terra può essere costruito con travi prefabbricate, blocchi di riempimento tra di esse e un getto di completamento sopra. In **Properties** imposta **Construction** su **Beam and block**. Il solaio resta un'unica soletta: il suo spessore è il getto più la trave o il blocco più alto, così ogni sezione, abaco e altezza di locale che lo legge resta corretto.

**Questo conta e disegna. Non verifica la luce, il carico o l'inflessione: lo fanno le tabelle del produttore delle travi.** Ogni valore iniziale è nostro, **non tratto da un produttore o da una norma**: trave di 125 di larghezza e 150 di altezza, appoggio di 100 a ciascuna estremità, blocco di 440 tra gli interassi, 215 lungo la trave e 100 di altezza, getto di 50, striscia minima per blocchi tagliati 50, lunghezze d'ordine a passi di 50 (tutto in mm; i valori in pollici arrotondati in piedi e pollici). Digita i tuoi sopra ciascuno.

- **Cosa si posa.** Le travi vanno come indica **Beams run at** (gradi dall'asse x; la direzione iniziale è attraverso il lato più corto, quindi le travi coprono la distanza più breve). Sono posate con interassi di una larghezza di trave più una lunghezza di blocco. **First beam's center from the edge** (il valore iniziale è metà larghezza della trave) è misurato dal bordo basso della scatola del contorno, attraverso le travi; a 90 gradi quel bordo è quello con la x maggiore. Ogni trave è tagliata sul contorno e dove la sua linea di mezzeria incontra un'apertura, quindi un vano scala che attraversa tre travi le taglia in due.
- **Cosa si conta.** Le travi per lunghezza da ordinare: la lunghezza tagliata più l'appoggio a entrambe le estremità, arrotondata per eccesso al passo. I blocchi in ogni campata tra due travi vicine: la lunghezza della campata divisa per la larghezza del blocco; quelli interi, e un blocco tagliato per ciò che resta. La striscia tra l'ultima trave e il bordo: una larghezza libera pari alla striscia minima o superiore (e inferiore a un blocco) sono blocchi tagliati, tutti contati come tagliati; una più stretta viene riempita di getto fino a tutta l'altezza. Il **Topping** è la superficie del solaio per lo spessore del getto più quelle strisce riempite. Il **peso** al metro quadro è un valore massimo: una trave è considerata con la sua larghezza piena per la sua altezza, un blocco tagliato come uno intero.
- **Solaio 5,00 per 4,00 m, valori iniziali.** Le travi vanno nel senso dei 4,00 m: 9 travi, ciascuna ordinata a 4,20 m (4000 + 2 x 100); 8 campate di 18 blocchi interi e 1 tagliato, e la striscia di 355 mm al bordo come 19 tagliati: 144 interi, 27 tagliati; getto 1,000 m3. Imposta la direzione a 0 e le travi vanno nel senso dei 5,00 m: 7 travi ordinate a 5,20 m.
- **Travi in 3D** disegna ogni trave come un suo solido; senza di esso la zona trave-blocco è un unico blocco sotto il getto.
- **Catalogo.** **Load a catalog...** legge un file CSV: una prima riga con i nomi delle colonne `name`, `beamWidth`, `beamDepth`, `blockLength`, `blockWidth`, `blockDepth` e, se vuoi, `maxSpan` (in qualsiasi ordine, con maiuscole qualsiasi, `,` o `;` come separatore, dimensioni in mm, al massimo 500 righe). Per esempio:

```
name,beamWidth,beamDepth,blockLength,blockWidth,blockDepth,maxSpan
A,100,150,440,215,100,4500
B,125,175,440,215,140,3500
C,150,200,500,215,140,6000
```

  Una riga che non si può leggere viene esclusa e viene mostrato il suo numero di riga; le righe buone vengono caricate. Scegli una riga e le impostazioni cambiano e i conteggi seguono. Se una riga ha un `maxSpan`, Properties dice quante travi sono più lunghe di esso; nient'altro viene verificato. Le righe sono conservate solo in questo browser, non nel progetto: il solaio mantiene le impostazioni scelte, non l'elenco.
- Properties mostra le travi per lunghezza da ordinare, i blocchi interi e tagliati, il getto in m3 e il peso. Il file porta questi dati nell'insieme di proprietà e nelle quantità del solaio (`CadCraft_FloorFrame`, `CadCraft_FloorFrameQuantities`). L'abaco **Beam-and-block floors** li elenca per ogni solaio, con una seconda tabella di travi per lunghezza su tutto il progetto.
- Una versione precedente del programma apre un file del genere e mostra il solaio come una semplice soletta.
- Non ancora fatto: travi doppie sotto i muri, rifilatura delle travi attorno ad aperture grandi, blocchi isolanti come strato a sé.

## Cambiali

Seleziona un solaio, un soffitto o una copertura (nella vista 3D, nell'albero del modello, oppure una copertura cliccando dentro il suo contorno sul livello superiore) e cambialo in **Properties**: il tipo di solaio, lo spessore e quanto sta in alto il suo piano rispetto al livello; l'altezza di un soffitto, lo spessore e il **Pattern** (la griglia che una pianta del soffitto disegna su di esso: nessuna, 600 × 600, 600 × 1200, 2' × 2', 2' × 4' oppure una dimensione personalizzata, con il suo angolo, il suo punto d'inizio e un conteggio dei pannelli); la pendenza di una copertura, lo sbalzo, le estremità e lo spessore. Ogni modifica è un passo di annullamento.

## Dai a un solaio, a un soffitto o a una copertura un tipo con strati

Un solaio, un soffitto e una copertura possono avere un **tipo**, come un muro: una stratigrafia con un nome, ciascuno strato con il suo materiale e il suo spessore reale.

- **Quando lo posi.** Gli strumenti Floor, Ceiling, Roof e Draw floor hanno un elenco **Type** nella loro riga. **No type** lo posa come prima, con il suo spessore. Un tipo lo posa spesso quanto la somma dei suoi strati.
- **Dopo.** Seleziona il solaio, il soffitto o la copertura e scegli **Type** in Properties. L'elemento resta lo stesso elemento: la sua posizione, il suo locale e i suoi dati vengono mantenuti e nulla viene ridisegnato. Cambiano solo il suo tipo, il suo spessore e il suo materiale. È così che un elemento allo stadio di schizzo diventa sviluppato: sostituisci il suo tipo generico con uno reale.
- **Modifica il tipo…** apre l'editor dei tipi su quel tipo: strati dall'**alto** verso il basso, il nucleo, la funzione di ciascuno strato e l'etichetta LOD del tipo. Salvare cambia ogni elemento del tipo in un unico passo, e un Undo lo riporta indietro. Modificare un tipo di partenza salva una copia come tuo tipo.
- Mentre un elemento ha un tipo, il suo **Thickness** è quello del tipo e non si può digitare. Scegli un altro tipo, oppure **No type**, per cambiarlo.

I tipi di partenza sono un tipo **generico** per ciascuno (uno strato del materiale generico, etichettato LOD 200) e due tipi stratificati (etichettati LOD 300): un solaio in travetti di legno e un solaio in calcestruzzo con massetto; una copertura in legno e una copertura piana in calcestruzzo; un soffitto in cartongesso e un soffitto sospeso in piastrelle. Sono valori di partenza, non costruzioni collaudate: verifica gli strati prima di farvi affidamento.

L'abaco **Layers: area and volume** elenca ogni strato di ogni tipo in uso; vedi [Schedules, dimensions and PDF](topic:plan-schedules-and-pdf). I tipi di solaio, copertura e soffitto viaggiano tra progetti in un pacchetto di tipi o come elemento della Libreria; vedi [Type packs](topic:type-packs).

## Da sapere

- Spostare, aggiungere o eliminare muri rifà i locali, i solai, i soffitti e la copertura sopra di essi.
- Una copertura si adatta a qualsiasi contorno. Per dare a ciascun muro la propria pendenza, un frontone o una falda a capanna, un cordolo rialzato, una gronda e un sottogronda, oppure per disegnare una singola falda, vedi [Roofs: a pitch for each wall, gables, sheds and roof planes](topic:roofs).
- {{key:Delete}} elimina un solaio, un soffitto o una copertura selezionati.
