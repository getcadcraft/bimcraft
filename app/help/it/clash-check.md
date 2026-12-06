---
title: Verifica le interferenze
summary: Trova i punti in cui gli elementi di un insieme urtano quelli di un altro (canalizzazioni che attraversano travi, muri che entrano nei solai), in un modello o in più modelli, con una tolleranza, e trasforma un'interferenza in una segnalazione.
keywords: interferenza, rilevamento interferenze, verifica interferenze, interferenza rigida, interferenza, collisione, coordinamento, sovrapposizione, tolleranza, mep, struttura
from: 58b7f619
---

## Cosa farai

Trova i punti in cui due insiemi di elementi si urtano, per esempio tutto il modello degli impianti rispetto alla struttura, poi esamina ciascuno e conserva come segnalazioni quelli che contano.

## Passi

1. Apri un modello IFC, e aggiungi gli altri con {{ui:Add a model…}} se controlli più modelli insieme. Vedi [See several IFC models together](topic:several-models).
2. Apri {{ui:Clash check}} nel pannello a sinistra.
3. In {{ui:Check}} e {{ui:Against}}, scegli due insiemi: gli elementi che hai selezionato, una classe (su ogni modello aperto), un insieme di ricerca salvato (vedi [Find elements by class, name or property](topic:find)), oppure tutto.
4. Imposta quanta sovrapposizione ignorare, in metri. 0,01 ignora gli elementi che si toccano appena.
5. Lascia spuntato {{ui:Leave out parts joined at a port}} per saltare un raccordo e il tubo o il canale a cui è collegato: si incontrano nel loro punto comune per progetto. Deselezionalo per controllare anche quelle coppie.
6. Clicca su {{ui:Run}}. Il controllo viene eseguito in sottofondo; {{ui:Cancel}} lo ferma.
7. Clicca su un risultato per vederlo: i due elementi vengono selezionati e mostrati, tutto il resto è trasparente, e la vista fa lo zoom su di essi.
8. Clicca su {{ui:Make an issue of it}} sotto un risultato per descriverlo nella scheda {{ui:Issues}}. Vedi [Issues and BCF files](topic:issues-bcf).

## Usa un set di regole

Un set di regole conserva un'intera configurazione sotto un nome, così un team può eseguire sempre lo stesso controllo.

1. In {{ui:Clash check}}, apri {{ui:Rule sets}} e clicca su {{ui:New rule set}}.
2. Dagli un nome. Aggiungi delle coppie: ogni coppia controlla la prima categoria rispetto alla seconda ({{ui:Add a pair}}). Una categoria è una delle scelte che il modulo elenca: una classe, un insieme di ricerca salvato, gli insiemi della struttura, o tutto.
3. Imposta la tolleranza e, se vuoi interferenze di distanza (soft), {{ui:Keep clear by}}: le parti che si avvicinano più di questa distanza senza toccarsi vengono elencate anch'esse, contrassegnate con {{ui:Clearance}}. 0 controlla solo le sovrapposizioni.
4. Sotto {{ui:Ignore}}, scegli cosa escludere: le parti unite a una porta, le parti dello stesso sistema, una parte e l'elemento che la ospita (una porta e il suo muro), e le sovrapposizioni fino a una dimensione che digiti, utile per ciò che si tocca soltanto.
5. Clicca su {{ui:Save rule set}}. Viene salvato insieme al file. Sceglilo in {{ui:Rule set}} e clicca su {{ui:Run}}: le scelte del modulo vengono sostituite da quelle del set di regole.
6. {{ui:Copy}} crea un secondo set da modificare; {{ui:Export}} scrive un set (oppure {{ui:Export all}}) in un piccolo file JSON; {{ui:Import}} legge un file del genere in questo modello. Un nome già usato riceve un numero in aggiunta.

Il controllo di distanza misura dagli spigoli di ciascuna parte alle facce dell'altra, in entrambi i sensi. È esatto per le mesh ordinarie; due spigoli lunghi che si passano accanto senza un vertice vicino possono sfuggire quando sono appena dentro la distanza.

## Confronta con l'ultima esecuzione

Ogni esecuzione viene salvata con il file e mostra, per ogni interferenza, se è {{ui:New}}, {{ui:Still active}} oppure, nell'elenco {{ui:Resolved since the last run}}, scomparsa. Un'interferenza è riconosciuta dalla coppia di elementi; se un elemento è stato ridisegnato e ha un nuovo id, l'interferenza viene abbinata per posizione, entro la tolleranza, quindi non viene contata come risolta e nuova.

- {{ui:Approve this clash}} (sotto il risultato aperto) la contrassegna come accettata così com'è. Resta approvata nelle esecuzioni successive, e l'approvazione è salvata nel file. {{ui:Take approval back}} la annulla.
- Chiudi il file e riaprilo: l'ultima esecuzione viene elencata di nuovo, e una nuova esecuzione viene confrontata con essa.

## Raggruppa le interferenze

Più interferenze con la stessa causa possono essere gestite come un unico gruppo. Un gruppo ha un nome, uno stato (aperto, in revisione, approvato, risolto) e un conteggio.

- {{ui:Group by element}}: le interferenze di un canale, di un tubo o di un muro vanno insieme.
- {{ui:Group by level}}: un gruppo per ogni livello.
- {{ui:Group by nearby}}: le interferenze entro la distanza che digiti, in metri, l'una dall'altra (una dopo l'altra) vanno insieme.
- A mano: spunta le interferenze nell'elenco, digita un nome e clicca su {{ui:Group picked clashes}}.
- {{ui:Show}} su un gruppo mostra tutti i suoi elementi. Impostare un gruppo come approvato approva tutte le sue interferenze. Un gruppo le cui interferenze sono tutte scomparse diventa risolto da solo.
- {{ui:Make issues from the groups (BCF)}} aggiunge una segnalazione per ogni gruppo, con le sue interferenze elencate nella descrizione, alla scheda {{ui:Issues}} e salva un file BCF. Un'interferenza fuori da ogni gruppo è una segnalazione a sé stante; le interferenze approvate vengono escluse.

## Cosa dovresti vedere

- Le interferenze elencate con i nomi di entrambi gli elementi (e i loro file, quando sono aperti più modelli) e quanto si sovrappongono in profondità, la più profonda per prima.
- Le facce che si toccano soltanto, come un muro appoggiato su una soletta o una porta nella sua apertura, non sono interferenze.

## Da sapere

- Questo è un controllo base di interferenza rigida: elementi le cui superfici si intersecano. Un elemento nascosto del tutto dentro un altro (un tubo incassato in un muro) non viene ancora trovato.
- Ogni esecuzione è salvata nel file IFC e confrontata con l'ultima salvata: vedi Compare with the last run più sotto. Nient'altro nel modello cambia.
- La profondità è quanto si sovrappongono al minimo i limiti dei due elementi: è una guida, non una misura esatta.

## Avanti

- [Measure distances, face areas and locations in 3D](topic:measure)
- [Hide, isolate and see through elements](topic:hide-and-isolate)
