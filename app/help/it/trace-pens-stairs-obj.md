---
title: Traccia un livello, imposta le penne per vista, schizza una scala, apri un OBJ
summary: Mostra un altro livello tratteggiato sotto la pianta e allinealo, assegna a muri, porte e finestre una propria penna in una sola vista, disegna una linea di percorso per ottenere una scala, e apri una mesh Wavefront OBJ.
keywords: riferimento di tracciamento, fantasma, sottofondo, penna, spessore di linea, tipo di linea, sovrascrittura, scala, schizzo, pianerottolo, OBJ, mesh, importa, Wavefront
from: 1fbf2860
---

## Traccia un livello

Scegli {{ui:Trace}} nel menu {{ui:Build}}, poi una vista nell'elenco: la pianta di un altro livello, la pianta del soffitto di un livello oppure un ingrandimento (ritagliato al suo riquadro). I suoi muri, pilastri e solai si mostrano tratteggiati sotto la pianta su cui disegni. Spostala cliccando un punto base sul riferimento e poi dove quel punto deve andare, oppure digita X, Y e un angolo (ruota attorno al proprio centro). {{ui:Reset}} la riporta a posto, {{ui:Hide}} la rimuove. È solo un riferimento: nulla la seleziona, non viene stampata e non viene salvata nell'IFC. BimCraft la ricorda per ogni livello in questo browser.

## Penne per vista

Scegli {{ui:Pens}}. Indica a cosa serve la penna: tutti i muri, tutte le porte, tutte le finestre, il tipo dell'elemento selezionato, o gli elementi selezionati. Scegli uno spessore, un tratto (continuo, tratteggiato, punteggiato) e un colore, poi {{ui:Apply}}. La modifica vale solo per la pianta di questo livello. Una selezione prevale su un tipo, e un tipo prevale su un'intera categoria. {{ui:Clear all}} le rimuove. Restano in questo browser. Spunta **Pen colors in 3D** per dipingere sul modello, nella vista 3D, le penne a colore (uno spessore o un tratteggio appartengono a una linea, quindi lì si vede solo il colore); togli la spunta per tornare indietro. {{ui:Print}} le disegna sul PDF della pianta: lo spessore scala dallo schermo (la penna predefinita dei muri di 1,75 pixel è 0,5 mm), i tratteggi restano tratteggi e un colore si stampa nel suo valore del tema carta.

### Stile di linea

Nella riga Pens, **Line style** trasforma le linee a riga di una pianta in un aspetto disegnato a mano: Steady hand, Loose, Pencil o Ink. **Strength** imposta quanto sono irregolari le linee; a 0 il disegno è quello a riga. Muri, porte e finestre, linee di disegno ed elementi tagliati tremano un poco e sporgono agli angoli; i nomi dei locali e le cifre delle quote restano nitidi. La tremolio è dimensionata in millimetri sulla carta, quindi 1:50 e 1:200 appaiono simili, e una linea viene disegnata allo stesso modo a ogni ridisegno. Lo stile è conservato nel modello con la vista, come un passo di annullamento, e Duplicate lo porta con sé. Spessore, tratteggio e colore vengono ancora dalle penne. La selezione, l'aggancio e la misura usano le linee vere. Finora realizzato solo per la pianta del piano a schermo; sezioni, prospetti, tavole, PDF e SVG disegnano a riga, e DWG e DXF scrivono sempre linee a riga.

## Una scala da uno schizzo

Scegli {{ui:Sketch stair}} e clicca gli angoli della linea di percorso, partendo dal primo gradino. Una linea è una scala dritta, due linee che si incontrano ad angolo retto sono una L, e tre linee (su, attraverso, indietro) sono una U. Premi {{key:L}} per disegnare un pianerottolo: clicca i suoi angoli e premi {{key:Enter}}, e il suo lato corto imposta la larghezza della scala. Premi {{key:Enter}} per posare la scala. Ogni pedata viene calcolata dalla lunghezza della tua linea e dal numero di alzate che l'altezza richiede. Dopodiché è una scala ordinaria: cambiala in Properties, e il vano e i corrimano la seguono.

Con una penna puoi disegnare la linea di percorso in un unico tratto invece di cliccarla. Dove la penna è attivata per le app (Settings › Global › Input devices › Pen), scegli {{ui:Sketch stair}}, appoggia la penna sul primo gradino e disegna la linea senza sollevarla, girando dove la scala gira. BimCraft trova gli angoli nel tratto (una linea dritta, una L o una U) e mostra la linea di percorso; premi {{key:Enter}} per posare la scala, oppure disegna di nuovo per sostituirla. Una deviazione più corta di un decimo del tratto non è un angolo. I tratti fatti con il mouse o con un dito non funzionano così: clicca gli angoli come sopra.

Spunta **Make it a family** nella riga dello strumento (oppure premi {{key:F}}) prima di {{key:Enter}} per posare la scala come famiglia (una scala dritta, a L o a U). Entra come un unico elemento e si apre nell'editor di famiglie con la sua larghezza, la pedata, l'altezza totale, le pedate di ogni rampa e lo spazio di una U come parametri, così puoi aggiungere dimensioni, un simbolo in pianta o punti di controllo. Gradini e altezza dell'alzata derivano da essi. Non ha corrimano né vano: quelli appartengono a una scala ordinaria.

## Apri un OBJ

Apri un file `.obj` come qualsiasi altro file. Un OBJ non ha unità, quindi BimCraft legge metri con Y in alto, come scrive la maggior parte dei programmi. Ogni oggetto o gruppo diventa un elemento mesh su un unico livello, e puoi poi vederlo, misurarlo, sezionarlo, posizionarlo in un modello e salvarlo come IFC. Linee, curve e superfici vengono omesse, e la riga di stato lo dice.

Un oggetto che è esattamente un prisma dritto (una mesh chiusa con due facce di estremità parallele e identiche e lati piani perpendicolari ad esse: una lastra, un pilastro, un blocco di muro, una piastra con fori) viene salvato nell'IFC come solido estruso proprio di IFC, con il suo contorno e la sua profondità, non come una lista di triangoli. Altri programmi lo leggono come un vero solido, resta piccolo, e la sua profondità e il suo contorno possono essere modificati in seguito. La riga di stato dice quanti oggetti sono stati conservati così. Tutto ciò che non è esattamente un prisma (una forma rastremata, una mesh con un vertice spostato, una mesh con un vuoto) resta in triangoli. Un file STEP viene letto allo stesso modo.
