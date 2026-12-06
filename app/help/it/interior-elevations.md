---
title: Prospetti interni
summary: Crea un foglio che mostra le quattro pareti di un locale dall'interno, con quote e marche, e salvalo come PDF.
keywords: prospetto interno, locale, muro, mobile, cucina, prospetto, foglio, PDF, quota, marca, spazio, A-501
from: 4dc3e4c3
---

## Cosa farai

Scegli un locale e ottieni un foglio che mostra le sue quattro pareti come le vedresti stando dentro. È pensato per cucine, bagni e ogni locale in cui devi vedere i mobili, le porte e le finestre su ciascuna parete.

## Crea il foglio

1. Scegli il locale. Nella pianta, con {{ui:Draw}} attivo, clicca dentro il locale. Nella vista 3D o nell'albero del modello, scegli lo spazio (un IfcSpace).
2. In **Properties**, clicca su {{ui:Interior elevations…}}.
3. La finestra si apre con il foglio.
4. Clicca su {{ui:Download PDF}} per salvarlo. Il file si chiama "<file> — Interior elevations — <room>.pdf" ed è un PDF vettoriale.
5. Clicca su {{ui:Close}} quando hai finito.

## Cosa mostra il foglio

Il foglio ha quattro viste, due per due, alla stessa scala: la più grande scala standard che entra. Sono **North wall**, **East wall**, **South wall** e **West wall**. Un cartiglio riporta il numero di tavola A-501, il titolo "Interior elevations — " con il numero e il nome del locale, il progetto e la data.

Ogni vista è tagliata a metà del locale e guarda la parete su quel lato. I muri laterali, e ciò che vi è tagliato come una finestra, appaiono come campitura grigia del taglio intorno alla vista. La vista si ferma appena oltre la faccia del muro, quindi non si vede nulla che sta dietro al muro.

Ogni vista riporta:

- la larghezza del locale sotto di essa, da faccia interna a faccia interna;
- l'altezza del locale accanto ad essa, dal pavimento al livello superiore;
- un'etichetta su ogni porta e ogni finestra di quella parete, con la sua marca (D1, W1 e così via): un riquadro per le porte e un esagono per le finestre, salvo diversa indicazione del progetto (vedi [Doors and windows](topic:doors-and-windows), Tag shapes);
- un'etichetta circolare con il numero dell'elemento su ogni elemento della libreria posato davanti a quella parete: mobili, apparecchi e attrezzature.

:::note
Le viste sono ricavate dal modello ogni volta che apri la finestra, quindi corrispondono sempre ad esso. Sposta un mobile, poi riapri la finestra.
:::

## Sui tuoi fogli

Ogni parete di ogni locale è anche una vista che puoi mettere su un foglio tuo: nel browser di progetto clicca su {{ui:New sheet}}, poi sotto **Interior elevations** aggiungi "101 Kitchen — North wall" e le altre. Viene con le stesse quote e le stesse etichette.

## Non ancora implementato

Prospetti interni nel set di tavole generato (vengono dalle **Properties** del locale o dai tuoi fogli), locali che non sono per lo più rettangolari (la vista appare quadrata su ciascun lato della scatola del locale), disegno, note o quote tue su di essi, e scelta di quali pareti mostrare. Vedi [What is not built yet](topic:not-built-yet).
