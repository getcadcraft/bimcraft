---
title: Sposta, copia, ruota, specchia, disponi in serie, allinea, distribuisci e fissa elementi dell'edificio
summary: Sposta, copia, ruota, specchia e ripeti muri, solai, pilastri, scale e oggetti posati, allineali o distanziali uniformemente, e fissa ciò che non deve muoversi, nella pianta o da una scelta in 3D.
keywords: sposta, copia, ruota, gira, specchia, inverti, serie, ripeti, fissa, sblocca, blocca, allinea, distribuisci, interasse, distanza, punto base, spostamento, muri, pilastri, solai, MOVE, COPY, ROTATE, MIRROR, ARRAY, PIN, UNPIN, ALIGN, DISTRIBUTE, Shift+M, Shift+R, Shift+I
from: a235e7c2
---

## Cosa farai

Sposta un muro, un pilastro, un solaio o un oggetto della libreria posato in un nuovo punto, creane copie, oppure allineane più d'uno, senza ridisegnarli.

## Nomi e tasti

I comandi si chiamano {{ui:Move}}, {{ui:Copy}}, {{ui:Rotate}}, {{ui:Mirror}}, {{ui:Array}}, {{ui:Align}}, {{ui:Distribute}}, {{ui:Pin}} e {{ui:Unpin}}. Puoi digitare `MOVE`, `COPY`, `ROTATE`, `MIRROR`, `ARRAY`, `ALIGN`, `DISTRIBUTE`, `PIN`, `UNPIN` e `UNPINALL` nella riga di comando, come nell'app di disegno di CadCraft. Sono tutti nel menu {{ui:Modify}} (accanto a {{ui:Edit}} nella barra degli strumenti; un menu o una scheda {{ui:Modify}} negli altri layout), e nella scheda {{ui:Modify}} del nastro agganciato. In BimCraft {{key:M}} è Measure, quindi Move ha il suo tasto, {{key:Shift+M}}; Rotate è {{key:Shift+R}} e Mirror è {{key:Shift+I}} ({{key:R}} da solo gira ancora un oggetto posato e {{key:I}} da solo è Insert). Premi {{key:Esc}} per tornare indietro o fermarti.

## Sposta

1. Scegli cosa spostare, nella pianta o nella vista 3D. Muri, solai, pilastri e oggetti della libreria posati possono stare in una sola scelta.
2. Premi {{key:Shift+M}} oppure scegli {{ui:Move}}.
3. Clicca un punto base, poi un secondo punto. Oppure, dopo il punto base, digita una distanza e premi {{key:Enter}}: va nella direzione in cui punta il puntatore dal punto base. Puoi anche digitare `dx,dy` (oppure `@dx,dy`), o `length<angle`.
4. Premi {{key:C}} per attivare {{ui:Copy}}: ogni spostamento crea allora copie e resta pronto per la successiva. Premi {{key:Esc}} per fermarti.

Entrambi i punti possono essere cliccati anche nella vista 3D: con Move attivo, il puntatore incontra la quota del pavimento del livello, quindi un clic lì è un punto della pianta. Tieni premuto {{key:Shift}} mentre clicchi per scegliere invece un altro elemento. Usa una pianta, Top, Front o Side come preferisci: i punti giacciono sempre su quel livello.

Un muro porta con sé le sue porte e finestre. Un solaio disegnato porta con sé le sue aperture. Stanze, solai e soffitti che seguono i muri vengono aggiornati. I muri che erano uniti al muro spostato restano dove sono.

Ogni spostamento è una modifica: un {{key:Mod+Z}} lo annulla, e viaggia verso tutti in una sessione Live TeamWork. Copia funziona per muri (con le loro porte e finestre), solai, pilastri, scale, rampe, ringhiere, piani di copertura, luci e altri dispositivi che non sono su un muro, pavimentazioni e oggetti della libreria posati. Un'immagine di sfondo non viene copiata.

## Ruota

1. Scegli cosa ruotare, poi premi {{key:Shift+R}} oppure scegli {{ui:Rotate}}.
2. Clicca sul centro della rotazione.
3. Oppure digita un angolo in gradi e premi {{key:Enter}} (un angolo positivo gira in senso antiorario, uno negativo in senso orario), oppure clicca su una direzione di riferimento e poi sulla nuova direzione. La rotazione segue il puntatore a passi di 15°; tieni premuto {{key:Shift}} per un angolo qualsiasi. La barra ha anche una casella {{ui:Angle}} e un pulsante {{ui:Rotate}}.
4. Premi {{key:C}} (oppure {{ui:Copy}} nella barra) per lasciare gli originali dove sono e ruotare una copia.

