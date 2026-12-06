---
title: Prospetti, sezioni e tavole
summary: Traccia le linee di sezione sulla pianta, poi apri Tavole per un insieme pronto per la stampa ricavato dal modello: piante di ogni livello, i quattro prospetti, sezioni dell'edificio, abachi e orditura delle pareti, con cartigli e scale, come un unico PDF.
keywords: tavole, set di disegni, documenti di costruzione, stampa, plot, pdf, prospetto, prospetti, prospetto nord, sezione, sezione dell'edificio, linea di sezione, taglio, linee nascoste, cartiglio, numero di tavola, scala, 1/4" = 1'-0", 1:50, 1:100, carta, 11x17, 24x36, A3, A1, set per la concessione
from: 3760e0f7
---

## Cosa farai

Crei un set di disegni dal modello: la pianta di ogni livello, i prospetti nord, est, sud e ovest, una sezione dell'edificio per ogni linea di sezione, gli abachi di porte, finestre, locali e legname, e un prospetto di ogni parete intelaiata. Il set viene ridisegnato dal modello ogni volta che lo apri, quindi corrisponde sempre a ciò che hai costruito.

## Disegna una linea di sezione

1. Su un livello, apri {{ui:Build}} e scegli {{ui:Section line}}.
2. Clicca dove inizia la linea e dove finisce. La linea corta al suo centro indica il lato verso cui guarda la sezione: la sinistra della linea, andando dal primo clic al secondo.
3. La linea appare sulla pianta con le sue teste e la sua lettera (A, poi B, e così via).

Seleziona la linea per modificarla in **Properties**: la sua lettera, **Flip the view** per guardare dall'altra parte, e **Look as far as** per fermare la vista a una distanza impostata dietro il taglio (0 mostra tutto ciò che sta dietro). Premi {{key:Delete}} per rimuoverla.

## Apri le tavole

1. Clicca su {{ui:Sheets}} nella barra del modello (accanto a {{ui:Print}}).
2. Le tavole sono elencate a sinistra: **A-101** e seguenti per le piante, **A-201** per i prospetti, **A-301** per le sezioni, **A-401** per gli abachi e **S-101** per l'orditura delle pareti. Clicca su una per vederla.
3. Scegli la **Paper**: Letter, Tabloid (11 × 17), Arch D (24 × 36), A3 o A1. La carta mantiene il suo nome standard e la sua dimensione è scritta nelle {{ui:Units}} che hai scelto, per esempio *Letter · 8.5 × 11 in* oppure *A3 · 297 × 420 mm*.
4. Clicca su {{ui:Download the set as PDF}}: una pagina per tavola.
5. Oppure clicca su {{ui:DWG or DXF}} per ogni pianta, prospetto e sezione in un unico disegno CAD in scala reale: vedi [Salva una pianta, un prospetto o una sezione come DWG o DXF](topic:save-dwg-dxf).

## Note standard da un pacchetto normativo

Su una tavola, {{ui:Standard notes}} permette di collocare note da un pacchetto normativo (per disciplina) nella colonna destra della tavola. Ogni nota conserva il pacchetto e la clausola da cui proviene, e la tavola stampata indica quando quel pacchetto non è verificato. Le note sono un punto di partenza: la persona responsabile del disegno decide cosa dicono. Richiedono l'add-on Building regulations.

## Cosa c'è sulle tavole

- Le **piante** mostrano muri, porte, finestre, locali con le loro superfici, quote e linee di sezione, alla scala standard più grande che entra: 1/4" = 1'-0" o più piccola (1:50 o più piccola in millimetri).
- I **prospetti** sono disegnati dal modello 3D con le linee nascoste rimosse, due per tavola, tutti alla stessa scala, con una linea di terra sotto di essi. Il tetto, le fondazioni e il terreno appaiono come sono modellati.
- Le **sezioni** riempiono ciò che il taglio attraversa (muri, solai, tetto) e disegnano ciò che si vede oltre di esso.
- **Prospetti e sezioni portano le loro annotazioni**: un segno per ogni livello con il suo nome e la sua altezza a destra, l'altezza tra i livelli a sinistra, e su un prospetto la larghezza dell'edificio sotto di esso e un'etichetta (D1, W1) su ogni porta e finestra in una parete rivolta verso di te. Per i muri di un singolo locale vedi [Prospetti interni](topic:interior-elevations).
- Gli **abachi** sono le stesse tabelle di {{ui:Schedules}} nella barra del modello.
- L'**orditura** mostra i montanti, i correnti, gli architravi e i davanzali di ogni parete intelaiata come visti dal suo esterno, così una squadra può tracciarla. Vedi [Intelaiature di pareti, solai e tetti](topic:framing).
- **Ogni livello con qualcosa sopra ha la sua pianta**, anche in un modello aperto da un altro programma (non solo i livelli con muri che hai disegnato).
- **Piante di orditura:** ogni livello con travi, membrature o pilastri riceve una pianta di orditura (**S-1xx**, dopo le piante): solo quegli elementi, visti dall'alto. L'esportazione DWG o DXF non porta ancora le piante di orditura.

Ogni tavola ha un cartiglio con il suo numero, il suo titolo, il nome del file e la data.

Su una tavola tua, fai doppio clic su una vista inserita per aprirla, e usa {{ui:On sheet}} sopra una vista aperta per tornare (argomento della guida: Viste e tavole).

:::tip
Le tavole vengono dal modello: per cambiare un disegno, cambia il modello e apri di nuovo {{ui:Sheets}}.
:::

:::note
Prospetti e sezioni mostrano solo linee e riempimenti: quote, segni di livello e note su di essi non sono ancora realizzati.
:::

:::tip
Un cartiglio che disegni può stampare i campi propri del progetto, come il committente o il numero della concessione, con gli stessi campi in ogni tavola (argomento della guida: Informazioni di progetto, con campi e gruppi propri).
:::
