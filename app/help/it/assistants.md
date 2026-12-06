---
title: Lascia lavorare un assistente IA sul tuo modello
summary: Attiva gli assistenti in Settings così che un assistente o uno script possa trovare elementi, leggerne le proprietà, isolarli nella vista e disegnare muri, porte, finestre, solai, livelli, griglie, pilastri, travi, plinti, scale, coperture, fondazioni, pareti continue, rampe, ringhiere, tubazioni, canali e apparecchiature. Disattivati finché non li attivi.
keywords: ia, assistente, mcp, script, automazione, bimcraftControl, ponte di scripting, console, pilastri, scale, coperture, fondazioni, pareti continue, rampe, ringhiere, tubazioni, canali, apparecchiature, locali, studio, trova elementi, isola, proprietà, permessi, disconnetti, attività, disegna muri, aggiungi porte, aggiungi finestre, livelli, griglie, solai, annulla, salva, riga di comando, cli, headless, usa con assistenti IA
from: 30f16cb5
---

## Cosa imparerai

Come lasciare che un assistente IA (qualsiasi assistente che parli MCP) guardi il modello IFC aperto e vi disegni, cosa può e non può fare, e come fermarlo.

## Cosa può fare un assistente in BimCraft

| Chiede di | Cosa succede | Serve |
|---|---|---|
| Trovare elementi | Riceve un elenco di elementi per classe, piano, nome o valore di una proprietà, come fa **Find** | Lettura |
| Leggere proprietà | Riceve gli attributi di un elemento, il tipo, gli insiemi di proprietà e le quantità, come li mostra **Properties** | Lettura |
| Descrivere il modello, elencare i muri | Riceve i livelli, i muri, le porte, le finestre, i locali, i solai, le griglie e i pilastri, e per ogni muro le sue estremità, il tipo e l'altezza | Lettura |
| Isolare, rendere trasparente, nascondere o mostrare | La vista 3D cambia come se avessi usato il menu {{ui:Show}} | Modificare la vista e disegnare |
| Disegnare muri, porte, finestre, solai, livelli o linee di griglia | Il modello cambia come se avessi usato gli strumenti {{ui:Draw}}: i muri si uniscono, locali, solai e coperture seguono | Modificare la vista e disegnare |
| Cambiare un nome o il valore di una proprietà | Il Name, la Description, l'Object type o il Tag di un elemento, oppure il valore di una proprietà. Un valore che condivide con altri elementi viene prima copiato per lui; un valore del suo tipo cambia solo se l'assistente lo dice, perché ogni elemento di quel tipo ne segue il valore | Modificare la vista e disegnare |
| Posare pilastri, travi, plinti, pali, scale, coperture, falde di copertura, fondazioni, pareti continue, rampe, ringhiere, tratti di tubazioni e canali, apparecchiature MEP | Lo stesso che fanno gli strumenti in {{ui:Build}}, Structure e MEP: pilastri e travi in calcestruzzo, legno o profilo in acciaio fino al livello superiore, plinti a pozzetto e basi su pali con i loro pali, una scala con le sue ringhiere e il vano nel solaio sovrastante, una copertura a padiglione, a capanna o a falda unica sopra i muri, una fondazione sotto di essi, un tratto con i suoi raccordi nel suo sistema, un'apparecchiatura con le sue connessioni. `building_elements_list` restituisce ogni elemento posato con il suo GlobalId | Modificare la vista e disegnare |
| Nominare e numerare i locali | `rooms_list` assegna a ogni locale i muri che formano, con la sua superficie; `room_set` cambia il suo nome o numero, come fa {{ui:Properties}} | Lettura; modificare la vista e disegnare per impostare |
| Spostare, eliminare, modificare muri, porte e finestre | Gli elementi si spostano o si eliminano insieme a ciò che ospitano; i muri disegnati con gli strumenti {{ui:Draw}} cambiano per estremità o tipo, porte e finestre per posizione, dimensione o tipo, e locali e unioni seguono | Modificare la vista e disegnare |
| Impostare, disporre e leggere un abaco | "Un abaco delle porte per piano, con resistenza al fuoco e ferramenta": l'assistente dà un nome all'abaco, alle sue colonne (una proprietà o un tag diventa una colonna) e al suo raggruppamento; BimCraft lo riempie dal modello e lo impagina, prendendo dallo standard dello studio ciò che l'assistente non ha indicato. L'impostazione si aggiunge al tuo elenco Schedules. Ogni riga che restituisce indica i suoi elementi, così può selezionarli | Lettura per leggere; modificare la vista e disegnare per salvare un'impostazione |
| Esportare un abaco | CSV, Excel o testo separato da tabulazioni da incollare in Google Sheets (non viene inviato nulla a Google) | Esportazione |
| Leggere e impostare le finiture dei locali | I tipi di finitura, il pavimento, la parete e il soffitto di ogni locale, le zone; superfici, numero di piastrelle e volumi del supporto vengono poi dagli abachi delle finiture | Lettura; modificare la vista e disegnare per impostare |
| Verificare le interferenze | Esegue lo stesso controllo del pannello {{ui:Clash}} sul modello aperto, con le stesse scelte (i due insiemi, la tolleranza, l'esclusione delle parti unite a una porta) e ti riferisce il numero, quali tipi di elemento interferiscono e le più profonde, ciascuna con la sua posizione, così può correggerle e verificare di nuovo. I modelli grandi sono controllati per parti: l'assistente segnala quando un risultato non è la risposta completa. Il tuo pannello resta com'è | Lettura |
| Verificare rispetto a un IDS | Controlla il modello aperto rispetto all'IDS che hai caricato ({{ui:Check against IDS}}), oppure rispetto a un testo IDS che gli fornisci, e ti dice quali specifiche sono superate e quali oggetti non lo sono, con il requisito che ciascuno ha mancato. Non viene conservato né modificato nulla | Lettura |
| Selezionare elementi, annullare i propri passi | Gli elementi sono scelti nella vista; viene annullato il suo ultimo passo | Modificare la vista e disegnare |
| Salvare | Un nuovo file IFC con ogni modifica, come lo produce {{ui:Save as IFC}} (l'originale non viene mai modificato) | Salvataggio |
| Esportare USD | I modelli aperti come OpenUSD (.usda, .usdc o .usdz), come lo scrive {{ui:USD}} nella barra degli strumenti | Esportazione |
| Renderizzare un'immagine, eseguire la coda di render | Un'immagine della vista 3D, come la produce la finestra {{ui:Render}} con le tue impostazioni di Render salvo che non chieda altro, oppure immagini di alta qualità aggiunte alla coda della finestra e renderizzate una dopo l'altra (la coda richiede WebGPU). Il modello non cambia ([Render a picture](topic:render)) | Esportazione |

Ogni modifica che un assistente fa è un passo in **Changes**, chiamato "Assistant: …" (per esempio "Assistant: add 4 walls"), così {{key:Mod+Z}} annulla tutta la sua azione, e puoi vedere a chi appartiene il passo. Nella finestra non può aprire file: apri tu il modello; lui lavora con quello aperto.

## Attivalo

Gli assistenti raggiungono BimCraft tramite CadCraft Studio sul tuo computer; il browser semplice non ha accesso.

1. Apri {{ui:Settings}} e scegli la scheda **BimCraft**.
2. In **Assistants**, spunta **Let AI assistants and scripts use BimCraft**.
3. **Read** è già spuntato. Spunta anche **Change the view and draw** se l'assistente può isolare e nascondere elementi e disegnare, e **Save** se può salvare il modello come nuovo file.
4. Collega l'assistente in Studio (Studio mostra l'indirizzo e le impostazioni da incollare in esso).

## Mentre un assistente è collegato

Una nota in alto nel pannello destro dice quale assistente è collegato e cosa può fare. Clicca su {{ui:Disconnect}} per terminare subito la sua sessione; dovrà ricollegarsi per proseguire.

**Activity**, sotto **Assistants** in Settings, elenca ogni chiamata fatta dall'assistente, dalla più recente, con l'indicazione se è riuscita.

:::tip
Chiedi con parole semplici, per esempio "isola i muri esterni del Livello 1", "quali porte non hanno una resistenza al fuoco?" o "disegna un locale di 6 per 4 metri al Livello 1 con una porta nel muro sud". L'assistente trova gli elementi e li mostra nella tua vista, oppure li disegna.
:::

## Senza finestra: script e riga di comando

Gli stessi strumenti di disegno funzionano sui file IFC nelle cartelle che indichi, senza alcuna finestra aperta: il server MCP e la riga di comando di CadCraft possono avviare un nuovo edificio o aprire un file IFC, descriverlo, aggiungere muri, porte, finestre, solai, livelli, griglie, pilastri, travi, plinti, pali, scale, coperture, fondazioni, pareti continue, rampe, ringhiere, tratti di tubazioni e canali e apparecchiature, annullare e salvarlo come nuovo file `.ifc`. Ogni strumento accetta gli stessi argomenti nella finestra e senza di essa; l'unico extra è `doc`, il modello su cui lavora. Altri quattro strumenti servono agli script: `ifc_batch` esegue fino a 200 passi di modifica come uno solo (tutto o niente: un solo annullamento riporta indietro l'intero lotto, e un passo rifiutato annulla gli altri e ne indica il nome); `ifc_describe` elenca i livelli e ogni muro con le sue porte e finestre; `ifc_render_png` scrive un'immagine di controllo a tinta piatta del modello (senza materiali, texture o ombre) senza una finestra; `usd_export` scrive `.usda`, `.usdc` o `.usdz`. Sulla riga di comando, `cadcraft bim script.json --from model.ifc -o out.ifc` esegue uno script di passi, e `--usd`, `--png` e `--plan` scrivono un file USD, un'immagine o una pianta dalla stessa esecuzione. Decidi tu quali cartelle può usare e se può modificare o salvare qualcosa.