Un muro porta con sé le sue porte e finestre nella rotazione. Un muro fuori dalla scelta che termina su un'estremità di un muro ruotato ne segue l'estremità, così un locale resta chiuso. Pilastri e scale ruotano con la scelta; un oggetto della libreria gira attorno al centro e ruota dello stesso angolo. Gli agganci sono quelli che usa Move. È un passo in **Changes**.

## Specchia

1. Scegli cosa specchiare, poi premi {{key:Shift+I}} oppure scegli {{ui:Mirror}}.
2. Clicca su due punti: formano la linea di specchio. Oppure tieni premuto {{key:Alt}} e clicca su un muro per specchiare rispetto alla sua linea di mezzeria.
3. {{ui:Copy}} è attivo, quindi gli originali restano e viene aggiunta l'immagine speculare. Premi {{key:C}} prima del secondo clic per specchiare gli originali stessi.

Un muro specchiato mantiene il suo esterno all'esterno: il suo lato esterno, una linea di posizione sinistra o destra e una curva si scambiano di lato, così gli strati di un muro esterno restano nell'ordine giusto. Porte e finestre lo seguono, si aprono verso la faccia specchiata e mantengono il loro lato dei cardini. Una scala sale nel verso speculare (la sua svolta e il lato del corrimano si scambiano), e una rampa curva si avvolge nel verso opposto.

Alcune cose non possono ancora essere specchiate correttamente: oggetti della libreria posati, immagini di sfondo, e muri con un profilo modificato, una sommità collegata o un'inclinazione. BimCraft dice quale è e non cambia nulla; toglilo dalla scelta e riprova.

## Disponi in serie (Array)

Scegli cosa ripetere e scegli {{ui:Array}}. Le copie sono copie semplici: non sono collegate tra loro.

- **Riga**: imposta {{ui:Count}} (quanti in tutto, compreso l'originale) e il passo. Clicca un punto base e un secondo punto per dare il passo, oppure digitalo in {{ui:Spacing}} (`1000`, `dx,dy` oppure `length<angle`) e premi {{ui:Apply}}. Con {{ui:Fit}} attivo, la distanza che dai è l'intera serie: l'ultima copia arriva lì e le altre sono distribuite uniformemente in mezzo.
- **Attorno a un centro**: imposta {{ui:Count}} e {{ui:Fill angle}} (360 gira tutto attorno), poi clicca sul centro. Ogni copia viene ruotata con il centro.

L'intera serie è un passo in **Changes**.

## Fissa e sblocca

{{ui:Pin}} fissa in posizione ciò che è scelto. Un elemento fissato non può essere spostato, ruotato, specchiato, rifilato, diviso, allungato da una modifica di un muro unito, né eliminato finché non lo {{ui:Unpin}}. Il tentativo dice, per esempio, "Wall is pinned. Unpin it first." Un elemento fissato può ancora essere copiato, e il suo tipo e le sue proprietà possono ancora essere cambiati.

Pin funziona su qualsiasi cosa tu possa scegliere, compresi gli elementi disegnati da un altro programma. Un piccolo segno di fissaggio appare su un elemento scelto che è fissato, e {{ui:Properties}} ha una casella {{ui:Pinned}}. {{ui:Unpin all}} nel menu {{ui:Modify}} libera ogni elemento fissato in una volta. Il fissaggio è conservato nel file, quindi resta anche dopo il salvataggio e la riapertura.

## Allinea

Scegli due o più elementi, scegli {{ui:Align}}, poi un lato (sinistra, centro, destra, alto, medio o basso) e a cosa allinearli: l'insieme scelto, il primo scelto, l'ultimo scelto, oppure un punto che clicchi. Premi {{ui:Align}} nella barra.

## Distribuisci

Scegli tre o più elementi, scegli {{ui:Distribute}}, poi una direzione (in orizzontale o in verticale) e la spaziatura: intervalli uguali tra di essi oppure centri uguali. I due alle estremità restano dove sono.

I muri che Allinea o Distribuisci sposta mantengono le loro giunzioni, come con Move: un muro unito a un muro spostato fa scorrere la sua estremità lungo la propria linea per restare unito, i muri di tramezzo che vi si appoggiano lo seguono, e due muri uniti che vengono entrambi spostati mantengono il loro angolo dove si incontrano le nuove linee. I locali restano chiusi. È un passo in **Changes**.
