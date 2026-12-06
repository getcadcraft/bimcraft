---
title: Forme di muro, divisione, distanza, allungamento e blocco
summary: Disegna muri come rettangolo, poligono, arco, su linee scelte o attorno a un contorno; dividili, togline un pezzo, traslali, allungali a scatola, allineali e bloccali tra loro, a una quota o a una linea di griglia. Ogni modifica mantiene i muri uniti ed è un solo passo di annullamento.
keywords: cambia tipo, scambia tipo, riassegna tipo, cosa si è spostato, lod, livello di sviluppo, stile di giunto, sguincio, squadratura, smusso, giunti dei muri, successivo, attraversa, non consentire giunto, consenti giunto, priorità dello strato, nucleo, priorità, giunzione, rettangolo, rettangolo ruotato, poligono, inscritto, circoscritto, arco, centro, arco tangente, scegli linee, tab, traccia, contorno, bacchetta magica, dividi, dividi con spazio, spazio, elimina segmento, ricongiungi, distanza, copia, allungamento a scatola, selezione a rettangolo, allunga, allinea, blocca, lucchetto, vincolo, blocca quota, modifica quota, griglia, blocca alla griglia, sposta linea di griglia, offset di posizionamento, giunto disattivato, autoportante, cresci da, misura da, linea di mezzeria, faccia interna, faccia esterna, scollega, alt, linea di mezzeria
from: c4369627
---

## Cosa farai

Crei e cambi muri con le ricette dello strumento muro. Ognuna termina come disegnare un muro per i suoi angoli: gli angoli si uniscono da soli, i giunti sono salvati nel file, e l'intera modifica è un passo in **Changes** che {{ui:Undo}} riporta indietro. I muri mantengono la loro identità: un muro che dividi, traslato o allungato resta lo stesso muro, con le sue porte, finestre e quote.

## Disegna un rettangolo, un poligono o un arco

Con {{ui:Draw}} attivo, apri {{ui:Shapes}} nel gruppo Draw (oppure scegli una forma nell'elenco **Shape** della riga Wall). La riga Wall mostra il tipo di muro, il riferimento di disegno, il lato esterno e la sommità, come per lo strumento {{ui:Wall}}. Poi clicca, oppure digita i punti (x,y · @dx,dy · @lunghezza<angolo o una lunghezza lungo il puntatore):

- **Rectangle**: due angoli opposti. Quattro muri, quattro giunti d'angolo, un passo.
- **Rotated rectangle**: dove inizia e finisce il primo lato (questo ne imposta la rotazione e la lunghezza), poi un terzo clic per l'altro lato.
- **Polygon**: il centro, poi un angolo (**Inscribed**) oppure il punto medio di un lato (**Circumscribed**). Imposta prima **Sides** (da 3 a 64).
- **Arc, center**: il centro, l'inizio (che imposta il raggio), la fine. **Way round**: il verso più breve, antiorario o orario. Un arco che percorre più di tre quarti di cerchio viene disegnato come due muri.
- **Tangent arc**: clicca sull'estremità di un muro, poi dove finisce l'arco. L'arco esce dall'estremità del muro nella direzione propria del muro.

Una forma chiusa ha l'esterno verso l'esterno. Disegnata sulla **Outside face** o sulla **Inside face**, la faccia su cui clicchi è quella che resta ferma.

## Muri su linee che hai già

- **Pick lines**: clicca una linea e vi si mette un muro. Premi {{key:Tab}} (oppure tieni {{key:Shift}} mentre clicchi) per prendere l'intera catena di linee unite da un estremo all'altro. Le linee sono le linee di disegno di questa vista, il riferimento di tracciamento e le linee di griglia.
- **Trace outline**: clicca all'interno di un'area chiusa da quelle linee o da muri. I muri girano attorno alla più piccola area attorno al clic.

## Imposta prima di disegnare: distanza e giunto

La riga Wall ha altri due campi, usati dallo strumento {{ui:Wall}} e dalle forme:

- **Offset**: i muri sono disegnati a questa distanza dalla linea su cui clicchi: + alla sua sinistra, − alla sua destra, guardando nel verso in cui disegni.
- **Join**: togli la spunta per disegnare muri autoportanti. Le loro estremità ricevono **Disallow join** e restano libere ovunque vadano (vedi [Cambia un muro](topic:change-a-wall-or-door)).

## Gli stessi strumenti nel nastro agganciato

Nel nastro agganciato la scheda {{ui:Modify}} ha {{ui:Offset}} e {{ui:Split Element}} accanto a {{ui:Move}}, {{ui:Rotate}}, {{ui:Mirror}}, {{ui:Align}} e {{ui:Pin}}. Avviano gli strumenti per i muri di questo argomento: {{ui:Offset}} è la ricetta Offset qui sotto e {{ui:Split Element}} è Split. Quando un muro è selezionato, la scheda {{ui:Modify | Walls}} mostra anche {{ui:Wall Joins}} nel suo gruppo geometria, che avvia lo strumento Join style (clicca un angolo per passare tra Miter, Butt e gli altri stili), e {{ui:Attach Top/Base}} e {{ui:Edit Profile}}. Il pulsante {{ui:Dimension}} nella scheda {{ui:Annotate}} posiziona una quota allineata tra due punti qualsiasi: vedi [Quote sulla pianta](topic:plan-dimensions).

## Dividi, togli un pezzo, ricongiungi

Apri {{ui:Walls}} nel gruppo Edit.

- **Split**: clicca un muro dove va tagliato, oppure digita la distanza dal suo inizio. Vicino a un muro che lo attraversa, il taglio si aggancia al punto in cui si incontrano. Le due parti hanno lo stesso tipo e restano unite da un estremo all'altro. **Gap** lascia uno spazio di quella lunghezza centrato sul taglio. **Free ends** dà invece alle estremità del taglio Disallow join (Settings › BimCraft › Walls › **When a wall is split** imposta quale è spuntato all'inizio). Una porta o una finestra va con la parte in cui si trova; un taglio attraverso di essa viene rifiutato.
- **Delete segment**: clicca dove inizia il pezzo e dove finisce. Una porta nel pezzo va via con esso.
- **Rejoin**: clicca le due parti di un unico muro (in linea, dello stesso tipo). Tornano un unico muro, il primo su cui hai cliccato, con le porte di entrambi.