## Da uno script nella pagina: `window.bimcraftControl`

La pagina contiene gli stessi strumenti come `window.bimcraftControl`, il canale che usa Studio. Uno script che esegui nella console del browser (o un preferito personale) può chiamarlo quando gli assistenti sono attivati in Settings; quando sono disattivati, rifiuta ogni chiamata. Accetta gli stessi messaggi che invia un assistente (JSON-RPC 2.0):

```
const ask = (method, params) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method, params }, 'my-script');
const { result } = await ask('tools/list', {});
await ask('tools/call', { name: 'columns_add', arguments: { points: [[0, 0], [6000, 0]], width: 400 } });
```

- `tools/list` è il contratto della versione che usi: il nome di ogni strumento, cosa fa e gli argomenti che accetta. Leggilo all'avvio dello script invece di conservarne una copia, perché gli strumenti si aggiungono da una versione all'altra. Gli stessi nomi e argomenti funzionano nel server MCP e nella riga di comando di CadCraft.
- Ciò che consentono i permessi è lo stesso che per un assistente: **Read**, **Change the view and draw**, **Save**, **Export**.
- Ogni chiamata è un passo in **Changes** chiamato "Assistant: …", ed è elencata in **Activity**.
- Le unità sono millimetri; i punti sono `[x, y]` nella pianta del livello, con altezze sopra il livello.

