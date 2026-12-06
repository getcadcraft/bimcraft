---
title: Modifica un muro, una porta o una finestra
summary: Clicca su un muro, una porta o una finestra disegnati e cambia il suo tipo, la dimensione, l'altezza o la posizione in Properties, oppure trascinalo nella pianta; ogni modifica è un passo di annullamento.
keywords: clicca su una figura, digita una quota, quota temporanea, distanza esatta, squadra, squadrato, 90, angolo retto, obliquo, angolo, ortho, dimensione del locale, faccia interna, faccia esterna, misura da, distanza di spostamento, distanza digitata, curvo, arco, altezza dell'arco, raggio, linea di posizione, allineamento, modifica, proprietà, tipo di muro, spessore, lunghezza, altezza, scostamento base, sommità, piano, inverti, esterno, dimensione della porta, dimensione della finestra, davanzale, distanza, sposta, presa, trascina, cambia tipo, più elementi, crea simile, distanza di staccatura
from: 2189c3e2
---

## Cosa farai

Modifica ciò che hai disegnato: scegli un muro, una porta o una finestra, poi digita un nuovo numero in **Properties** oppure trascinalo nella pianta. La pianta e la vista 3D seguono, gli angoli si riuniscono di nuovo, e porte e finestre restano nei loro muri.

## Modificare un muro

1. Con {{ui:Draw}} attivo e {{ui:Select}} attivo, clicca sul muro nella pianta (oppure nella vista 3D).
2. **Properties** mostra una casella con i valori del muro. Cambiane uno e premi {{key:Enter}}:
   - **Wall type**: un altro dei tipi di partenza. Lo spessore e gli strati cambiano con esso.
   - **Thickness**: uno spessore qualsiasi. Il tipo mantiene gli altri strati e il suo strato principale (i montanti o il blocco) assorbe la differenza, per esempio "Exterior 2×6, 200 mm".
   - **Measure from**: **Center line**, **Inside face** o **Outside face**. **Length** e **Room size** leggono e impostano a partire da questo. La faccia esterna è ciò che mostrano le quote della pianta.
   - **Length**: l'estremità del muro si sposta lungo la sua linea. Il muro unito a quella estremità si sposta squadrato rispetto a sé stesso e mantiene il suo angolo.
   - **Room size** (quando c'è un muro parallelo attraverso il locale): digita la dimensione che desideri. Questo muro si sposta squadrato e i muri uniti si allungano per seguirlo.
   - **Move square**: digita di quanto spostare il muro squadrato rispetto a sé stesso: un numero positivo lo sposta verso l'esterno, uno negativo verso l'interno.
   - **Angle to joined wall**: l'angolo rispetto al muro unito al suo inizio. Digita 90 per renderlo squadrato. Un muro non unito a nulla mostra **Direction**, in gradi a partire da est.
   - {{ui:Square up}}: riporta i muri collegati a questo ad angoli retti, lungo la direzione in cui corre la maggior parte della loro lunghezza. Lavora sull'intero locale o sul layout collegato, qualunque dei suoi muri tu scelga. Un muro più di 10 gradi lontano da un angolo retto resta com'è, quindi uno impostato a 45 gradi è al sicuro. Un {{ui:Undo}} riporta tutto indietro.
   - **Wall height**: **Up to the level above** segue quel livello, **Up to Level 3** (e qualunque livello più in alto) crea un muro che attraversa i livelli intermedi; digitare un'altezza imposta quanto sopra o sotto quel livello sia la sommità. **Fixed height** mantiene il numero che digiti. **Runs through** elenca i livelli che un muro del genere attraversa: è disegnato più chiaro nelle loro piante, i locali lì si chiudono contro di esso, e da quelle piante si possono inserire porte e finestre al suo interno. Viene spostato e rimodellato al livello da cui parte.
   - **Base offset**: quanto sopra il livello inizia il muro. La sua sommità resta dov'era.
   - **Outside**: {{ui:Flip}} porta gli strati esterni sull'altra faccia.
   - **Location line**: **Center line**, **Outside face**, **Inside face**, **Left face** o **Right face**. Cambiarla non sposta nulla. Più tardi, quando il muro diventa più spesso (per tipo o con **Thickness**) o si inverte il suo esterno, la linea di posizione resta ferma e il muro cresce o si inverte attorno a essa. Un muro dritto che la incontra in un angolo la segue, così l'angolo resta chiuso. La linea di posizione del muro selezionato è disegnata tratteggiata nella pianta. Scegli più muri per impostarla su tutti.
   - **Arc height** (muri curvi): quanto il centro si scosta da una linea retta. 0 lo rende dritto; un valore negativo lo curva dall'altra parte. Il raggio è mostrato accanto.
3. Ogni modifica è un passo in **Changes**; {{ui:Undo}} la annulla.

## Clicca su una figura e digitala

Scegli un muro e le sue figure diventano campi. La pianta mostra la distanza dal muro al muro parallelo più vicino su ciascun lato (e la lunghezza del muro, quando le lunghezze della pianta sono disattivate); le quote di lunghezza che la pianta già disegna accanto a ogni muro funzionano allo stesso modo.

1. Clicca sulla figura. Si apre un campo bianco su di essa.
2. Digita la lunghezza che desideri, nelle unità scelte sulla barra degli strumenti (`3000`, oppure `10'-0"` in un disegno in piedi e pollici), e premi {{key:Enter}}. {{key:Esc}}, oppure un clic altrove, lo lascia com'era.
3. Una **distanza** sposta il muro squadrato rispetto a sé stesso e i muri uniti lo seguono, così gli angoli restano chiusi; l'altro muro resta dov'è. Una **lunghezza** sposta l'estremità del muro, come fa la casella **Length**.

Le figure leggono e impostano ciò che indica **Measure from** (per impostazione predefinita la linea di mezzeria; vedi sopra). Un solo passo di annullamento. Un muro bloccato, o uno tenuto fermo da un vincolo, rifiuta con il messaggio che spiega il motivo.

## Trascina un muro nella pianta

Quando un muro è selezionato, mostra tre maniglie: un quadrato a ogni estremità e un cerchio al centro.

- Trascina un'estremità per allungare, accorciare o ruotare il muro. Si aggancia come lo strumento Wall, e si allinea squadrato al muro unito all'altra estremità quando sei entro 3 gradi; {{key:Shift}} lo mantiene sugli assi della pianta.
- I muri uniti all'estremità che trascini mantengono il loro angolo: le loro estremità scorrono lungo le loro linee per incontrare la nuova linea del muro, così nulla diventa inclinato. Tieni premuto {{key:Mod}} per un trascinamento libero (l'estremità del muro unito viene con la tua e quel muro ruota), oppure {{key:Alt}} per rompere le unioni di questo muro.
- Trascina il centro per spostare l'intero muro squadrato rispetto a sé stesso, in qualunque direzione trascini. I suoi angoli scorrono lungo i muri uniti, così quei muri mantengono il loro angolo.
- Tieni premuto {{key:Mod}} mentre trascini il centro per uno spostamento libero, quando vuoi davvero rompere l'angolo. {{ui:Square up}} lo riporta indietro.
- Mentre una maniglia è tenuta, digita una distanza e premi {{key:Enter}} (o lascia andare): il muro va esattamente così lontano, nel modo in cui lo trascinavi, e il numero compare accanto al muro mentre digiti. Funziona anche nel layout a nastro. {{key:Esc}} annulla lo spostamento.
- Un muro curvo selezionato mostra maniglie alle estremità e una maniglia tonda al centro del suo arco. Trascina la maniglia tonda per curvarlo.
- Porte e finestre restano nel muro. Un muro troppo corto per ciò che contiene viene rifiutato con "It doesn't fit in that wall."