## Stile di giunto, Disallow join, priorità dello strato

Apri {{ui:Walls}} nel gruppo Edit.

- **Join style**: clicca un angolo dove finiscono due muri diritti. Ogni clic passa allo stile successivo: **Miter** (entrambe le estremità tagliate sulla linea dall'angolo interno a quello esterno, ciò con cui inizia ogni angolo), **Butt** (un muro passa fino alla faccia esterna dell'altro, che si ferma contro il suo lato) e **Square off** (come butt, e il muro che passa termina squadrato; ad angolo retto sembra butt). **Next**, oppure {{key:Tab}}, rende l'altro muro quello che passa. L'elenco **Style** nella barra mostra l'angolo su cui hai cliccato per ultimo. Le stesse due scelte sono nelle **Properties** di un muro: **Join style at start / at end** e **Runs through**. Ogni modifica è un passo in **Changes**. Pianta, corpo 3D, locali e quantità seguono.
- In una T il muro il cui lato viene incontrato passa sempre. Dove due muri si incrociano, un clic (oppure **Continuous where it crosses** nelle Properties) dice quale dei due è continuo; questo decide quale muro ha i suoi strati disegnati attraverso l'incrocio.
- Lo stile appartiene al giunto: resta quando i muri si spostano e va via solo quando va via il giunto (il muro viene eliminato, diviso a quell'estremità, oppure l'estremità riceve Disallow join). Un angolo con un muro curvo, o dove si incontrano tre o più muri, mantiene lo smusso. Un angolo più acuto di circa 30 gradi, o più piatto di circa 150, ricade anch'esso sullo smusso.
- **Disallow join**: clicca vicino a un'estremità di muro. Quella estremità si libera: non si unisce a nulla, ovunque il muro vada, finché non la riclicchi. Le estremità libere sono contrassegnate da una croce mentre lo strumento è attivo. Lo stesso interruttore è **Join at start / Join at end** nelle Properties.
- **Layer priority**: dove si incontrano muri con strati, lo strato più forte taglia quello più debole, così i nuclei si uniscono ai nuclei e una finitura si ferma contro lo strato più forte. Ogni strato ha una priorità da 0 a 999; per impostazione predefinita deriva dalla funzione dello strato (struttura 800, supporto 600, isolante 400, membrana 300, finitura 200, un'intercapedine 100). {{ui:Layer priority}} apre la composizione del muro, dove la colonna **Priority** imposta il numero proprio di uno strato. Gli strati con priorità uguale si fermano l'uno contro l'altro, e una linea viene disegnata solo tra materiali diversi. Lo vedi sulle piante con dettaglio **Medium** o **Fine**, negli angoli, nelle T e negli incroci di due muri diritti; Settings › BimCraft › Walls › **Clean wall layers where walls meet** lo disattiva. Cambia solo ciò che è disegnato dentro i muri: i contorni dei muri e le quantità restano come li dà lo stile di giunto.

## Cambia il tipo di molti muri

Passare dalle piante di schizzo ai disegni esecutivi è soprattutto un cambio di tipo: un muro generico diventa la composizione specifica. Non ridisegni nulla.

1. Scegli i muri (uno, oppure molti con {{key:Ctrl}} o {{key:Shift}}).
2. Nelle Properties, premi **Swap type…** sotto Wall type (oppure apri {{ui:Walls}} nel gruppo Edit e scegli {{ui:Swap type}}, che apre lo stesso elenco). L'elenco si apre dentro le Properties, nel blocco dei muri scelti. Non è una finestra e non copre nulla: la pianta, la vista 3D e la selezione continuano a funzionare mentre è aperto, e segue i muri che scegli.
3. L'elenco mostra ogni tipo di muro con il suo spessore e il suo contrassegno LOD, per esempio "Wall 230 generic, LOD 200" e "230 clay brick, plastered both sides, LOD 300". I tipi che hanno ora i muri scelti sono contrassegnati. Digita in **Find** per restringere: un nome, uno spessore, oppure `lod 300`.
4. Clicca un tipo. Ogni muro scelto cambia in un solo passo, quindi un {{ui:Undo}} riporta indietro l'intero cambio. La piccola x chiude l'elenco.

Ogni muro mantiene la sua linea di posizione. Un muro sulla sua linea di mezzeria cresce da entrambi i lati; un muro la cui linea di posizione è una faccia mantiene quella faccia e cresce nell'altro verso, e i muri uniti ad esso lo seguono agli angoli. I muri bloccati a un muro cambiato lo seguono anch'essi. Porte e finestre restano nei loro muri e vengono ritagliate di nuovo per il nuovo spessore.

Dopo il cambio, l'elenco mostra **What moved**: quanti muri sono cambiati e in che cosa, spessore e LOD prima e dopo, i muri spostati di lato per mantenere la loro linea di posizione, i muri uniti che li hanno seguiti, le porte e finestre ospitate di nuovo, e ogni locale la cui superficie è cambiata, con la sua superficie prima e dopo. La barra di stato dice lo stesso in una riga. Il rapporto si limita a informare; non ferma mai un cambio. Scegliere un tipo in **Properties › Wall type** esegue lo stesso cambio e dà lo stesso rapporto.

Due cose fermano invece un cambio, e allora non si modifica nulla: una porta o finestra che non entrerebbe più nel suo muro (un muro si accorcia dove segue un angolo; rendi prima la porta più stretta o spostala lontano dall'angolo), e un blocco che il cambio romperebbe (un muro bloccato a una linea di griglia tramite la sua linea di mezzeria mentre la sua linea di posizione è una faccia; sbloccalo oppure rimetti la sua linea di posizione sulla linea di mezzeria).

Un assistente connesso a BimCraft può fare lo stesso cambio (strumenti `wall_types_list` e `walls_swap_type`) e riceve lo stesso rapporto.

Il contrassegno LOD di un tipo si imposta nell'editor delle composizioni di muro: vedi [Composizioni di muro](topic:wall-assemblies).

## Distanza e allungamento a scatola

- **Offset**: clicca un muro, poi il lato verso cui spostarlo, oppure digita la distanza. Il muro si sposta squadrato rispetto a sé stesso e i muri uniti ad esso si allungano. Spunta **Copy** per invece una copia parallela (non è unita all'originale).
- **Box stretch**: clicca due angoli di una scatola, poi un punto da cui spostare e un punto dove spostare. Ogni estremità di muro dentro la scatola si sposta; un muro interamente dentro si sposta e vi entrano anche i muri che vi si appoggiano; i muri che attraversano la scatola si allungano.

## Modifica una quota e bloccala

Scegli una quota di riferimento (Annotate › {{ui:Reference dimension}}) e digita il suo valore nelle **Properties**: il muro del suo secondo riferimento si sposta squadrato rispetto a sé stesso, il primo riferimento resta fermo e i muri uniti lo seguono. Spunta **Lock this dimension** per mantenere il valore: quando in seguito uno dei due muri si sposta, l'altro lo segue. Un valore bloccato non si può sovrascrivere finché non togli la spunta.

## Allinea e blocca

**Align and lock**: clicca una faccia di muro (oppure la linea di mezzeria, vicino al centro del muro) o una linea di griglia, poi la faccia del muro da portare su quella linea. Il muro si sposta squadrato su di essa. Spunta **Lock** prima per mantenerli allineati: un lucchetto compare sulla pianta, e quando un muro si sposta l'altro lo segue. Le **Properties** di un muro elencano i suoi **Locks**, ciascuno con **Unlock**.

## Blocca i muri a linee di griglia

Scegli un muro che corre lungo una linea di griglia, oppure la cui estremità vi si trova, e scegli la linea di griglia in **Properties** › **Lock to grid**. Poi scegli la linea di griglia con lo strumento {{ui:Grid}} e digita una distanza in **Move by**: la linea si sposta squadrata rispetto a sé stessa e i muri bloccati ad essa la seguono, insieme ai loro muri uniti, in un solo passo. Un muro bloccato a una linea di griglia non può essere spostato via da essa da solo (sposta la linea, oppure sblocca il muro); una linea di griglia ruotata in modo che un muro bloccato non possa restare squadrato su di essa viene rifiutata. Rinominare la linea mantiene il blocco; eliminarla rimuove il blocco.

## Lunghezza: quale lato tiene e cosa misura

- **Grow from** (Properties di un muro): **Start holds** (si sposta l'estremità), **End holds** (si sposta l'inizio) oppure **Center holds** (si spostano entrambe le estremità di metà). Mentre digiti la Length, la pianta segna il punto che tiene. Il muro unito all'estremità che si sposta si sposta squadrato rispetto a sé stesso e mantiene il suo angolo.
- **Measure from** (accanto a Dimensions sulla pianta, nelle Properties, e in Settings › BimCraft › Walls): la linea di mezzeria, la faccia interna o la faccia esterna. Il campo Length e le quote dei muri della pianta leggono lo stesso valore, quindi concordano. Parte dalla linea di mezzeria.
- Per spostare un muro libero dai suoi giunti (si rompono, il muro mantiene la sua identità), tieni premuto {{key:Alt}} mentre trascini la sua maniglia centrale.

## Buono a sapersi

- Queste ricette sono quelle della specifica dello strumento muro (pagine da 4 a 9). Stile di giunto e priorità dello strato sono realizzati per i muri diritti; la priorità dello strato appare solo in pianta (non in sezioni, prospetti o 3D, dove un muro è un solo corpo), non nei nodi di tre muri o più, e le membrane non vengono riportate.
- Lo stile di un giunto è salvato nel suo record nel file IFC (il nome del `IfcRelConnectsPathElements`, per esempio `CadCraft join L butt 1`), così altri programmi leggono ancora il giunto e un file più vecchio si apre con gli smussi.
- I blocchi e i giunti sono salvati nel file IFC (i blocchi come `CadCraft_WallHolds` sul progetto, i giunti come `IfcRelConnectsPathElements`), quindi ci sono quando riapri il file.
- I muri curvi possono essere divisi, ricongiunti e avere un pezzo tolto; non vengono traslati né bloccati.
- Vedi anche [Disegna muri](topic:draw-walls), [Cambia un muro, una porta o una finestra](topic:change-a-wall-or-door) e [Forma di un muro](topic:wall-shape).
