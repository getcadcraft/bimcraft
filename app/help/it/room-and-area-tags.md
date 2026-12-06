---
title: Etichette di locali e di aree
summary: Metti un'etichetta con numero, nome e superficie su un locale o un'area. L'etichetta lo segue ed è dimensionata dalla sua altezza sulla carta.
keywords: etichetta, etichetta del locale, etichetta dell'area, etichetta locale, etichetta area, etichetta tutti, etichetta tutti i non etichettati, testo, altezza del testo, altezza su carta, annotazione
from: 83b52b07
---

## Cosa farai

Etichetti locali e aree uno alla volta oppure tutti insieme, e sposti un'etichetta dove si legge bene.

## Dove si trovano gli strumenti

- Layout a nastro: {{ui:Architecture}} › **Room & Area** › {{ui:Tag Room}} e {{ui:Tag Area}}.
- Layout classico: la barra Draw › menu {{ui:Rooms}}.
- Un locale o un'area selezionati: Properties › {{ui:Add a tag}}.

## Passi

1. Scegli {{ui:Tag Room}} e clicca in un locale, dove deve stare l'etichetta.
2. Oppure premi {{ui:Tag all untagged}} nella riga: ogni locale di questo livello che non ha un'etichetta ne riceve una, al centro. È un solo passo di annullamento.
3. Per spostare un'etichetta, selezionala con Select e trascinala. Properties ha {{ui:Put it back in the middle}}.
4. {{ui:Tag Area}} funziona allo stesso modo per le aree.

## Cosa fa un'etichetta

- Indica numero, nome e superficie, nelle tue unità di visualizzazione.
- Segue il suo locale: rinomina il locale, sposta un muro, e le parole e la posizione dell'etichetta cambiano nello stesso passo.
- È dimensionata sulla carta: {{ui:Text height on paper}} è in millimetri (2,5 per cominciare). Con una scala di vista 1:50 un'etichetta di 2,5 mm è alta 125 mm nel modello; a 1:100 è alta 250 mm.
- Un locale con un'etichetta mostra l'etichetta al posto della sua semplice dicitura.
- Quando il suo locale o la sua area scompare, l'etichetta va via con lui. Annulla le riporta entrambe.

## Su un modello di un altro programma

Quando apri un file IFC invece di disegnare il modello, i suoi locali sono gli spazi propri del file. {{ui:Tag Room}} e {{ui:Tag all untagged}} li etichettano anch'essi: clicca all'interno di uno spazio sulla pianta. Il contorno dello spazio è preso dalla sua forma, l'etichetta sta al suo centro, e la superficie è la superficie netta del pavimento dichiarata nel file, altrimenti la superficie di quel contorno. {{ui:Room}} seleziona uno di questi spazi e ne mostra superficie e perimetro; il suo nome e il suo numero restano come il file li riporta.

## Nel file IFC

Un'etichetta è un IfcAnnotation (ObjectType ROOMTAG oppure AREATAG) con il suo testo come literal di testo, e il GlobalId di ciò che designa. Il testo nel file indica la superficie in metri quadrati.

## Non ancora realizzato

- Forme di etichetta disegnate da te, e una linea guida. Le forme delle etichette di porte e finestre sono realizzate: rettangolo, cerchio, esagono o capsula, con una seconda riga (vedi [Porte e finestre](topic:doors-and-windows)). Le forme delle etichette di locali e aree restano come sono.
- Le etichette sui muri sono uno strumento separato (vedi gli stili di etichetta delle tavole).

Vedi anche [Locali e separatori di locali](topic:rooms-and-separators).
