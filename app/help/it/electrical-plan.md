---
title: L'impianto elettrico in pianta
summary: Posiziona prese, interruttori, luci, sensori, scatole di derivazione e quadri nella pianta con gli stessi simboli dell'add-on Electrical di CadCraft, collega gli interruttori alle luci che accendono, e elenca dispositivi e circuiti negli abachi.
keywords: elettrico, impianto elettrico, pianta elettrica, presa, ricettacolo, doppia, interruttore, deviatore, dimmer, luce, plafoniera, faretto da incasso, downlight, sensore di movimento, scatola di derivazione, quadro, quadro di distribuzione, circuito, carico, watt, ampere, linea dell'interruttore, abaco dei dispositivi, abaco del quadro
from: d42cd070
---

## Cosa farai

Disegna l'impianto elettrico della casa nel modello: prese, interruttori e quadri sui muri, luci e sensori sul soffitto. Ogni dispositivo è un vero elemento elettrico nel file IFC, con la sua etichetta, il suo circuito e il suo carico, e gli interruttori ricordano le luci che accendono.

## Posiziona i dispositivi

1. Su un livello, apri {{ui:Build}} e scegli {{ui:Electrical}}.
2. Scegli il dispositivo: prese (alimentazione, dati, telefono, audio-video), interruttori e sensori (anche un termostato e un temporizzatore), luci, rilevatori e allarmi, una scatola di derivazione, un quadro o un sottoquadro.
3. Digita un **Circuit** se lo conosci (un nome qualsiasi: 1, 2, A-3). Lascia vuoto **Mounting height** per l'altezza usuale di quel dispositivo.
4. Clicca nella pianta. Prese, interruttori e quadri vanno sulla faccia del muro più vicino, rivolti verso il locale; luci, sensori e scatole di derivazione vanno sul soffitto dove clicchi.

I dispositivi ricevono la loro etichetta man mano che li posi: **R** per le prese, **S** per gli interruttori, **L** per le luci, **M** per i sensori di movimento, **J** per le scatole di derivazione, **P** per i quadri. I dispositivi su un muro si spostano con esso quando sposti il muro.

Preferisci cercare per immagine? Apri la **Symbol palette** da {{ui:Build}} per trovare un dispositivo per nome, metti una stella a quelli che usi e posizionalo con un clic: vedi [The symbol palette](topic:symbol-palette).

## Collega gli interruttori alle luci

1. Seleziona un interruttore (o un sensore di movimento) e clicca su **Link lights** in **Properties**.
2. Clicca su ogni luce che accende. Clicca di nuovo su una luce collegata per scollegarla.
3. Premi {{key:Enter}} oppure clicca su **Done**.

La pianta disegna una curva tratteggiata dall'interruttore a ciascuna delle sue luci. Le **Properties** di una luce mostrano quali interruttori la accendono.

## Il locale in cui si trova un dispositivo

Ogni dispositivo sa in quale locale si trova. Un dispositivo su un muro sta nel locale verso cui guarda; un dispositivo a soffitto sta nel locale sotto cui si trova. Properties mostra **Room**, e l'abaco **Electrical devices** ha una colonna **Room** (numero e nome, per esempio 101 Kitchen).

Resta aggiornato: rinomina o rinumera il locale, sposta il dispositivo, oppure sposta un muro, e il locale segue nello stesso passo. Un dispositivo sulla faccia esterna di un edificio, o in uno spazio che non è un locale, dice che non si trova in un locale.

Il locale viene anche scritto nel file, nell'insieme di proprietà del dispositivo `CadCraft_Location` (Room, RoomNumber, RoomName), così Find, Color by property e un abaco dei tag possono usarlo, e lo può usare anche un altro programma. I simboli di pianta e gli elementi collegati a un simbolo ricevono lo stesso insieme; vedi [Symbol palette](topic:symbol-palette).

## Lascia che il tuo assistente li posizioni

Con un assistente collegato (Settings › Assistants, con le modifiche consentite), puoi chiederli a parole: "metti una presa doppia ogni 2 m lungo i muri del soggiorno, a 300 mm di altezza, sul circuito 3", oppure "aggiungi una luce a soffitto con il suo interruttore vicino alla porta". L'assistente usa cinque strumenti: `devices_add`, `device_change`, `lights_set`, `devices_delete` e `devices_list`. Creano gli stessi dispositivi che crea lo strumento Electrical, sugli stessi muri e con gli stessi tag, circuiti, carichi e altezze, e ogni chiamata è un passo di annullamento.

Un dispositivo non riceve mai un tipo che lo strumento Electrical non ha: un tipo sconosciuto viene rifiutato e all'assistente viene fornito l'elenco. Una presa o un interruttore deve stare entro 600 mm da una faccia di muro, come un clic, altrimenti la chiamata viene rifiutata e non si posiziona nulla. Le altezze predefinite sono in millimetri: 300 per le prese, 1100 per gli interruttori; un dispositivo a soffitto pende dal soffitto.

## Cambiali e elencali

Seleziona un dispositivo per cambiarne il tag, il circuito, il carico (watt) e l'altezza di montaggio. Selezionane più d'uno per metterli tutti sullo stesso circuito in una volta. Premi {{key:Delete}} per rimuoverne uno; una luce eliminata viene tolta dai suoi interruttori.

Un circuito può essere più di un'etichetta: può appartenere a un quadro, con un interruttore automatico e un cavo, ed essere verificato per carico e caduta di tensione. Vedi [Circuits, the panel schedule and voltage drop](topic:electrical-circuits). Se i tuoi muri sono in un modello collegato, vedi [Use the rooms and walls of a linked model](topic:linked-models-for-services).

In {{ui:Schedules}} scegli **Electrical devices** per ogni dispositivo con il suo piano, circuito, carico, altezza e le luci che ciascun interruttore accende, oppure **Circuits** per i dispositivi di ogni circuito, il carico totale e la corrente. Entrambi sono anche nel foglio dell'abaco del set di tavole: vedi [Elevations, sections and sheets](topic:sheets).

:::note
Le altezze di montaggio e i carichi sono valori di pianificazione predefiniti (una presa a 16" di altezza e 200 W, un interruttore a 48", una luce a soffitto da 60 W), non un progetto: l'elettricista o l'ingegnere dimensionano i circuiti e verificano il codice.
:::

:::tip
I simboli sono quelli che l'add-on Electrical di CadCraft disegna nelle tavole d'installazione, quindi una pianta di una delle due app si legge allo stesso modo.
:::
