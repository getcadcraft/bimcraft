---
title: Colora gli elementi in base a una proprietà
summary: Colora ogni elemento in base al valore di una proprietà, come la sua classe, il tipo, il piano, il materiale, la resistenza al fuoco o il costo, leggi la legenda, clicca su un valore per mostrare solo quegli elementi, e salva i colori come schema da usare su altri modelli.
keywords: modello bianco, pastello, aspetto pronto, colore, colour, colore per, legenda, vista intelligente, aspetto, proprietà, tipo, materiale, resistenza al fuoco, filtro, isola, tema, valori, schema, schema di colori, salva colori, riuso, team, json, campione di colore
from: ac361a23
---

## Cosa farai

Vedi a colpo d'occhio come una proprietà si distribuisce nel modello: quali muri sono esterni, quali materiali sono usati dove, quali elementi non hanno una resistenza al fuoco. Ogni elemento prende il colore del suo valore, e la legenda dice cosa significa ciascun colore e quanti elementi lo hanno.

## Passi

1. Apri un modello IFC.
2. Clicca sulla scheda {{ui:Color}} a destra.
3. Scegli una proprietà nell'elenco. Le prime appartengono a ogni elemento ({{ui:Class}}, {{ui:Type}}, {{ui:Storey}}, {{ui:Material}}, {{ui:Name}}…); le altre provengono dagli insiemi di proprietà e dagli insiemi di quantità del modello, sotto il nome dell'insieme. Il numero dopo ciascuna indica quanti elementi la possiedono.
4. Leggi la legenda: un colore, il valore e quanti elementi lo hanno.
5. Clicca su un valore per mostrare solo quegli elementi. Tieni premuto {{key:Mod}} e clicca per aggiungerne altri. Premi {{key:Shift+H}} per mostrare di nuovo tutto.
6. Clicca su {{ui:Off}} per tornare ai colori propri del modello.

## Cosa dovresti vedere

- Fino a sette valori ricevono ciascuno un proprio colore, il più frequente per primo. Più valori di così condividono un unico grigio, elencato come **other values**.
- Un numero con molti valori diversi viene diviso in sei intervalli uguali, dal chiaro (basso) allo scuro (alto).
- Gli elementi senza la proprietà sono di un grigio pallido, elencati come **No value**, così quelli colorati risaltano.
- I colori cambiano con Paper e Model, e restano mentre modifichi il modello.
- La proprietà di un tipo vale per ogni elemento di quel tipo; quando un elemento ha un proprio valore per la stessa proprietà, vince il suo valore.

## Cambia i colori e conservali come schema

- Clicca sul campione di un valore nella legenda per scegliere un altro colore. Il modello viene ridipinto subito.
- {{ui:Save scheme}} scarica i colori come un piccolo file `.json` chiamato come la proprietà, per esempio `Class colors.json`.
- Su un altro modello, o sul computer di un collega, clicca su {{ui:Open scheme…}} e scegli quel file. Ogni valore dello schema riceve il suo colore, così la stessa resistenza al fuoco o lo stesso sistema hanno lo stesso colore in ogni modello.
- Un valore che lo schema non ha viene dipinto di grigio ed elencato come "not in the scheme"; i valori dello schema che questo modello non ha restano elencati con 0, così vedi l'intero schema.
- Uno schema mantiene i suoi colori in entrambi i temi. Scegliere una proprietà nell'elenco riparte dai colori automatici.

## Errori comuni

- **"This model has no … values".** Lo schema è stato salvato per una proprietà che questo modello non ha (per esempio un altro nome di insieme di proprietà). Apri uno schema fatto per questo tipo di modello, oppure scegli una proprietà nell'elenco.

- **Una proprietà manca nell'elenco.** Nessun elemento con una forma nel modello la possiede. Le proprietà dei piani e degli spazi in sé non sono elencate.
- **Tutto ha lo stesso colore.** Ogni elemento ha lo stesso valore, oppure nessuno: guarda i conteggi della legenda.

## Aspetti pronti: White model e Pastel by kind

In cima all'elenco delle proprietà ci sono due aspetti pronti, prima delle proprietà.

- **White model.** Ogni elemento ha un unico colore, bianco su Paper e un grigio chiaro su Model così resta visibile. Spunta **Keep glass** (attivo all'inizio) e finestre e pareti continue mantengono il loro aspetto trasparente; deselezionalo e diventano bianche anch'esse.
- **Pastel by kind.** Colori tenui per tipo: muri, solai e soffitti, coperture, porte, finestre, scale e ringhiere, arredi, struttura, impianti, sito e altro. La legenda elenca i tipi con i conteggi; clicca su uno per mostrare solo quegli elementi, Shift+H li riporta.

Cambia un colore con il suo campione, e **Save scheme** conserva l'aspetto con i tuoi colori; **Open scheme…** lo applica in un altro modello. Una build precedente rifiuta un file del genere con "not a BimCraft color scheme". **Off** riporta i colori propri del modello.

Questi aspetti dipingono la vista 3D. Piante, sezioni, prospetti, tavole e PDF non li usano ancora, e l'aspetto non è ancora conservato per vista né nel file salvato.

## Avanti

- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [Find your way with the model tree](topic:model-tree)
