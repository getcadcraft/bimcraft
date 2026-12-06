---
title: Finiture dei locali e computi delle finiture
summary: Indica con cosa sono rivestiti pavimento, pareti e soffitto di ogni locale, aggiungi zone come un rivestimento di piastrelle, e ottieni computi delle finiture per locale, parete e zona, con superfici, conteggi di piastrelle comprese le tagliate e volumi del supporto.
keywords: carta da parati, rotoli di carta da parati, teli, ripetizione del disegno, mezzo passo, piano di taglio, finitura, finiture, computo delle finiture, finiture dei locali, finitura del pavimento, finitura della parete, finitura del soffitto, zoccolino, piastrella, piastrelle, piastrelle tagliate, conteggio piastrelle, scarto, supporto, massetto, pannello di supporto, intonaco, zona, rivestimento, zoccolatura, area umida, interni, quantità
from: 841852ec
---

## Cosa farai

Indichi una volta per tutte con cosa è finito ciascun locale. I computi delle finiture forniscono poi le superfici, le piastrelle da ordinare e i volumi del supporto, e cambiano con il modello.

## Passi

1. Attiva {{ui:Draw}}, apri **Schedules** nel pannello a sinistra e clicca su **Room finishes**.
2. Sotto **Finish types**, clicca su **Add a finish type**. Dai un nome, un tipo (Tile, Sheet, Coat oppure Board) e uno spessore. Per una piastrella, indica lunghezza e larghezza della piastrella, il giunto e una percentuale di scarto. Se sotto la finitura c'è qualcosa (un massetto, un pannello di supporto, uno strato di intonaco), indicalo sotto **Substrate** e dai il suo spessore.
3. Sotto **Rooms**, scegli la finitura del pavimento, della parete e del soffitto di ogni locale. Digita un nome per lo zoccolino e la sua altezza, se il locale ne ha uno.
4. Sotto **Zones**, clicca su **Add a zone** per una parte di un locale che riceve un'altra finitura:
   - una zona **parete** è una fascia tra due altezze sopra il pavimento (un rivestimento di piastrelle da 0 a 1200, una zoccolatura). Si trova su ogni parete del locale, oppure scegli le pareti di quel locale nel modello e clicca il pulsante **On** per limitarla a quelle;
   - una zona **pavimento** o **soffitto** è un'area che digiti. Viene sottratta alla finitura propria del locale.
5. Clicca su **Save**. È un solo passo in Undo. Le lunghezze si digitano nelle unità del progetto.

## I computi

Quattro voci si aggiungono all'elenco Schedules:

- **Finishes by room**: ogni locale con la finitura di pavimento, parete e soffitto, le loro superfici, e lo zoccolino con la sua lunghezza.
- **Finishes by wall**: ogni tratto di parete sul lato di un locale e la fascia che una finitura copre, con la sua lunghezza, superficie lorda, detrazioni, superficie netta e, per le piastrelle, piastrelle intere, piastrelle tagliate e piastrelle da ordinare.
- **Finishes by zone**: ogni zona con la sua finitura, superficie netta, piastrelle e volume del supporto.
- **Finish quantities**: una riga per finitura: superficie netta, piastrelle intere e tagliate, piastrelle da ordinare, il supporto e il suo volume, e il volume della finitura stessa.

Raggruppali, totalizzali, salvali ed esportali come un qualsiasi abaco: vedi [Impagina, salva ed esporta un abaco](topic:schedule-layouts). Clicca su una cifra per selezionare ciò da cui deriva: le detrazioni di una parete selezionano le sue porte e finestre.

## Come si misurano le finiture

