---
title: Modifica in prospetti e sezioni, formati dei fogli, cartigli e rinomina
summary: Sposta muri, porte, finestre e livelli e disegna muri, aperture, livelli, quote e note direttamente in un prospetto o in una sezione, conserva i formati dei fogli e i cartigli come dati, e rinomina famiglie, dimensioni ed elementi dal browser di progetto.
keywords: nuovo livello nel prospetto, quota nel prospetto, modifica nel prospetto, modifica nella sezione, vista prospetto, vista sezione, sposta muro nel prospetto, davanzale, altezza del livello, trascina livello, disegna muro nella sezione, note sul prospetto, annotazione, formato del foglio, formato personalizzato, dimensione della carta, cartiglio, modello di cartiglio, formato del foglio, bordo, campi, committente, disegnato da, revisione, rinomina famiglia, rinomina tipo, rinomina elemento, browser di progetto
from: 164a857c
---

## Cosa farai

Cambi l'edificio là dove lo vedi di lato, imposti i fogli che usa il tuo studio, e dai alle famiglie, alle dimensioni e agli elementi i nomi che vuoi.

## Modifica in un prospetto o in una sezione

Un prospetto o una sezione è una vista, come una pianta. Si apre nell'area di disegno dove compaiono le piante, non in una finestra separata.

1. Attiva {{ui:Draw}}. Puoi cliccare su un segno di prospetto su una pianta (ogni pianta ha un segno per Nord, Est, Sud e Ovest all'esterno dell'edificio), oppure aprire {{ui:Elevations}} o {{ui:Sections}} nel {{ui:Project browser}} e cliccare su una riga: la vista si apre subito in modifica. Il piccolo pulsante stampante alla fine della riga la stampa: si apre un nuovo foglio con quella vista già posata. In un layout con schede di vista, ogni vista che apri (una pianta, una pianta del soffitto, un prospetto, una sezione o la vista 3D) ha una propria scheda nella barra delle viste: chiudila con la sua x, e trascina una scheda (oppure premi Alt+Freccia sinistra o Alt+Freccia destra su di essa) per spostarla in un altro punto.
2. La vista si apre come la disegnano i fogli, con ciò che puoi modificare sopra. La sua riga nel browser di progetto è segnata come vista corrente. {{ui:Back to the plan}}, un clic su una riga di pianta, un altro livello o uno strumento di disegno ti riportano alla pianta.
3. Con {{ui:Select and move}}:
   - trascina un muro che guarda la vista lungo di essa;
   - trascina una porta o una finestra lungo il suo muro, e una finestra su o giù per cambiarne il davanzale;
   - trascina la linea di un livello su o giù per cambiarne l'altezza;
   - trascina una nota.
4. {{ui:Door}} e {{ui:Window}}: clicca su un muro dove vanno (una finestra all'altezza su cui clicchi).
5. {{ui:Wall}} (sezioni): clicca dove inizia e dove finisce sul piano della sezione; viene disegnato sul livello sotto il tuo primo clic, fino al livello successivo.
6. {{ui:Note}}: clicca e scrivi nella casella che si apre nella vista. Le note sono conservate nel file e disegnate su ogni tavola che mostra la vista.
7. {{ui:Level}}: clicca all'altezza a cui va un nuovo livello. È alto quanto il vuoto fino al livello sopra (3000 mm in cima); trascina la sua linea per cambiarlo. Un secondo livello a meno di 50 mm da un altro viene rifiutato.
8. {{ui:Dimension}}: clicca dove inizia e dove finisce. I clic agganciano i bordi di muri, porte, finestre e livelli, e la quota è orizzontale o verticale, a seconda di come ti muovi. Viene conservata nel file e disegnata, con la sua lunghezza, su ogni tavola che mostra la vista. Cliccaci sopra con {{ui:Select and move}} per sceglierla.
9. {{ui:Finish zone}}: applica una finitura di parete alla faccia che guarda questa vista. Scegli il tipo di finitura accanto al pulsante (creane prima uno in {{ui:Wall finishes}}, scheda {{ui:Finish types}}), clicca su un angolo di un muro e poi sull'angolo opposto. La zona è misurata lungo il muro e in altezza dalla sua base, ed è un unico passo di annullamento. Le zone di finitura di quella faccia vengono disegnate sulla vista, e una finitura a piastrelle mostra le sue piastrelle fino alla linea di taglio: le piastrelle intere in contorno, quelle tagliate ombreggiate. {{ui:Show finishes}} disattiva il disegno.
10. {{ui:Delete}} oppure il tasto Delete elimina il muro, la porta, la finestra, la quota o la nota selezionati. Ctrl+Z annulla l'ultima modifica mentre la vista è aperta. Esc torna a {{ui:Select and move}}; premuto di nuovo, riporta alla pianta.

Ogni modifica è la stessa che fa la pianta, un solo passo di annullamento: pianta, vista 3D e tavole la seguono.

## Formati dei fogli e cartigli

1. Apri un foglio ({{ui:New sheet}}, oppure uno dei tuoi sotto {{ui:Sheets}}). Accanto a {{ui:Paper}} ci sono {{ui:Title block}} e {{ui:Formats…}}.
2. {{ui:Paper}} elenca ogni formato standard (da Letter ad Arch E, da A4 ad A0) e i tuoi.
3. {{ui:Title block}}: {{ui:Strip (bottom)}}, {{ui:Column (right)}} con i campi usuali, oppure il tuo. I campi di quello scelto compaiono sotto il nome del foglio: digita il committente, chi ha disegnato, la revisione.
4. {{ui:Formats…}} crea i tuoi: un formato di foglio (nome, larghezza, altezza, bordo) e un cartiglio (dove va, la sua larghezza, i suoi campi uno per riga; termina un campo con * per renderlo grande).
5. {{ui:Export}} salva i formati come file della libreria, e {{ui:Import…}} ne aggiunge uno a un altro modello. Sono conservati nel modello, quindi un modello di progetto li porta con sé.

## Rinomina famiglie, dimensioni ed elementi

1. Nel {{ui:Project browser}}, apri {{ui:Families}}.
2. La matita accanto a una famiglia la rinomina; il tipo di ogni dimensione assume il nuovo nome.
3. Apri le dimensioni di una famiglia per rinominare una dimensione, oppure un elemento posato a partire da essa (fino a 40 per dimensione sono elencati).

Ogni rinomina è un passo di annullamento.
