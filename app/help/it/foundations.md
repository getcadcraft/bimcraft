---
title: Fondazioni sotto i muri
summary: Crea con un clic una soletta a contatto con il terreno, muri di fondazione con soletta, un vespaio o un seminterrato sotto l'edificio; i plinti sono dimensionati dai muri e dal numero di piani, e la fondazione segue quando i muri cambiano.
keywords: fondazione, plinto, soletta a contatto con il terreno, soletta con ispessimento di bordo, soletta monolitica, muro di fondazione, vespaio, seminterrato, muro del seminterrato, gelo, calcestruzzo, larghezza del plinto
from: c23c837a
---

## Cosa farai

Dai all'edificio una fondazione che corrisponda ai suoi muri. BimCraft segue l'esterno dei muri, dimensiona i plinti dal tipo di muro e da quanti piani gravano su di essi, e rifà la fondazione ogni volta che i muri cambiano.

## Inserisci una fondazione

1. Sul livello i cui muri poggiano su di essa (di solito il primo), apri {{ui:Build}} e scegli {{ui:Foundation}}.
2. Scegli il tipo:
   - **Slab on grade**: una soletta in calcestruzzo di 4" il cui piano superiore è il pavimento, con un bordo ispessito sotto i muri.
   - **Stem walls and slab**: muri di fondazione fino al pavimento, su plinti, con una soletta al loro interno.
   - **Crawlspace**: muri di fondazione che si fermano sotto l'orditura del pavimento, su plinti, senza soletta.
   - **Basement**: muri di fondazione a tutt'altezza su plinti, con una soletta di seminterrato, sotto l'orditura del pavimento.
3. Punta dentro l'edificio: i plinti compaiono tratteggiati con la loro dimensione. Clicca.

Cliccare su un edificio che ha già una fondazione la seleziona, così puoi cambiarla invece di aggiungerne una seconda.

## Cambiala

Seleziona la fondazione (clicca dentro l'edificio con {{ui:Foundation}}, oppure clicca su una sua parte nella vista 3D o nell'albero del modello) e cambiala in **Properties**: il tipo, la larghezza e la profondità del plinto, quanto in basso sta la faccia inferiore del plinto, lo spessore del muro, quanto sotto il pavimento si fermano i muri, l'altezza del seminterrato e lo spessore della soletta. Ogni modifica è un passo di annullamento.

Le dimensioni contrassegnate **auto** derivano dai muri: plinti di 12", 15" o 23" di larghezza per uno, due o tre piani su soletta o muri di fondazione, 18", 22" o 27" su vespaio o seminterrato, e 4" in più sotto muri in muratura o in calcestruzzo. Digita una dimensione per impostare la tua; digita `0` per tornare ad auto.

:::warning
Le dimensioni automatiche sono valori predefiniti etichettati per tipiche case a telaio leggero, non ingegneria. Un progettista o un ingegnere verifica plinti, profondità e muri per il terreno, la profondità del gelo e i carichi.
:::

## Cosa viene salvato

Una fondazione è salvata come un assieme IFC ("Foundation") composto da un plinto (oppure dall'ispessimento di bordo di una soletta), un muro di fondazione e una soletta secondo ciò che richiede il suo tipo, tutti in calcestruzzo, ciascuno con le sue quantità: lunghezze, larghezze, altezze, superfici e volumi, pronte per i computi.

## Da sapere

- Spostare, aggiungere o eliminare muri rifà la fondazione sotto di essi; disegnare muri sul livello superiore allarga i plinti sotto per il piano in più.
- {{key:Delete}} elimina una fondazione selezionata con tutte le sue parti.
- Con il terreno del sito nel modello (vedi [The site's ground, the building pad and paving](topic:terrain)), i muri di fondazione e i plinti dei vespai scendono con esso a gradini di 8".
- I plinti sotto i muri interni non sono ancora creati.
- I plinti sotto i pilastri, i plinti su pali e i pali si posano con {{ui:Build}} › {{ui:Footing}}; il plinto continuo qui si ferma dove subentra un plinto, e la sua sommità può essere impostata (vedi [Pad footings, pile caps and piles](topic:footings-and-piles)).
- Il plinto continuo ha un tipo (IfcFootingType, STRIP_FOOTING) e Pset_FootingCommon, quindi si può filtrare e inserire in un abaco.
