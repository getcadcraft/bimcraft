---
title: Impagina, salva ed esporta un abaco
summary: Raggruppa un abaco, dagli sottototali e totali, aggiungi una colonna letta da una proprietà, salvalo come impostazione nel file, ed esportalo come cartella di lavoro di foglio di calcolo (.xlsx), come testo da incollare in un foglio online, o come CSV. Lo standard dell'ufficio completa ciò che un abaco non dichiara.
keywords: impaginazione dell'abaco, raggruppa per, sottototale, totale, intestazioni, standard dell'ufficio, politiche predefinite, impostazione, abaco delle porte per piano, classe di resistenza al fuoco, ferramenta, xlsx, cartella di lavoro, foglio online, incolla, csv, esporta, foglio di calcolo, elementi, seleziona dall'abaco, cifra
from: c1cf27d8
---

## Cosa farai

Trasformi un abaco semplice nel documento che il tuo ufficio emette: raggruppato per piano, tipo o locale, con sottototali e un totale, con le colonne di cui hai bisogno, sotto il suo nome. Poi lo mandi a un foglio di calcolo. Ogni riga e ogni cifra sanno ancora da quali elementi provengono.

## Passi

1. Attiva {{ui:Draw}} e apri **Schedules** nel pannello a sinistra. Scegli un abaco, per esempio **Doors**.
2. Sopra la tabella, scegli **Group by** (una colonna dell'abaco, come Level o Type, oppure **No grouping**) e **Totals** (**No totals**, **One total** oppure **Subtotals and a total**). **As set** lascia la scelta all'impostazione salvata o allo standard dell'ufficio.
3. Per aggiungere una colonna letta dagli elementi, digita sotto la tabella il nome di una proprietà o di un tag (per esempio `FireRating`, `Pset_DoorCommon.FireRating` oppure il nome di un tag come `Ironmongery`) e clicca **Add column**. BimCraft legge prima i set di proprietà dell'elemento, poi quelli del suo tipo. Quando nessun elemento ha ancora un valore lo dice; la colonna si riempie da sola non appena un valore viene impostato.
4. Digita un nome (per esempio "Door schedule by floor") e clicca **Save as a set-up**. L'impostazione viene conservata nel file dell'edificio e si aggiunge all'elenco Schedules con quel nome. Segue ogni modifica del modello. **Remove this set-up** la toglie di nuovo. Entrambe sono un passo di Undo.

## Clicca su una cifra per selezionare ciò da cui deriva

Clicca su una riga qualsiasi, o su una singola cifra, per selezionare gli elementi che stanno dietro di essa, nella pianta e in 3D:

- una riga seleziona gli elementi di quella riga;
- un sottototale o un totale seleziona tutto ciò che somma; un'intestazione di gruppo seleziona il suo gruppo;
- una cifra con elementi propri seleziona quelli: le **Deductions** di un tipo di muro selezionano le sue porte e finestre, la superficie di parete di un locale i suoi muri.

Lo stesso vale per un documento ricavato dal modello: nell'anteprima, clicca su una cifra di un abaco.

## Esportazione

- **Download Excel** salva una cartella di lavoro .xlsx. Lunghezze, superfici, volumi e conteggi sono numeri veri nell'unità che la colonna mostra (piedi e pollici restano testo). Un secondo foglio, **Elements**, elenca per ogni riga i GlobalId degli elementi che stanno dietro di essa.
- **Copy for Google Sheets** mette l'abaco negli appunti come testo separato da tabulazioni. In un foglio Google, clicca sulla cella A1 e incolla. **Open a new Google Sheet** apre `sheets.new`, l'indirizzo di Google per un foglio vuoto, nel tuo account Google. BimCraft non accede a Google e non invia nulla lì: l'incollatura è tua.
- **Download CSV** salva la tabella così come è impaginata sullo schermo.

## Lo standard dell'ufficio

Un ufficio può dire una volta sola come impaginare i propri abachi. Attiva l'add-on **Default Policies** ([Default Policies](topic:default-policies)) e imposta, in **Settings › Global › Default Policies › Schedule layout (the office standard)**:

| Politica | Cosa fa |
|---|---|
| Group schedules by | Level, Type, Room oppure nessun raggruppamento, per ogni abaco che ha una colonna del genere |
| Totals in schedules | Nessun totale, un totale alla fine, oppure un sottototale sotto ogni gruppo e un totale |
| Schedule title | Uno schema, per esempio `{project}: {schedule}` |
| Column headings | Come scritte, IN MAIUSCOLO oppure Con Iniziali Maiuscole |

Lo standard si applica a ogni abaco, chiunque lo abbia impostato: gli abachi semplici del pannello, un'impostazione salvata, un abaco che un assistente imposta, le esportazioni e gli abachi in un documento. Un'impostazione che dichiara il proprio raggruppamento, i propri totali o il proprio titolo li mantiene; lo standard completa il resto. Il pannello indica quali parti sono state impostate dallo standard. Le politiche viaggiano nel file Default Policies insieme alle altre.

## Buono a sapersi

- Un'impostazione indica il proprio abaco di partenza e le sue colonne; non contiene numeri. I numeri vengono letti dal modello ogni volta.
- Gli elenchi che non sono righe di elementi (le composizioni di muri e la legenda dei materiali) non hanno impaginazione né esportazione qui.
- Un assistente può fare tutto questo per te: vedi [Lascia che un assistente IA lavori con il tuo modello](topic:assistants).

Tende e tapparelle, con l'asta, le larghezze dei tessuti, il nastro, i ganci e le misure delle tapparelle per ogni finestra, sono anch'esse un abaco: vedi [Tende e tapparelle per ogni finestra](topic:curtains-and-blinds).
