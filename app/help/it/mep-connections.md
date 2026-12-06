---
title: Collega tubi e canali alle apparecchiature
summary: Inizia o termina un tubo o un canale su una bocca in modo che prenda la sua dimensione e il suo sistema e resti fissato ad essa, poi verifica le connessioni: bocche aperte, dimensioni e sistemi non corrispondenti, tratte senza sorgente.
keywords: mep, collega, connessione, connessioni, bocca, bocche, bocca aperta, dimensione non corrispondente, sistema non corrispondente, sorgente, verifica connessioni, fissato, segue, sposta apparecchiatura, ifcrelconnectsports, coordinamento
from: 6e37ca65
---

## Cosa farai

Unisci le tratte alle apparecchiature così il modello è un unico sistema connesso: l'uscita di una pompa al tubo che ne parte, il collo di un diffusore al suo canale di diramazione. Poi lascia che BimCraft elenchi ciò che non è collegato.

## Disegna da una bocca

1. Scegli {{ui:Pipe}} oppure {{ui:Duct}}.
2. Porta il puntatore su una bocca di un'apparecchiatura (i piccoli cerchi; una bocca aperta è disegnata con il colore di avviso). Il puntatore vi si aggancia e dice **on a port**.
3. Clicca: la tratta parte all'altezza della bocca e **prende la sua dimensione e il suo sistema** (un tubo prende anche il materiale usuale del sistema). La riga di stato dice cosa ha preso.
4. Disegna come al solito. Terminare una tratta su un'altra bocca fissa anche quell'estremità.

L'estremità di una tratta su una bocca è **fissata** ad essa: sposta o ruota l'apparecchiatura (in Properties) e l'estremità della tratta la segue; modifica la tratta e quell'estremità resta sulla bocca. Quando una rete di canali è stata instradata a partire dall'apparecchiatura, il resto segue: gli angoli della dorsale restano squadrati, i pezzi della dorsale si spostano insieme, e le diramazioni che poggiano sulla dorsale vanno con essa, con un piccolo scarto inserito in una gamba dove un diffusore deve restare fermo. Quando allungare le gambe non può mantenere ogni diramazione unita (uno spostamento laterale maggiore di quanto una gamba possa assorbire, una gamba troppo corta per i suoi raccordi, oppure uno spostamento oltre un tee), la rete di canali tra l'apparecchiatura e i suoi diffusori viene ri-instradata con lo stesso router di Route ducts automatically. Dimensioni, sistema, isolamento e le altre impostazioni di ogni tratta vengono mantenute, la riga di stato dice che la rete è stata ri-instradata, e un solo Undo riporta indietro lo spostamento e i vecchi percorsi insieme. Se non si trova un percorso, lo spostamento avviene comunque e i canali restano uniti per quanto possibile; la riga di stato indica ogni diramazione lasciata aperta e il perché, e Check connections elenca le stesse estremità aperte con il motivo. Se anche così una gamba risultasse troppo corta per i suoi raccordi, lo spostamento viene rifiutato e non cambia nulla. I canali vengono ri-instradati solo quando l'intera rete ha una sola sorgente; i tubi e le tratte disegnate a mano con le proprie estremità aperte seguono come prima.

## Verifica le connessioni

Apri {{ui:Build}} e clicca su {{ui:Check connections}}. L'elenco sotto la barra mostra:

| Riga | Cosa significa |
|---|---|
| A port is not connected | Un'apparecchiatura ha una connessione a cui non è collegato nulla |
| Nothing on its end | Una tratta finisce nel vuoto |
| Joined ports of different sizes | Una tratta di una dimensione incontra una bocca o una tratta di un'altra senza un riduttore (diametro nominale di un tubo, forma e lati di un canale) |
| Joined ports of different systems | Per esempio un canale di ripresa su un diffusore di mandata |
| A pipe joined to a duct | Due connessioni di tipo diverso si incontrano |
| No equipment in its network supplies it | Nulla di ciò a cui una tratta è unita, per quanto lontano, ha un'uscita. Gli scarichi, le acque meteoriche e gli sfiati non vengono verificati: la loro acqua arriva dagli apparecchi sanitari |
| Fixed to a port of equipment that is not in the model any more | L'apparecchiatura è stata eliminata; ridisegna l'estremità o elimina la tratta |

Gli errori vengono prima. Clicca su una riga per selezionare ciò che nomina. {{ui:Close}} nasconde l'elenco. Il controllo legge il modello così come è disegnato: verifica connessioni e dimensioni, mai portate, pressioni o bilanciamenti.
