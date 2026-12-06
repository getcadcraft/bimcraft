---
title: Invia un elemento a PartCraft o ModelCraft e riprendilo
summary: Scegli un supporto, una staffa, una ringhiera o un pezzo di apparecchiatura, progettalo in PartCraft o ModelCraft con l'edificio attorno, e accetta la nuova forma nel modello.
keywords: partcraft, modelcraft, parte, estrusione, solido, csg, invia, collega, elemento, supporto, staffa, recinzione, ringhiera, apparecchiatura, progetta, andata e ritorno, accetta, modificato, collegamenti parti
from: 2c329bbe
---

## Cosa farai

Progetti un elemento dell'edificio in un'altra app: lo invii a PartCraft (tagliare, aggiungere, forare, ridimensionare) o a ModelCraft (spingere, tirare, disegnare su di esso), lo modifichi lì, e riporti la nuova forma nel modello.

## Passi

1. Scegli un elemento nel modello: un elemento generico, un'apparecchiatura, un pilastro, una trave, una ringhiera o un arredo.
2. Scegli {{ui:Part links}} sulla barra degli strumenti, poi {{ui:Send to PartCraft}} oppure {{ui:Send to ModelCraft}}. L'app si apre in una nuova scheda con l'elemento dentro (una parte in PartCraft, un gruppo in ModelCraft). Gli elementi entro 3 m sono disegnati in grigio accanto ad esso, così puoi progettarlo al suo posto. Lì non possono essere modificati.
3. Modificalo lì, poi scegli {{ui:File}} › {{ui:Export}} › {{ui:Save back to BimCraft}} in quell'app. Puoi salvare di ritorno quante volte vuoi.
4. Tornato in BimCraft, il pulsante {{ui:Part links}} mostra un conteggio, e la scheda elenca l'elemento come {{ui:Changed in PartCraft}} (oppure {{ui:Changed in ModelCraft}}) con la variazione di dimensione e volume descritta a parole.
5. Scegli {{ui:Show}} per guardarlo, poi {{ui:Accept}} per dare all'elemento la nuova forma, oppure {{ui:Keep mine}} per lasciarlo com'era.

## Cosa dovresti vedere

- Accettare è un solo passo di annullamento. L'elemento mantiene il suo posto, il suo GlobalId, il suo tipo, il suo materiale e le sue proprietà. Viene sostituito solo il suo corpo.
- L'elemento riceve un insieme di proprietà {{ui:CadCraft_PartLink}} con il collegamento, il suo stato e la revisione.
- {{ui:Send again}} apre di nuovo lo stesso elemento, sullo stesso collegamento, nell'app da cui è tornato l'ultima volta.

## Da sapere

- Muri, solai, coperture, porte, finestre, scale, rampe e spazi sono disegnati dagli strumenti dell'edificio a partire da un contorno e ricostruiti dopo ogni modifica. Un corpo proveniente da un'altra app verrebbe sovrascritto, quindi questi vengono rifiutati, con il motivo.
- La forma torna come solidi IFC propri quando lo è. Una parte fatta in PartCraft a partire da un elemento dritto con estrusioni e fori torna come un'estrusione con ogni elemento aggiunto o tagliato ({{ui:CSG}}). Una forma che è un unico prisma dritto, da una delle due app, torna come un'estrusione ({{ui:SweptSolid}}). Tutto il resto (raccordi, forme curve o scolpite) torna come mesh (una tassellazione IFC). La riga di stato dopo {{ui:Accept}} dice quale.
- BimCraft verifica che i solidi si costruiscano nella forma inviata (volume e dimensioni). Se non è così, scrive invece la mesh e lo dice.
- I raccordi, i pattern e il resto della storia della parte restano in PartCraft.
- Se l'elemento è cambiato nel modello dopo che lo hai inviato, la scheda lo dice prima che tu accetti: accettare sostituisce quelle modifiche.
- Nulla viene caricato. Le due app sono pagine dello stesso sito e si passano l'elemento in questo browser. Entrambe devono essere aperte nello stesso browser.
- L'elemento deve chiudersi in un solido in PartCraft. Un elemento la cui forma ha grandi interstizi aperti viene rifiutato lì, con il numero di spigoli aperti.
- Per accettare, rendi attivo il modello che contiene l'elemento.