## Modificare una porta o una finestra

1. Clicca sulla porta o sulla finestra nella pianta.
2. In **Properties**: **Type** (un'altra porta o finestra dello stesso tipo), **Width**, **Height**, **Sill** (per le finestre), **From the start** e **From the end** (la distanza da ciascuna estremità della faccia del muro fino al suo bordo), **Hinges** {{ui:Flip}} (porte a un battente e finestre a battente; le porte scorrevoli, a scomparsa, a fienile e pieghevoli dicono invece **Opens to**; le finestre fisse, a ghigliottina e a quadro e le porte doppie non ne hanno), e **Swings to** (porte) oppure **Frame side** (finestre) {{ui:Flip}}.
3. Oppure clicca nel punto della **Picture** in Properties in cui dovrebbero trovarsi i cardini e la direzione di apertura: vedi [Doors and windows](topic:doors-and-windows).
4. Oppure trascinala lungo il suo muro, o su un altro muro: vedi [Doors and windows](topic:doors-and-windows).

## Disegnarne un'altra uguale

Hai disegnato un muro in blocchi, alto 2,7 m, sulla sua faccia interna, e ne vuoi altri tre? Selezionalo e premi {{ui:Create similar}} (in **Properties**, nella barra del modello, oppure {{key:Shift}}+{{key:C}}). Lo strumento che disegna quel tipo di elemento parte con le impostazioni di quello selezionato, e la riga di stato dice cosa è stato ripreso:

- **Wall**: tipo, altezza (oppure "fino al livello successivo"), linea di posizione (centro, faccia interna, faccia esterna), lato esterno e dritto o curvo.
- **Door** e **Window**: tipo, larghezza, altezza, il davanzale di una finestra, il lato dei cardini e il lato di apertura.
- **Floor**: tipo, spessore, se copre un solo locale o l'intero edificio, soletta o a telaio.
- **Column**: forma, dimensione o profilo in acciaio, materiale, scostamento alla base, e la sua altezza oppure "fino al livello successivo".
- **Beam**: calcestruzzo, legno o profilo in acciaio, dimensione e la sua sommità.

Poi disegna come al solito. Le impostazioni restano come sono state riprese finché non le cambi, come se le avessi impostate a mano. {{key:Esc}} esce dallo strumento, e {{ui:Undo}} annulla solo ciò che hai disegnato.

Non si avvia nulla quando non è selezionato niente, quando sono selezionati un muro e una porta (o due tipi qualunque) insieme, oppure quando l'elemento proviene da un file creato con un altro programma. Un locale, un soffitto o una copertura non hanno ancora impostazioni da copiare, e una porta o una finestra posata dalla Libreria viene posata di nuovo dalla Libreria.

## Cambiare più elementi insieme

Seleziona più muri (o più porte, o più finestre) con {{key:Shift}}+clic oppure {{key:Mod}}+clic. **Properties** offre ciò che condividono: **Change type…**, l'altezza, la dimensione. Una modifica li imposta tutti, e un solo {{ui:Undo}} annulla tutto.

## Da sapere

- I numeri si mostrano nelle {{ui:Units}} scelte sulla barra degli strumenti.
- Muri, porte e finestre creati da altri programmi mostrano i loro dati IFC in **Properties** come prima, senza questa casella.
