---
title: Consigli di disegno: le misure insolite vengono create, con un avviso
summary: BimCraft crea ciò che chiedi. Una misura fuori dal consueto diventa un avviso in Problems; non ti blocca mai il disegno né il salvataggio.
keywords: consiglio, avviso, problemi, rifiutato, non disegna, troppo piccolo, troppo stretto, minimo, limite, larghezza della scala, alzata, pedata, pilastro, rampa, dimensione della porta, linea di griglia, altezza del livello, abbaino, scala a chiocciola, pendenza della piazzola, muro corto, nessun blocco stradale
from: 2755dfe2
---

## Cosa farai

Disegna una misura che non è quella usuale, e vedi dove BimCraft te lo segnala.

## Passi

1. Disegna o modifica l'elemento come vuoi: per esempio una scala larga 400 mm.
2. BimCraft la crea come richiesto.
3. Apri {{ui:Problems}} nella barra in alto. Sotto **Drawing advice** c'è un avviso che indica l'elemento, la misura che hai dato e l'intervallo usuale.
4. Clicca sull'avviso per selezionare l'elemento. Cambia la misura se era un errore, oppure lasciala: un avviso può essere accettato, con o senza una motivazione.

## Cos'è un consiglio

Questi casi un tempo venivano rifiutati. Ora vengono creati, ciascuno con un avviso:

- **Scale**: più strette di 500 mm o più larghe di 5 m; alzate fuori da 100 a 300 mm; pedate fuori da 150 a 600 mm.
- **Scale a chiocciola**: un montante fuori da 40 a 400 mm; pedate con profondità sotto i 100 mm sulla linea di camminata.
- **Pilastri**: meno di 50 mm di diametro o meno di 300 mm di altezza.
- **Rampe**: meno di 300 mm di larghezza. Una rampa curva avvisa anche quando la sua linea di mezzeria, oppure il suo bordo interno (quello più ripido), è più ripida di 1:12.
- **Porte e finestre**: meno di 100 mm di larghezza o di altezza.
- **Linee di griglia**: meno di 100 mm di lunghezza.
- **Muri**: un muro lasciato più corto di 50 mm, per esempio da un taglio.
- **Livelli**: meno di 1 m o più di 100 m di altezza (nuovo edificio, livelli sfalsati, altezza di un livello).
- **Abbaini**: larghi fuori da 600 mm a 12 m, un muro frontale fuori da 300 mm a 4 m, uno sbalzo oltre 1 m, muri fuori da 50 a 400 mm.
- **Piazzole di edificio**: pendenze laterali fuori da 1:1 a 10:1.

## Cosa viene ancora rifiutato

Solo ciò che non si può costruire o trovare, ciascuno con un messaggio che spiega il motivo:

- Una misura sotto i 10 mm (un muro sotto 1 mm): non c'è nulla da costruire.
- Un abbaino non più largo del doppio dello spessore del suo muro: i suoi due muri laterali si incontrerebbero.
- Una piazzola con pendenze laterali più ripide di 0,1:1 (sarebbe un muro di sostegno) o più piatte di 100:1 (il livellamento continuerebbe senza fine).
- Qualcosa che non entra dove lo metti, un contorno che si incrocia con se stesso, o un elemento che non è più nel modello.

## Da sapere

- Il consiglio è calcolato dal modello, quindi è di nuovo presente quando riapri il file più tardi, e sparisce quando la misura viene corretta.
- Anche i controlli del modello, i pacchetti normativi e i controlli IDS si limitano a elencare ciò che trovano. Nulla in {{ui:Problems}} ti impedisce di disegnare o salvare.
- Gli intervalli usuali sono pratica generale, non un codice edilizio. Per un codice, aggiungi l'add-on Building regulations e scegli il tuo luogo.

## Avanti

- [Check a model for common problems](topic:model-checks)
- [Stairs and railings](topic:stairs-and-railings)
