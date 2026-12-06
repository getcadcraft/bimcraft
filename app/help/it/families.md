---
title: Famiglie e le loro dimensioni
summary: Porte, finestre e arredi appartengono a famiglie. Ogni dimensione di una famiglia è un tipo nel file IFC, così l'elenco dei tipi resta breve in BimCraft mentre gli altri programmi leggono tipi semplici.
keywords: famiglia, famiglie, tipo, tipi, dimensione, dimensioni, tipo di porta, tipo di finestra, arredo, tavolo, mensola, armadio, nuova dimensione, duplica, posiziona famiglia, file di famiglia, ccfamily, libreria IFC, libreria di progetto, gruppo, visibilità, IfcDoorType, IfcWindowType, IfcGroup
from: 15adb031
---

## Cos'è una famiglia

Una famiglia è un tipo di oggetto in più dimensioni: una porta a battente singolo che è larga 32, 36 e 42 pollici, oppure un tavolo che esiste lungo e corto. In BimCraft vedi la famiglia una volta sola, con le sue dimensioni sotto di essa, invece di un lungo elenco di tipi.

IFC non ha famiglie. Nel file ogni dimensione è un tipo normale (un tipo di porta, di finestra, di arredo…), e la famiglia è un gruppo che elenca le sue dimensioni. Gli altri programmi BIM leggono i tipi e il gruppo così come sono; BimCraft ricostruisce la famiglia a partire da essi.

## Dove trovarle

- Il gruppo **Families** del browser di progetto elenca le famiglie di questo modello, con quante dimensioni ha ciascuna e quante ne sono posate. Sotto di esse ci sono le **Starter families**: le porte e le finestre degli strumenti Door e Window, e un tavolo, un'unità a scaffali e un mobile base.
- {{ui:Build}} › {{ui:Families…}} mostra lo stesso elenco in una finestra.
- Clicca su una famiglia per aprirla: le sue dimensioni, i valori di ciascuna dimensione e quanti elementi usa ciascuna.

## Porte e finestre

Gli strumenti Door e Window elencano le famiglie di quel tipo, poi accanto a esse un **elenco di dimensioni**. Scegli una dimensione, oppure digita **W** e **H**: una larghezza e un'altezza che nessuna dimensione ha ancora diventano una nuova dimensione della famiglia quando posi la porta. Le porte della stessa dimensione condividono un solo tipo.

In {{ui:Properties}}, una porta o finestra selezionata mostra la sua **Family** e la sua **Size**. Scegli un'altra dimensione dall'elenco, oppure digita una nuova larghezza o altezza. {{ui:Open the family}} apre la famiglia a cui appartiene.

Il telaio di ogni porta o finestra segue lo spessore del proprio muro, come prima delle famiglie. Il tipo della dimensione conserva anche la porta disegnata in un muro di 140 mm, per i programmi che leggono i tipi.

## Nuova dimensione da questa famiglia

1. Apri la famiglia.
2. Sotto **New size from this family**, digita i suoi valori (Width, Height e gli altri parametri della famiglia) e, se vuoi, un nome. Senza un nome viene chiamata in base ai suoi valori.
3. Clicca su {{ui:Make the size}}.

Due dimensioni non possono avere gli stessi valori. **Rename** cambia il nome di una dimensione; **Remove** elimina una dimensione che nessuno usa; **Select** seleziona gli elementi di quella dimensione.

## Posiziona un arredo

1. {{ui:Build}} › {{ui:Place family}}, oppure {{ui:Place}} nella finestra di una famiglia.
2. Nella barra, scegli la famiglia e la sua dimensione.
3. Clicca sulla pianta per posizionarlo sul livello. Premi {{key:R}} per ruotarlo di 90° prima di cliccare. {{key:Esc}} si ferma.

Le **Properties** di un pezzo posato mostrano la sua dimensione, dove si trova e di quanto è ruotato; {{key:Delete}} lo elimina. Ogni pezzo di una dimensione condivide la forma di quella dimensione, quindi cambiare la famiglia cambia tutti.

