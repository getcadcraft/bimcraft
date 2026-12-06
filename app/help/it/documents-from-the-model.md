---
title: Documenti dal modello
summary: Scrivi una specifica o una descrizione una volta sola come modello, con campi per quantità, proprietà e tag e blocchi di calcolo con unità di misura, e compilala dall'IFC aperto come PDF o documento Word.
keywords: calcolo, calcoli, blocco di calcolo, formula, unità, mathcad, documento, documenti, specifica, descrizione, modello, markdown, relazione, word, docx, pdf, quantità, abaco, computo, tabella delle porte, finiture, documentcad
from: 0f9cd450
---

## Cosa farai

Un modello è un testo in Markdown con campi tra doppie parentesi graffe. BimCraft compila i campi dal modello aperto (conteggi, quantità per tipo, proprietà, i tuoi [tag](topic:tags-and-schedules)) e salva il risultato come PDF, documento Word (.docx) o Markdown.

## Passi

1. Apri un modello IFC.
2. Nel pannello a sinistra, sotto {{ui:Quantities}}, apri {{ui:Documents from the model}}.
3. Scegli un modello: {{ui:Doors and hardware}}, {{ui:Walls, linings and finishes}} oppure {{ui:Calculation example}}, oppure {{ui:Load a template (.md)…}} per uno tuo.
4. Se il modello legge tag che il modello non definisce ancora, clicca su {{ui:Add this template’s tags}}, poi tagga gli elementi sotto {{ui:Tags}}.
5. Modifica il testo come preferisci e clicca su {{ui:Show the document}}.
6. Clicca su {{ui:PDF}} (scegli prima A4 o Letter) oppure su {{ui:Word (.docx)}}.

## Cosa dovresti vedere

- Il documento compilato sotto i pulsanti, con le sue tabelle.
- Un elenco di avvisi quando un campo non si può leggere (un tag non definito, una proprietà che il modello non ha, un blocco che non viene mai chiuso); un campo del genere viene stampato come `[?…]`.
- Pagine PDF con il titolo del documento e "Page 1 of 3" in fondo a ogni pagina; le tabelle lunghe continuano nella pagina successiva con la loro riga di intestazione.

## Campi

| Campo | Fornisce |
|---|---|
| `{{project}}`, `{{project description}}`, `{{file}}`, `{{date}}` | il nome e la descrizione del progetto, il nome del file, la data di oggi |
| `{{count IfcDoor}}` | quante porte |
| `{{sum IfcWall NetSideArea}}` | un totale, con la sua unità |
| `{{calc [sum IfcWall NetSideArea] * 1.1 round 1 unit m²}}` | aritmetica (`+ - * /` e parentesi) su termini tra parentesi quadre: `[sum …]`, `[count …]` e, dentro un each, `[qty Width]`. `round n` imposta i decimali, `unit` aggiunge un'unità. Qualcosa che non riesce a leggere, o una divisione per zero, stampa `[?…]` e genera un avviso |
| `{{qty IfcWall NetSideArea by Type}}` | una tabella: una riga per tipo con il suo conteggio e il totale, più una riga di totale |
| `{{table IfcDoor cols Mark, Type, Width, tag:Fire rating}}` | una tabella, una riga per elemento |
| `{{tag Finish}}` | in un ciclo, il valore dell'elemento; altrove ogni valore usato (Oak, Paint) |
| `{{tags}}` | le definizioni dei tag come tabella |
| `{{#each IfcDoor}} … {{else}} … {{/each}}` | il testo una volta per elemento; la parte dopo `{{else}}` quando non ce ne sono |
| `{{#group IfcWall by Type}} … {{/group}}` | il testo una volta per tipo, con `{{value}}`, `{{count}}`, `{{sum Length}}` e un normale `{{#each}}` al suo interno |

