---
title: Posiziona un blocco parametrico alla dimensione che ti serve
summary: Alcuni elementi di libreria sono blocchi parametrici: un solo elemento, qualunque dimensione. Imposta le sue misure nella scheda Library, guarda la pianta seguirle, poi posizionalo. Per cambiare una misura in seguito, sostituiscilo.
keywords: blocco parametrico, parametrico, misure, larghezza, profondità, tabella delle misure, allunga, blocco dinamico, libreria, librarycraft, posiziona, sostituisci, variante
from: 4747c62f
---

## Cosa farai

Posizioni un elemento di libreria che non ha una dimensione fissa: un tavolo di qualunque larghezza, una fila di parcheggio con qualunque numero di stalli, una sezione di acciaio scelta da una tabella di dimensioni. Imposti le misure prima di posizionarlo.

## Imposta le misure e posizionalo

1. Apri la scheda {{ui:Library}}, cerca l'elemento e clicca la sua scheda. Cercando `parametric` si elenca l'insieme di partenza.
2. Sotto il nome, {{ui:Sizes}} elenca ciò che puoi impostare. Sotto ogni campo c'è ciò che accetta, per esempio `600 to 3000, steps of 50`.
3. Digita una misura, oppure scegli da un elenco. Un valore tra due passi si sposta al passo più vicino. La pianta, la larghezza e la profondità seguono.
4. Clicca {{ui:Place in plan}} (oppure {{ui:Place in model}} nella vista 3D) e posizionalo come qualunque elemento: vedi [Posiziona attrezzature e arredi dalla libreria](topic:place-from-library).

Alcuni blocchi hanno una tabella di misure in cima a {{ui:Sizes}}: scegliere una riga imposta più misure in una volta. Cambiandone una a mano, la tabella mostra {{ui:Custom}}. Un valore contrassegnato "worked out from the others" segue le misure che hai impostato.

{{ui:Back to the sizes it came with}} cancella ciò che hai digitato.

## Cosa viene posizionato

L'elemento posizionato prende il nome dell'elemento e delle misure che hai cambiato, per esempio *Parametric table, rectangular — Width 2400, Depth 900*. Nelle {{ui:Properties}}, la casella **Library item** ha una riga **Variant** con quelle misure, e l'IFC conserva ogni valore in `CadCraft_LibraryItem` (`VariantValues`), così un abaco o un altro programma può leggerli.

## Cambia una misura in seguito

Un blocco posizionato è un elemento ordinario. Per cambiare una misura:

1. Selezionalo e clicca {{ui:Swap item…}} nella casella **Library item**. Si apre la scheda {{ui:Library}}.
2. Apri lo stesso blocco, imposta le nuove misure e clicca {{ui:Swap … to this}}.

:::note
In CadCraft un blocco parametrico resta attivo dopo il posizionamento: trascini le sue maniglie oppure digiti le misure nelle Properties. In BimCraft imposti prima le misure. Entrambi disegnano lo stesso blocco a partire dagli stessi valori.
:::

## Non ancora disponibile

- Maniglie sull'elemento posizionato. Le misure si impostano nella scheda Library.
- Un corpo 3D che segue le misure, per un blocco il cui corpo è una mesh. Un blocco senza corpo, oppure con un corpo a scatola, segue.
