---
title: Etichetta gli elementi e fai abachi per etichetta
summary: Definisci le tue etichette (un nome, un tipo, i valori ammessi, quali classi), etichetta molti elementi insieme, e crea abachi le cui colonne, filtri e raggruppamenti leggono le etichette. Le etichette sono conservate nell'IFC.
keywords: etichette, etichetta, etichettatura, proprietà personalizzate, parametri, parametri condivisi, set di proprietà, pset, abaco, filtro, raggruppa per, ferramenta, classe di resistenza al fuoco, modifica in blocco, csv
from: 42520a94
---

## Cosa farai

Un'etichetta è una proprietà tua, come *Finish* o *Fire rating*. La definisci una volta per il progetto, la imposti su molti elementi insieme, e ogni abaco di BimCraft può leggerla: l'abaco delle etichette qui, {{ui:Quantities}}, Find, Color by property e [Documenti dal modello](topic:documents-from-the-model).

## Passi

1. Apri un modello IFC, oppure inizia un nuovo edificio.
2. Nel pannello a sinistra, sotto {{ui:Quantities}}, apri {{ui:Tags}}.
3. Clicca {{ui:Add a tag}}. Dagli un nome, scegli il suo tipo e, se vuoi, elenca i valori ammessi (separati da virgole) e le classi a cui è destinata (`IfcDoor`, `IfcWall` …). Clicca {{ui:Add the tag}}.
4. Seleziona gli elementi nel modello (Find aiuta: scegli tutte le porte in una volta).
5. Sotto {{ui:Tag the selection}}, scegli o digita un valore per ciascuna etichetta che vuoi impostare, lascia le altre come sono, e clicca {{ui:Apply to … selected elements}}.
6. Sotto {{ui:Tag schedule}}, spunta le colonne, aggiungi filtri, scegli {{ui:Group by}}, poi {{ui:Download CSV}}.

## Cosa dovresti vedere

- Un passo nell'elenco delle modifiche per ogni definizione salvata e ogni etichettatura; {{ui:Undo}} lo riporta indietro.
- Gli elementi di una classe per cui un'etichetta non è destinata restano esclusi da quell'etichetta, e la riga di stato dice quanti sono.
- L'abaco delle etichette elenca una riga per elemento, raggruppata per il campo scelto; clicca sulla prima cella di una riga per selezionare quell'elemento.
- {{ui:Quantities}} elenca le etichette sotto `CadCraft_Tags`, così puoi totalizzare lì superfici o conteggi per etichetta.

## Tipi

I tipi sono la stessa lista dei parametri di famiglia: Length (millimetri), Angle (gradi), Number, Whole number, Yes / No, Pen (1–16), Text, Material e Fill. Un valore che non corrisponde al suo tipo, o che non è uno dei valori ammessi, viene rifiutato con un messaggio, e nulla cambia.

## Buono a sapersi

- Tutto è IFC semplice, quindi altri programmi leggono i valori: le definizioni stanno in un set di proprietà `CadCraft_TagDefs` sul progetto, i valori in un set di proprietà `CadCraft_Tags` su ogni elemento (una proprietà per etichetta). Le lunghezze sono scritte nell'unità di lunghezza del file.
- `IfcWall` tra le classi di un'etichetta include anche i muri standard-case e quelli a elementi.
- Rinominare un'etichetta rinomina i suoi valori su ogni elemento nello stesso passo. Rimuovere un'etichetta rimuove solo la sua definizione: i valori già impostati restano sugli elementi come proprietà semplici. Cancellali prima (scegli {{ui:Clear}}) per toglierli.
- Le etichette nell'app di disegno CadCraft (attributi di blocco) non sono ancora realizzate.
- La riga di intestazione di un abaco può contenere campi del progetto, come il numero di commessa (argomento della guida: Informazioni di progetto, con campi e gruppi propri).
