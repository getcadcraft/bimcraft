---
title: Posiziona un prospetto e apri la sua vista
summary: Metti un segno di prospetto sulla pianta, puntalo nel verso in cui guarda, poi trova il suo disegno nel browser di progetto, modificalo e mettilo su una tavola. Passaggi per i layout a nastro e per il layout classico.
keywords: prospetto, vista del prospetto, segno di prospetto, etichetta del prospetto, posiziona un prospetto, nuovo prospetto, crea un prospetto, prospetto esterno, vista laterale, vista frontale, vista da un punto, dove si trova il mio prospetto, apri prospetto, prospetto su una tavola, inverti il prospetto, rinomina il prospetto, prospetto nord, viste affiancate, pianta e 3D affiancate
from: 17e1f7ee
---

## Cosa farai

Crei un prospetto tuo: un disegno dell'edificio visto da un punto che scegli, guardando nel verso che scegli. Servono due clic su una pianta. Il disegno viene poi elencato insieme agli altri prospetti dell'edificio.

:::note
I quattro lati esistono già. Ogni edificio ha i prospetti Nord, Est, Sud e Ovest nel {{ui:Project browser}} sotto {{ui:Elevations}} senza posizionare nulla, e ogni pianta mostra un segno per ciascuno all'esterno dell'edificio (un cerchio con la sua lettera e un puntatore pieno verso la faccia). Clicca su un segno per aprire quel prospetto come vista. I segni si allontanano quando l'edificio cresce. Posizionane uno tuo quando vuoi una vista da un altro punto: di fronte a un'ala angolata, dall'interno di un cortile, oppure di un muro dentro un locale.
:::

## Dove si trova lo strumento

- Layout a nastro: {{ui:View}} › **Create** › {{ui:Elevation}}.
- Layout classico: attiva {{ui:Draw}}. {{ui:Elevation}} e {{ui:Section}} sono pulsanti nella riga Draw, accanto a {{ui:Ceiling}} e {{ui:Roof}}.
- Qualsiasi stile di menu: il comando si chiama Elevation; la palette dei comandi lo trova, e la riga di comando accetta ELEVATION.

## Passi

1. Scegli {{ui:Elevation}}. Un prospetto viene posizionato su una pianta, quindi se eri nella vista 3D BimCraft mostra la pianta del livello in cui ti trovavi. Il puntatore dice **Click where the elevation stands**.
2. Clicca dove viene preso il punto di vista. Per un prospetto esterno, clicca fuori dall'edificio, a una certa distanza dal muro che vuoi vedere.
3. Il puntatore ora dice **Click the way it looks**. Spostati verso l'edificio: una freccia indica la direzione, e la linea corta attraverso il tuo primo clic è il bordo da cui guarda la vista. Clicca.
4. Sulla pianta compare un cerchio con un numero e un puntatore. È il segno di prospetto. Il primo è 1, il successivo 2.
5. Premi Esc per finire, oppure prosegui e posizionane un altro.

Posizionare un segno è un passo: {{key:Mod+Z}} lo annulla.

## Apri il disegno

La pianta resta davanti a te dopo il secondo clic. Il disegno è nel {{ui:Project browser}}:

1. Clicca sul segno nella pianta, oppure apri {{ui:Elevations}}. Il tuo è elencato dopo i quattro lati come **Elevation 1**.
2. Clicca sulla sua riga (oppure sul pulsante a matita {{ui:Edit in this view}}) per vedere il disegno nell'area della pianta e lavorarci: spostare muri, porte, finestre e livelli, aggiungere note e quote. Vedi [Edit in elevations and sections](topic:edit-in-elevations).
3. Una riga di pianta ti riporta alla pianta. Per mettere la vista su una tua tavola, vedi [Views and sheets](topic:views-and-sheets).

Nel layout classico il browser di progetto è nel pannello a sinistra mentre {{ui:Draw}} è attivo. Nei layout a nastro è la scheda {{ui:Project Browser}} sotto Properties.

## Cosa mostra la vista

- Tutto ciò che sta davanti al segno, fino dove arriva l'edificio. Nulla dietro di esso.
- I piani, con i loro nomi e le loro altezze.
- Se il segno sta dentro l'edificio, ciò in cui si trova viene tagliato lì, come farebbe una sezione. Per un prospetto esterno pulito, stai fuori.

## Cambialo

Seleziona il segno sulla pianta (tieni premuto Ctrl o Shift e clicca sul suo cerchio con {{ui:Select}}; un clic semplice apre la sua vista). Properties ha:

- {{ui:Label}}: il suo numero oppure un nome tuo, fino a 8 caratteri.
- {{ui:Flip the view}}: guarda nel verso opposto dallo stesso punto.
- {{ui:Look as far as}}: fino a quanto davanti al segno arriva la vista. 0 mostra tutto.

Premi Delete per rimuovere il segno e il suo disegno. Undo li rimette entrambi.

:::tip
Per vedere la pianta e la vista 3D insieme mentre lavori, usa {{ui:View}} › **Windows** › {{ui:Tile Views}} nei layout a nastro, oppure {{ui:Split}} nel layout classico. Un clic su una scheda di vista torna a una sola vista.
:::

## Limiti

- Un segno non può ancora essere trascinato né ruotato sulla pianta. Eliminalo e posizionalo di nuovo, oppure usa {{ui:Flip the view}}.
- Nell'elenco delle viste che puoi aggiungere a una tavola, un prospetto tuo è elencato con le sezioni.
- Le etichette di porte e finestre sono disegnate sui quattro prospetti laterali, non su quello che hai posizionato.

## Nel file IFC

Il segno è salvato nel file come un IfcAnnotation chiamato "Elevation 1" con object type "Elevation marker", nel livello su cui è stato posizionato. Un altro programma lo mostra come annotazione; il disegno stesso è fatto da BimCraft a partire dal modello ogni volta.