## Categorie

Quando crei una famiglia ({{ui:New family}}) scegli la sua categoria: porte, finestre, arredi, mobili su misura, apparecchi, apparecchi sanitari, apparecchi di illuminazione, apparecchiature e dispositivi elettrici, apparecchiature meccaniche, pilastri strutturali, ossatura e fondazioni, apparecchiature speciali, segnaletica, sito, piantumazione, entourage, oppure **Generic model**. Ogni categoria porta con sé la classe IFC e il tipo predefinito con cui la famiglia viene scritta (una famiglia di illuminazione diventa un IfcLightFixture, un pilastro strutturale un IfcColumn), il modo in cui si appoggia per impostazione predefinita, e se compare nella pianta.

- Il gruppo **Families** del browser di progetto e la finestra delle famiglie elencano le famiglie per categoria; l'elenco **Show category** della finestra la restringe a una sola.
- {{ui:Save family schedule}} nella finestra delle famiglie salva una tabella delle famiglie posate contate per categoria, famiglia e dimensione.
- Una famiglia creata prima delle categorie viene letta come **Generic model** (oppure come la categoria che il suo tipo rappresenta, come Doors) e mantiene la classe IFC che aveva.
- Una categoria scritta come sua propria classe IFC richiede un file che abbia quella classe: in un file IFC2X3, le classi che quel formato non possiede (prese, segnali, elementi geografici) vengono scritte come proxy di elementi edilizi.
- L'elenco è un unico file di dati (`family-categories.json` nell'app); si aggiunge una categoria aggiungendo una riga.

## Appoggia una famiglia su una superficie

Mentre posi una famiglia, segue la faccia sotto il puntatore. La barra mostra come si appoggia e cosa c'è sotto il puntatore; il pulsante di modalità (oppure {{key:H}}) cicla tra quattro modalità:

| Modalità | Cosa fa |
|---|---|
| Face under the pointer | La parte superiore di un solaio (disegnato o creato sui muri), un piano di copertura o un piano di riferimento sotto il puntatore, oppure, per l'illuminazione e i terminali dell'aria, il soffitto (un soffitto disegnato, altrimenti l'intradosso del solaio sovrastante, altrimenti l'altezza del livello) |
| Level | Il livello stesso (oppure il piano di lavoro, quando è un piano di riferimento orizzontale) |
| Vertical face | La faccia del muro (oppure il piano di riferimento verticale) più vicina al puntatore, con il dorso contro il muro e rivolto verso l'esterno, all'altezza di montaggio della categoria |
| Free | Nessun appoggio: dove si trova il puntatore, a quota del terreno |

Ogni categoria parte nella sua modalità (gli arredi sul livello, l'illuminazione sul soffitto, le prese su una faccia di muro). Una famiglia appoggiata su un solaio, su un piano di copertura, su un muro o su un piano di riferimento resta attaccata: quando quell'appoggio si sposta, la famiglia si sposta con esso. Se l'appoggio viene eliminato, la famiglia resta dov'era. Un piano di copertura imposta l'altezza su cui sta la famiglia; la famiglia resta verticale.

Per spostare una famiglia posata su un altro appoggio, selezionala e scegli {{ui:Pick new host}} in {{ui:Properties}}, premi {{key:H}} per scegliere la modalità e clicca sulla superficie. {{key:Esc}} si ferma. Ogni modifica è un passo di annullamento.

## Dimensioni da una tabella

{{ui:Sizes from a table…}} nella finestra di una famiglia legge un file CSV (virgola, punto e virgola o tabulazione). La prima riga indica le colonne: il nome o l'etichetta di un parametro, e facoltativamente `Name`. Le lunghezze sono in millimetri, a meno che non scrivi un'unità (`1.2 m`, `36 in`); le colonne Sì/No accettano yes, no, true, false, 1 o 0; un parametro senza colonna mantiene il suo valore predefinito. Ogni riga diventa una dimensione, in un unico passo che puoi annullare; una dimensione già presente viene saltata. Una riga che non si legge, o che la famiglia non sa disegnare, rifiuta l'intera tabella e ne indica la riga. Al massimo 200 righe e 1 MB. {{ui:Save the sizes as a table}} riscrive la stessa tabella.

## Imposta su ogni elemento

Un parametro contrassegnato **Per element** nell'editor (un Sì/No che aggiunge un traverso, un'etichetta, un materiale) non fa parte di una dimensione: due porte della stessa dimensione possono differire. Seleziona l'elemento e **Properties** mostra questi parametri; cambiane uno e quell'elemento viene ridisegnato con una forma propria (arredi e apparecchi ricevono una forma propria, porte e finestre vengono ricreate nei loro muri). Riportali tutti ai valori predefiniti e torna alla forma della sua dimensione.