Dentro `{{#each}}`: `{{name}}`, `{{type}}`, `{{storey}}`, `{{class}}`, `{{material}}`, `{{mark}}` (il Tag IFC), `{{guid}}`, `{{n}}` (1, 2, 3 …), `{{prop Pset_DoorCommon.FireRating}}`, `{{qty Width}}` (quella dell'elemento, con la sua unità).

Una classe può essere più d'una (`IfcDoor|IfcWindow`) oppure ogni elemento (`*`). Restringi una qualsiasi di esse con `where`: `{{#each IfcDoor where Fire rating >= 60}}`, `{{count IfcWall where Wall finish hasnot}}`. I test sono `=`, `!=`, `~` (contiene), `>`, `<`, `>=`, `<=`, `has` e `hasnot`; unisci più test con `and`; scrivi un valore con spazi tra "virgolette". `sort Name` ordina un ciclo.

## Calcoli in un documento

Un blocco di calcolo ricava valori con unità di misura dal modello e dai numeri che digiti, e li stampa come tabella nel documento, nel PDF e nel file Word. Usa lo stesso motore del pannello {{ui:Calculations}}, quindi le unità e le funzioni sono le stesse.

```
{{#calc Paint estimate}}
# una riga che inizia con # è una nota
wall_area = [sum IfcWall NetSideArea]
coats = 2
coverage = 10 m^2/L
litres = wall_area * coats / coverage to L
tins = ceil(litres / 5 L)
{{/calc}}
```

- Ogni riga è un **nome**, un segno di uguale e una **formula**. Una formula può usare i nomi sopra di essa, numeri con unità (`6 m`, `10 m^2/L`, `5 kN/m`), `+ - * / ^`, parentesi, `to` per mostrare il risultato in un'altra unità, e funzioni come `sqrt`, `min`, `max`, `round`, `ceil`, `floor`, `if`.
- **I termini tra parentesi quadre leggono il modello**: `[count IfcDoor]`, `[sum IfcWall NetSideArea]`, con `where` come ovunque (`[count IfcDoor where Fire rating >= 60]`), e dentro un `{{#each}}` il `[qty Width]` dell'elemento. Una quantità viene letta con l'unità usata dal file. Un campo `{{count IfcDoor}}` o `{{sum …}}` dentro il blocco viene compilato per primo e funziona.
- La tabella ha il nome, la formula come l'hai scritta e il risultato con la sua unità. Sommare metri e kilonewton, un nome che non esiste o una quantità che il modello non ha stampano `[?…]` in quella riga e compaiono negli avvisi; le altre righe continuano a funzionare.
- Il titolo dopo `{{#calc` è facoltativo e viene stampato sopra la tabella. Un blocco non modifica mai il modello.

Il modello {{ui:Calculation example}} ha una stima della pittura, la ferramenta delle porte e un blocco per porta che puoi modificare.

Non ancora implementato: leggere le righe dei tuoi fogli {{ui:Calculations}} salvati da un documento, un totale sulle righe per elemento di un each, e grafici dei risultati.

## Abachi e specifica in un documento

`{{schedule doors}}` stampa un abaco del modello come tabella, nel tuo formato di studio: `doors`, `windows`, `walls`, `rooms`, `floors`, `roomfinishes`, `wallfinishes`, `zonefinishes`, `finishtotals`, `layers`, oppure il nome di un'impostazione salvata in Schedules. `{{specification}}` stampa la specifica del progetto. I modelli **Working drawing schedules** e **Specification** le usano. Nell'anteprima, clicca su una cifra di un abaco del genere per selezionare gli elementi da cui proviene. Vedi [Lay out, save and export a schedule](topic:schedule-layouts) e [Write the specification from the model](topic:specification).

## Da sapere

- Un campo nomina un elemento integrato (Name, Type, Storey, Class, Material, Mark), un tag (`tag:Fire rating`, oppure il suo nome), una proprietà (`Pset_WallCommon.FireRating`) oppure solo il nome di una proprietà (`NetSideArea`, `Width`): un nome nudo legge l'insieme proprio di ogni elemento, prima gli insiemi di quantità, quindi `Width` su una porta è la larghezza della porta, non lo spessore di un muro. Dentro `where`, un nome nudo legge l'insieme che la maggior parte degli elementi scelti possiede.
- Le quantità sono ciò che dicono gli insiemi di quantità del file (BimCraft li scrive per ciò che disegna); le unità vengono dalle impostazioni di unità del file.
- Le parole dei campi (`count`, `sum`, `qty`, `by`, `cols`, `where`, `each`, `group` …) restano in inglese in ogni lingua. I modelli di esempio sono in inglese.
- Il testo del modello non diventa mai formattazione: un nome con un `*` o un `|` viene stampato così com'è.
- Conserva un modello modificato con {{ui:Keep in this browser}} (solo questo browser lo ha) oppure {{ui:Download the template}}.
- Il testo PDF usa i caratteri PDF standard: un carattere fuori dal testo dell'Europa occidentale viene stampato come "?" e la riga di stato indica quanti sono.
- I modelli per disciplina si trovano nella Libreria (tipo Document template). In Documents from the model, scegli From the Library…, selezionane uno, e il suo testo e i tag che legge vengono importati; modificalo come preferisci. Pubblicare un tuo modello nella Libreria è lo stesso caricamento di qualsiasi altro elemento.
