---
title: Disegna a grandezza reale, annota per scala
summary: L'edificio è sempre disegnato a grandezza reale. Testi, quote, etichette, nomi dei locali, cerchietti della griglia e simboli sono dimensionati sul foglio, in millimetri come stampati, e mantengono quella dimensione quando la scala di un disegno passa da 1:100 a 1:50.
keywords: scala delle annotazioni, annotativo, dimensione del testo, altezza del testo, altezza su carta, dimensione del testo delle quote, dimensione dell'etichetta, dimensione del nome del locale, cerchietto della griglia, dimensione del simbolo, scala del disegno, 1:50, 1:100, standard dello studio, lettering, disegna a 1:1, grandezza reale, testo sulla tavola
from: eb90ac5d
---

## Cosa farai

Imposta una volta, per l'edificio, quanto devono essere alte le scritte dei tuoi disegni sulla carta. Non scali mai il modello e non ridimensioni mai il testo in funzione della scala: BimCraft calcola la dimensione dall'altezza sulla carta e dalla scala del disegno.

## Come funziona

- Il modello è a grandezza reale. Un muro lungo 10 m è lungo 10 000 mm a ogni scala.
- Un'annotazione ha un'**altezza su carta**: l'altezza di una lettera maiuscola sul foglio stampato, in millimetri.
- A una scala di 1:100 un testo di 2,5 mm è alto 250 mm nel modello; a 1:50 è alto 125 mm. Sulla carta è di 2,5 mm in entrambi i casi.
- I simboli di pianta (elettrici, idraulici) sono disegnati in millimetri su carta e seguono la stessa regola.

## Passi

1. Apri il browser di progetto. Sotto {{ui:Sheets}} clicca su {{ui:Annotation sizes…}}.
2. Digita un'altezza in millimetri per le categorie che vuoi impostare: {{ui:Notes and labels}}, {{ui:Dimension text}}, {{ui:Tags and level names}}, {{ui:Room names}}, {{ui:Grid bubble letters}}, {{ui:View titles on sheets}} e {{ui:Schedule text}}. Una casella vuota mantiene la dimensione predefinita di BimCraft, mostrata in grigio.
3. Clicca su {{ui:Save}}. È un unico passo che puoi annullare.

La stessa finestra imposta la forma e la seconda riga delle etichette di porte e finestre: vedi [Doors and windows](topic:doors-and-windows), Tag shapes.

Ogni tavola, il set di tavole, il PDF della pianta e i prospetti e le sezioni usano da quel momento queste dimensioni. Lo spazio tra una linea di quota e il suo testo, la dimensione di un cerchietto della griglia e l'altezza di una riga di abaco crescono insieme con il loro testo.

## Una pianta con una scala propria

Assegna alla pianta una scala nel suo intervallo di vista ({{ui:Scale}}; vedi [Views and sheets](topic:views-and-sheets)). Allora:

- a schermo, i nomi dei locali, le etichette, il testo delle quote e i cerchietti della griglia sono disegnati alla loro dimensione stampata rispetto al modello, così ciò che vedi è ciò che mostrerà la tavola;
- i simboli di pianta e le loro etichette sono dimensionati per quella scala. Se passi la scala da 1:100 a 1:50, nel modello sono la metà e sulla carta restano uguali.

Una pianta senza una scala propria mantiene il suo testo fisso a schermo, e i suoi simboli sono dimensionati per 1:50 (1/4" = 1'-0" in piedi e pollici), come prima.

## Le dimensioni del tuo studio

Con l'add-on Default Policies attivo, imposta le altezze dello studio in Settings › Global › Default Policies › {{ui:Annotation sizes on paper}}. Un nuovo edificio le adotta quando clicchi su Create. In un edificio già avviato, la finestra ha {{ui:Use my office's sizes}}. Vedi [Default Policies](topic:default-policies).

## Le dimensioni di un pacchetto normativo

Un pacchetto normativo può indicare le altezze del testo richieste per il suo luogo (l'add-on Building regulations, convenzioni di disegno). Spunta il pacchetto in Settings › Building regulations, poi nella finestra clicca su {{ui:Use a regulation pack's sizes}}: le caselle si riempiono, tu le controlli e salvi. Una dimensione che un pacchetto indica in punti è una dimensione del carattere, e viene convertita in un'altezza delle maiuscole: controllala. Non si imposta nulla finché non salvi.

## Cosa dovresti vedere

- La stessa altezza del testo in millimetri su una tavola a 1:100 e su una tavola a 1:50, mentre la pianta è il doppio a 1:50.
- Le dimensioni viaggiano con l'edificio: sono salvate nel suo file IFC.

## Da sapere

- Le dimensioni predefinite di BimCraft sono quelle che le sue tavole hanno sempre usato (circa 1,5 mm di maiuscole per il testo delle quote). Non sono uno standard di disegno: imposta quelle del tuo studio.
- Un'altezza deve essere compresa tra 0,5 e 50 mm.
- Il lettering del cartiglio e le legende delle keynote non rientrano in questo: mantengono le proprie dimensioni.