## Livello di dettaglio

{{ui:Build}} › {{ui:Families…}} › **Detail level** imposta, per ogni famiglia del modello, cosa viene salvato nei solidi e disegnato nei simboli di pianta: **Fine** mantiene tutto, **Medium** e **Coarse** tolgono le parti che l'editor contrassegna come più fini (file più piccoli, viste più rapide). **Automatic** salva tutto e lascia che la vista di una tavola scelga in base alla sua scala: 1:50 e oltre fine, 1:100 medio, 1:200 e meno grossolano. Un passo che puoi annullare.

## Duplica una famiglia

Non devi partire da zero. {{ui:Duplicate}} copia una famiglia con i suoi parametri, solidi e dimensioni sotto un nuovo nome. Modifica la copia nell'editor; l'originale resta com'era.

## File di famiglia

- {{ui:Save the family file}} salva un `.ccfamily.json`: i parametri, i solidi e le dimensioni della famiglia. Aprilo in un altro modello con {{ui:Open a family file…}} nel gruppo Families.
- {{ui:Save as IFC}} salva la famiglia come un piccolo file IFC: i tipi delle sue dimensioni e il suo gruppo, dichiarati da una libreria di progetto IFC. Gli altri programmi lo aprono come un insieme di tipi; BimCraft lo riapre come famiglia.

Un file di famiglia aperto qui viene letto come dato e controllato prima che venga scritto alcunché. Una famiglia la cui chiave è già nel modello entra come famiglia separata. Una famiglia che ne contiene altre (vedi Families inside, nell'help dell'editor) porta con sé quelle: il file le elenca, e il modello conserva quelle che già ha.

## Famiglie nella Libreria

Apri {{ui:Families…}} e scegli {{ui:From the Library…}} per vedere le famiglie condivise nella Libreria. {{ui:Add to this project}} legge una di esse come un file di famiglia: BimCraft controlla ogni campo prima di creare qualcosa, la famiglia entra come una famiglia propria e si apre nell'editor. Aggiungerla è un passo di annullamento. Per condividere le tue, usa {{ui:Save all as a library}} e invia il file alla Libreria (il personale della Libreria pubblica un file di famiglia con un comando, e ogni famiglia è un elemento a sé con le sue dimensioni). Se non si raggiunge la Libreria, l'elenco lo dice e non cambia nulla.

## Tipi di altri programmi

I tipi creati da altri programmi compaiono anche nel gruppo Families, raggruppati per una supposizione: in base alla parte del nome dei loro elementi prima dei due punti, oppure in base a nomi di tipo che differiscono solo per i numeri. La finestra delle famiglie dice quale supposizione ha usato. Sono elencati e puoi selezionare i loro elementi, ma qui non vengono modificati: non hanno una ricetta di famiglia.

:::note
Le porte e le finestre di partenza sono disegnate esattamente come erano prima delle famiglie. I file creati prima delle famiglie si aprono senza modifiche: le loro porte e finestre compaiono sotto la loro famiglia con le dimensioni in uso, e passano a una dimensione propria la prima volta che le modifichi.
:::

Vedi anche [Edit a family](topic:family-editor) e [Doors and windows](topic:doors-and-windows).
