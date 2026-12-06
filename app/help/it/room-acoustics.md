---
title: Verifica il riverbero di un locale e ascoltalo
summary: Tempo di riverbero per banda di ottava di ogni locale a partire da dimensioni e finiture (Sabine ed Eyring), un valore obiettivo a tua scelta, e una voce, un battito di mani o musica riprodotti attraverso una risposta impulsiva calcolata del locale.
keywords: acustica, ray tracing, tracciato, forma del locale, locale a L, c80, d50, edt, riverbero, tempo di riverbero, rt60, sabine, eyring, assorbimento, eco, suono, ascolta, risposta impulsiva, parlato, aula, ufficio, moquette, controsoffitto, rumore
from: 4e737c10
---

La sezione {{ui:Room acoustics}} del pannello a sinistra calcola quanto a lungo il suono persiste in ogni locale. Legge da ogni locale superficie, altezza, muri, porte e finestre dal modello IFC aperto. Nel modello non viene cambiato nulla.

## Scegli le finiture

Dove il modello indica che cosa c'è su una superficie, il locale lo legge: lo strato interno del tipo di ogni muro (cartongesso, intonaco, mattone, calcestruzzo e blocco sono riconosciuti), il tipo di solaio (legno o calcestruzzo) e se un soffitto è in pannelli. L'etichetta accanto a ogni scelta indica se viene dal modello, è un valore predefinito o è una tua scelta; scegli un'altra finitura per sostituirla. Ciò che il modello non dice resta sul valore predefinito. I coefficienti sono **valori tipici pubblicati**; sostituiscili con i dati di prova di un prodotto quando li hai. Digita un **obiettivo** (il riverbero più lungo alle frequenze medie che vuoi) e ogni locale che lo supera viene segnalato, con l'assorbimento che lo riporterebbe sotto il valore.

## Leggi la tabella

Il riverbero è dato da 125 Hz a 4 kHz. Sabine è adatta ai locali vivi ed Eyring a quelli morti; la riga contrassegnata *Used* usa Eyring dove l'assorbimento medio supera 0,2. L'assorbimento dell'aria è incluso (accorcia le bande acute nei locali grandi). È un modello statistico: presuppone che il suono si diffonda in modo uniforme, quindi i locali lunghi o piatti e quelli molto piccoli sono una guida approssimativa, e arredi, persone e porte aperte non vengono contati.

## Ascolta

{{ui:Play it in this room}} riproduce una voce (generata qui), un battito di mani, note pizzicate oppure **un tuo file audio** (resta sul tuo computer) attraverso una risposta impulsiva calcolata per il locale: il suono diretto, le prime riflessioni di una scatola di quelle dimensioni, e una coda che si spegne al tempo di riverbero del locale in ogni banda. {{ui:Play it dry}} riproduce lo stesso suono allo stesso livello senza il locale. Puoi salvare la risposta impulsiva o il suono nel locale come file WAV. Suona come un locale di quelle dimensioni e finitura, non come un locale reale.

## Persone e arredi

Digita il numero di **people in this room** per aggiungere il loro assorbimento. Gli arredi presenti nel modello (divani, letti, sedie, tavoli, armadi, riconosciuti dal nome) aggiungono il proprio. I valori sono valori di pianificazione approssimativi, arrotondati; sostituiscili con misure per un locale importante.

## Sorgente e ascoltatore

Sotto {{ui:Source and listener}}, premi {{ui:Place the source}} o {{ui:Place the listener}} e clicca sulla pianta del locale. Il suono che riproduci viene poi sentito da lì: il suono diretto arriva dopo la distanza, e la parte riverberata è al livello di quella distanza. Cancella entrambi per tornare alla casella della distanza.

## Traccia il locale nella sua forma reale

Sotto {{ui:Traced in the room's real shape}}, premi {{ui:Trace this room}}. BimCraft costruisce un modello chiuso del locale a partire dal suo contorno in pianta, dalla finitura di ogni muro lungo cui si trova, e dalle sue porte e finestre dove sono, poi traccia raggi dalla sorgente all'ascoltatore che hai posizionato (oppure due punti attraverso il locale). Un locale a L o con molti lati mantiene qui la sua forma, mentre la tabella sopra tratta ogni locale come uno spazio unico e uniforme.

La tabella dà T30, EDT, C80 e D50 per ogni banda di ottava, con due righe da confrontare: Sabine ed Eyring sulle stesse identiche superfici, e il valore del locale stesso con persone e arredi. Quando il pavimento e il soffitto assorbono molto più dei muri, il tempo tracciato è più lungo di Sabine ed Eyring, perché il suono continua a viaggiare tra i muri duri; Fitzroy e Arau-Puchades qui sotto mostrano lo stesso.

{{ui:Leave out corners closer than (mm)}} semplifica il modello: un angolo più vicino di quella distanza alla linea dei suoi vicini, come un imbotte poco profondo o un pilastro, viene omesso, e una nota indica quanto pavimento è cambiato. Usa 0 per mantenere ogni angolo. Una sorgente o un ascoltatore posizionati sopra o oltre un muro vengono spostati appena dentro il locale, e una nota lo dice.

Il tracciamento è un ausilio di progetto; i risultati sono previsioni, non misure. Non è valido sotto la frequenza indicata dalla riga dei modi del locale, non modella il suono che si piega attorno agli angoli, e presuppone una diffusione del 10 % su ogni superficie. Persone e arredi non sono nel modello tracciato.

## Assorbimento non uniforme e modi del locale

Sotto {{ui:Uneven absorption (box room)}}, digita il locale come una scatola e scegli le finiture di pavimento, soffitto e pareti. La tabella aggiunge Fitzroy e Arau-Puchades a Sabine ed Eyring: trattano separatamente le tre coppie di superfici opposte, così un locale con moquette e soffitto duro non viene letto come troppo corto. Quando le coppie differiscono molto, una nota indica quale considerare affidabile. Sotto la tabella, **Room modes** elenca le onde stazionarie più basse della scatola e la frequenza sotto cui il locale ha modi separati invece di un campo sonoro uniforme. Sono previsioni per un locale a scatola, un ausilio di progetto e non una misura.

## Unità

Aree, altezze, volumi e distanze dei locali sono mostrati nelle {{ui:Units}} che hai scelto (piedi quadrati e cubici, pollici, millimetri, centimetri o metri). Il calcolo stesso resta in SI; cambia solo la visualizzazione. Tempi (secondi), frequenze e livelli non cambiano.