- **Pareti**: ogni tratto di parete sul lato del locale, la sua lunghezza lungo il locale per l'altezza coperta dalla finitura, meno la parte di ogni porta e finestra dentro quell'altezza. Una parete più bassa del locale viene finita fino alla propria sommità. Il metodo di misura del progetto decide quali aperture sono troppo piccole per essere detratte ([Abachi](topic:plan-schedules-and-pdf)).
- **Pavimenti e soffitti**: il locale all'interno delle facce dei muri, meno le isole al suo interno.
- **Zoccolini**: la lunghezza di parete del locale meno la larghezza delle sue porte.
- **Piastrelle**: posate come una griglia a partire da un angolo della superficie, con un giunto tra le piastrelle. Una piastrella interamente sulla superficie è una piastrella intera; una piastrella parzialmente sulla superficie (al bordo, attorno a un'apertura) è una piastrella tagliata. Le piastrelle da ordinare sono quelle intere più quelle tagliate, più la percentuale di scarto, arrotondate per eccesso. Ogni piastrella tagliata viene contata come una piastrella nuova: i ritagli non vengono riutilizzati.
- **Volume del supporto**: la superficie netta per lo spessore del supporto.
- **Carta da parati**: una finitura a foglio venduta in rotoli viene contata in teli e rotoli, non per superficie: vedi "Wallpaper in rolls" più sotto.

Una quantità contrassegnata **≈** è calcolata a partire dalla superficie invece che posata piastrella per piastrella: una superficie da cui è stata sottratta una zona indicata, oppure una superficie molto grande.

## Carta da parati in rotoli

Spunta **Sold in rolls** su una finitura **Sheet** e indica la **roll width** (larghezza del rotolo), la **roll length** (lunghezza del rotolo), la **repeat** del disegno (0 per una carta liscia), come si accoppia il disegno (**No match**, **Straight** o **Half-drop**) e un **trim** aggiunto a ogni telo. Un locale con questa finitura sulle pareti riceve una scelta **Start at**: il bordo di parete da cui parte il primo telo (per impostazione predefinita il primo bordo). Quando una finitura è venduta in rotoli, una voce **Wallpaper** si aggiunge all'elenco Schedules; senza di essa non compare.

- **Teli**: le pareti vengono percorse dall'angolo di partenza, attorno agli angoli, in teli larghi un rotolo. L'ultimo telo di un percorso viene contato intero. Un telo è lungo quanto l'altezza coperta dalla finitura più il trim.
- **Porte e finestre**: un telo interamente dentro una porta è un pezzo corto sopra di essa; interamente dentro una finestra sono due pezzi, sopra e sotto fino al davanzale. Un telo che incontra solo in parte un'apertura è di lunghezza piena.
- **Zone**: una parete che un'altra finitura copre per intero perde i suoi teli; dove una zona copre solo una parte dell'altezza, il telo viene tagliato all'altezza rimasta.
- **Disegno**: un telo intero parte dal rotolo alla successiva multipla della ripetizione. Con mezzo passo, ogni secondo telo parte mezza ripetizione più tardi.
- **Rotoli**: i teli interi vengono tagliati per primi, nell'ordine delle pareti, e si apre un nuovo rotolo quando il telo successivo non ci sta. Ogni pezzo corto viene poi tagliato da ciò che resta alla fine dei rotoli precedenti, a un segno che corrisponde, oppure da un rotolo nuovo. Il risultato è sempre lo stesso.
- **Computo**: per locale e finitura, i teli, i pezzi corti, la lunghezza tagliata e i rotoli toccati; per finitura una riga totale con i rotoli da acquistare, lo scarto in lunghezza e in percentuale.
- **Piano di taglio (CSV)**: il pulsante sotto il computo salva una riga per pezzo: finitura, rotolo, pezzo, locale, parete, lunghezza e segno di partenza sul rotolo. Un rotolo più corto di un telo viene segnalato nella nota del computo e non viene fatto alcun piano.

Non calcolato: pareti inclinate o curve, soffitti, teli disegnati sui prospetti. Le dimensioni dei rotoli in unità imperiali si digitano come qualsiasi lunghezza.

## Buono a sapersi

- Le finiture sono conservate nel file dell'edificio (set di proprietà `CadCraft_Finishes` sul progetto). Ogni locale che ha una finitura riceve anche il set di proprietà IFC standard `Pset_SpaceCoveringRequirements`, così altri programmi leggono i nomi.
- Il disegno delle piastrelle parte da un angolo. Un disegno centrato sul locale, un motivo (a spina di pesce, a corsi sfalsati) e il riuso dei ritagli non sono calcolati.
- Una parete curva, e un confine di locale che non è una parete (un separatore di locale), è elencato come **Other boundary** con la sua lunghezza e senza aperture.
- La voce **Finishes** di prima elenca gli strati di finitura dei tipi di muro; **Layers: area and volume** elenca ogni strato di ogni tipo stratificato. Le finiture dei locali qui sono ciò che viene applicato al locale sopra quegli strati.
- Un assistente può impostare le finiture per te con `finishes_set`: vedi [Lascia che un assistente IA lavori con il tuo modello](topic:assistants).
- Tende e tapparelle per le finestre di ogni locale hanno un proprio computo: vedi [Tende e tapparelle per ogni finestra](topic:curtains-and-blinds).
