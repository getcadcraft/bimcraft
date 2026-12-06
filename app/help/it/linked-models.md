---
title: Collega altri modelli per il coordinamento
summary: Mostra un altro modello IFC accanto al tuo per riferimento (mai unito), posizionalo con coordinate condivise, coordinate di mappa o due punti, aggancialo mentre disegni, e ricaricalo quando il suo file cambia.
keywords: collegamento, modello collegato, riferimento, xref, coordinamento, federazione, struttura, MEP, consulente, coordinate condivise, rilievo, coordinate di mappa, ricarica, scarica, riferimento documento, IfcDocumentReference
from: b66c30c6
---

## Cosa farai

Disegni in rapporto al modello di un consulente (la struttura, gli impianti, l'edificio esistente) senza copiare nulla nel tuo file.

Un **modello collegato** è mostrato nella vista 3D e tagliato nelle tue piante come linee sottili, ma non viene mai modificato e non viene mai salvato nel tuo modello. Il tuo modello conserva solo il collegamento: il nome del file e dove va.

## Collega un modello

1. Nella sezione {{ui:Linked models}} del pannello a sinistra, clicca su {{ui:Link a model…}} e scegli il file IFC. Compare subito, e la sua riga dice **Shown**.
2. Scegli dove va in {{ui:Placement}}:
   - **Shared coordinates** (come impostazione iniziale): le sue coordinate sono le tue, come quando entrambi i modelli sono stati impostati dalla stessa origine.
   - **Map coordinates**: le coordinate di mappa di entrambi i file li allineano (entrambi devono avere una conversione di mappa; BimCraft lo segnala quando uno non ce l'ha).
   - **By two points…**: clicca su un punto del modello collegato, poi dove deve andare nel tuo; poi una seconda coppia. Il collegamento viene spostato e ruotato (attorno alla verticale) per adattarsi.
3. Ogni modifica di collegamento e di posizionamento è un passo: {{key:Mod+Z}} la annulla.

## Lavora con esso

- Le piante mostrano il modello collegato tagliato all'altezza di taglio del livello, come linee sottili, e lo strumento {{ui:Wall}} e gli altri strumenti di disegno si agganciano ai suoi angoli e spigoli.
- Scegli i suoi elementi nella vista 3D per leggerne le proprietà; un modello collegato non è mai quello che modifichi, quindi il suo pulsante di scelta in {{ui:Models}} è spento.
- **Il file è cambiato?** Quando il browser può osservare il file (un file aperto con il suo selettore, oppure in Studio), BimCraft ricarica il collegamento da solo pochi secondi dopo che il file viene salvato di nuovo, e lo comunica. Altrimenti clicca su {{ui:Reload}}.
- {{ui:Unload}} lo nasconde e libera la memoria; il collegamento resta nel tuo modello. {{ui:Load…}} lo mostra di nuovo (scegli tu il file: un browser non può aprire un file per nome da solo).
- La × rimuove il collegamento dal tuo modello.

## Cosa dovresti vedere

- Nel tuo file IFC: un IfcDocumentReference per ogni collegamento (il nome del file), collegato al progetto, e dove va nell'insieme di proprietà del progetto CadCraft_Links. Riaprendo il tuo modello, i suoi collegamenti sono elencati come **Not loaded** finché non li carichi.

:::note
Le verifiche delle interferenze, Compare e Find possono usare un collegamento caricato come qualsiasi altro modello aperto: vedi [See several IFC models together](topic:several-models).
:::

:::tip
Un modello degli impianti può mettere le sue prese, i suoi interruttori e i suoi quadri sui muri di un collegamento caricato, ed eseguire il controllo dell'illuminazione e il carico per locale sui locali del collegamento: vedi [Use the rooms and walls of a linked model](topic:linked-models-for-services).
:::