## Disattivalo

Deseleziona **Let AI assistants and scripts use BimCraft**. Ogni assistente viene disconnesso subito, e l'impostazione viene conservata per la prossima volta.

## Inizia da ciò che può fare, e i lavori lunghi

Prima di iniziare, un assistente collegato tramite Studio può chiedere una panoramica: quali app sono aperte e accettano assistenti, cosa hai consentito in ciascuna, cosa possono leggere, modificare, salvare o esportare gli strumenti di ciascuna app (una riga per ciascuna), quali di esse si limitano a verificare, le unità con cui lavora l'app, i flussi di lavoro pronti che la accompagnano e quali strumenti vanno insieme (per esempio: prova prima una modifica con un'anteprima, poi esegui un controllo). È costruita da ciò che le app e gli add-on che hai consentito offrono in quel momento, quindi non è mai obsoleta.

L'assistente viene anche informato quando questo elenco cambia. Quando apri un'app, attivi o disattivi gli assistenti, cambi ciò che è consentito, o consenti o ritiri gli strumenti di un add-on, un assistente collegato con il comando di connessione di Studio viene avvisato entro pochi secondi e richiede da solo il nuovo elenco. Uno che si connette tramite indirizzo e token vede il cambiamento la volta successiva che lo richiede.

I lavori lunghi indicano a che punto sono e possono essere interrotti. Quando un assistente smette di aspettare una chiamata lunga, anche Studio smette di aspettare e dice all'app di fermarsi. Una modifica già in corso viene completata, mai lasciata a metà, quindi resta un unico passo che puoi annullare. Le note di avanzamento arrivano agli assistenti che usano il server della riga di comando; tramite Studio non arrivano ancora.

## Vedi anche

- [Recipes for AI assistants](common:assistants-recipes): esempi svolti, ciascuno con gli strumenti che chiama.
- [Find elements by class, name or property](topic:find)
- [Hide, isolate and see through elements](topic:hide-and-isolate)
- [BimCraft settings](topic:settings)
