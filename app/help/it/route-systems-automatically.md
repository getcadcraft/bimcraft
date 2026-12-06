---
title: Instrada automaticamente canali, scarichi, tubi dell'acqua e del refrigerante
summary: Nel controllo delle interferenze, BimCraft trova un percorso attorno al modello aperto per canali, scarichi a gravità, acqua fredda e calda, e tubi del refrigerante split o multi-split, e disegna le tratte con i loro raccordi in un unico passo di annullamento. È un ausilio di disegno: dimensioni, pendenze e verifiche vengono dalle tabelle del programma e dai numeri che digiti; nulla qui dice che un progetto rispetta un codice.
keywords: instradamento automatico, autoroute, instrada canali, instrada tubi, scarico, sanitario, gravità, colonna, sfiato, sifone, acqua, acqua calda, anello di ritorno, ricircolo, refrigerante, split, multi-split, VRF, lunghezza equivalente, kit di derivazione, Y
from: 73ceac5b
---

## Cosa farai

Lasci che BimCraft disponga una rete di tratte tra connettori che già si trovano nel modello, aggirando muri e travi, poi la verifichi con numeri che puoi vedere.

## Passi

1. Apri il modello e il controllo delle interferenze. Sotto **Route ducts automatically** scegli un'unità di trattamento aria e i suoi terminali, e digita la portata d'aria di ciascun terminale, oppure sotto **Route other systems automatically** scegli un sistema. La portata d'aria che digiti viene conservata su ogni terminale (nel modello e nel file IFC salvato), così {{ui:Calculations}} > **Ducts** dimensiona a partire da essa senza doverla digitare di nuovo.
2. **Scarico sanitario a gravità.** Digita la posizione dello scarico principale e, se le hai, le posizioni delle colonne. Spunta **Route every storey in one go** per prendere ogni piano che ha apparecchi: lo scarico di ciascun piano incontra la colonna alla propria quota, e la colonna va da sopra il rubinetto più alto fino al suo piede. Premi {{ui:Route}}.
3. **Sifone fino allo sfiato.** Il pannello elenca la distanza da ciascun sifone al proprio sfiato. Digita la massima che il tuo codice consente in **Most from a trap to its vent**; ogni apparecchio che la supera viene elencato come non fatto, con i millimetri in più. Spunta **Vent through the stack** quando gli apparecchi non hanno una propria derivazione di sfiato: la distanza allora viene misurata fino alla colonna. BimCraft non fornisce una tabella di codice per questo: il numero lo digiti tu.
4. **Acqua fredda e calda.** Scegli la sorgente, digita la pressione alla sorgente e la pressione che ti serve a un apparecchio. Spunta **Hot water**, scegli l'attacco caldo dello scaldabagno, e spunta **Return loop** per terminare una linea di ritorno sull'attacco **hot-return** dello scaldabagno, o su un altro attacco che scegli (quello termina 150 mm più corto, aperto, perché tu lo colleghi).
5. **Split, multi-split e VRF.** Scegli l'unità esterna, spunta le unità interne e digita la potenza di ciascuna. Digita i limiti dai dati del tuo costruttore. Digita la **lunghezza equivalente** di una curva e di un kit di derivazione (i valori del costruttore), e la lunghezza massima e quella totale vengono verificate sulle lunghezze equivalenti.
6. Premi {{ui:Route}}. Il pannello dice quante tratte ha disegnato, e ciò che non è riuscito a fare e perché. {{ui:Undo}} riporta indietro tutto in un solo passo.

## Cosa dovresti vedere

Tubi con gomiti, tee e riduttori (una dorsale di canale scende a ciascuna dimensione propria del diffusore attraverso una transizione, così Check connections non trova dimensioni non corrispondenti); scarichi che cadono almeno della pendenza minima per la loro dimensione; tubi di sfiato agli apparecchi; linee del refrigerante come coppia liquido e gas che gira allo stesso modo a ogni angolo, con un kit di derivazione contrassegnato dove una derivazione lascia la dorsale.

## Buono a sapersi

- Dove uno scarico incontra un altro scarico, la derivazione si inclina verso di esso a 45 gradi nel verso del flusso, e il modello disegna lì una **wye** (un raccordo di tubo IFC del tipo di giunzione, chiamato Wye). Dove lo scarico non ha un tratto dritto sufficiente (una curva, un cambio di dimensione o un'altra derivazione vicina) oppure il braccio inclinato incontrerebbe qualcosa nel modello, la derivazione entra dritta e il modello disegna un tee. Verificare che la distanza sifone-sfiato sia ammessa spetta a te.
- L'acqua calda usa l'attacco caldo proprio dell'apparecchio quando la sua famiglia ce l'ha, e un attacco a 100 mm accanto a quello freddo quando non ce l'ha.
- Le linee del refrigerante partono tra le due bocche di ciascuna unità. Quando le due bocche di un'unità sono troppo vicine per una curva, la coppia resta centrata tra di esse.
- La rete idrica usa la curva di domanda e i numeri di attrito mostrati nei calcoli; sostituiscili con quelli del tuo codice prima di fare affidamento sulle pressioni.
- Le case grandi possono richiedere mezzo minuto o più, soprattutto per la rete calda.
- Questo è un ausilio di disegno. Una persona qualificata verifica dimensioni, pendenze, sfiati e pressioni con il codice che si applica.

## Avanti

[Verifica le interferenze](topic:clash-check) · [Verifica tubi e canali rispetto alla struttura](topic:mep-against-structure) · [Collegamenti tra tubi e apparecchiature](topic:mep-connections)
