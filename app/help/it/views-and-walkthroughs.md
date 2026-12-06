---
title: Salva viste e percorsi di visita
summary: Conserva per nome le viste di camera del modello, torna ad esse, riproducile una dopo l'altra, e registra una camminata nell'edificio da riprodurre.
keywords: viste, viste salvate, camera, camere, punto di vista, scena, scene, tour, presentazione, percorso, camminata, sorvolo, registra, riproduci, percorso, animazione
from: 5846c948
---

{{ui:Views}} nella barra degli strumenti conserva le camere della vista 3D nel file del modello, così tu e chi glielo invii potete tornarvi direttamente.

## Salva una vista

1. Imposta la vista 3D: ruota, ingrandisci, nascondi ciò che non vuoi.
2. Clicca {{ui:Views}}, digita un nome (oppure tieni quello proposto) e clicca {{ui:Save view}} oppure premi {{key:Enter}}.

Salvare con un nome già presente nell'elenco aggiorna quella vista. Clicca sul nome di una vista per tornarvi; la camera si sposta lì con fluidità.

Le frecce cambiano l'ordine, la matita rinomina, il cestino elimina. Ogni modifica è un passo, quindi {{key:Ctrl+Z}} la annulla.

## Riproduci le viste

{{ui:Play the views}} passa da una vista alla successiva nell'ordine dell'elenco, fermandosi un momento su ciascuna. {{key:Esc}} oppure {{ui:Stop}} la termina.

## Registra un percorso di visita

1. Attiva [Walk](topic:walk) e inizia a camminare dentro l'edificio.
2. In {{ui:Views}}, clicca {{ui:Record a walk}}.
3. Cammina con {{key:W}} {{key:A}} {{key:S}} {{key:D}} e guardati intorno con il mouse.
4. Clicca {{ui:Stop recording}}. Il percorso viene salvato come "Walk 1", con la sua lunghezza.

Clicca su un percorso per riprodurlo come l'hai camminato. {{key:Esc}} lo ferma. Le porte si aprono per chi cammina mentre le [attraversi](topic:walk) (il video qui sotto non le mostra ancora aperte).

## Renderizza un percorso di visita come video

Clicca l'icona della pellicola accanto a un percorso. La finestra del video disegna ogni fotogramma del percorso con le impostazioni di Render che hai scelto per ultime, alla dimensione, alla frequenza di fotogrammi e alla qualità che scegli qui. Salvalo come video WebM o MP4, oppure come ZIP con un'immagine per fotogramma. I fotogrammi richiedono quanto le immagini, quindi comincia con {{ui:Quick}}.

## Commenta un percorso di visita

Clicca l'icona del fumetto accanto a un percorso. Scrivi una riga per ogni cosa detta, e inizia ogni riga con l'istante in cui comincia (`12`, `0:12` oppure `1:02.5`); una riga senza tempo segue la riga sopra dopo il tempo necessario a pronunciarla. Scegli la lingua, nella lingua del cliente se è lui che guarderà. {{ui:Preview}} riproduce le parole con la voce di questo computer e le mostra come sottotitoli; lo stesso accade ogni volta che il percorso viene riprodotto. {{ui:Save with the walk}} conserva il commento nell'IFC insieme al percorso.

Il tuo assistente connesso può scrivere il commento per te: chiedigli di guardare il percorso e le viste salvate, e imposta le righe nella lingua che indichi, come un unico passo di annullamento.

Il video renderizzato non ha un audio proprio, perché un browser non può registrare la propria voce. Salva i sottotitoli (`.srt` oppure `.vtt`) e aggiungili al video nel tuo lettore o editor video. Quali voci puoi scegliere dipende dal computer: una lingua senza voce installata ottiene comunque i sottotitoli.

## Nel file

Viste e percorsi sono conservati nell'IFC come set di proprietà `CadCraft_Views` sul progetto: IFC semplice che gli altri programmi ignorano. Sono nelle coordinate del primo modello, quindi restano validi dopo che il modello viene ricaricato o ne viene aggiunto un altro.

:::tip
Per renderizzare un'immagine da una vista salvata, vai alla vista, poi clicca [Render](topic:render).
:::
