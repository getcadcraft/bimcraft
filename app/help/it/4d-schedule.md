---
title: Riproduci un cronoprogramma di costruzione sul modello
summary: Apri un elenco di attività come CSV, collega ogni attività agli elementi tramite una proprietà e scorri le date per vedere cosa è costruito, cosa è in corso e cosa non è ancora iniziato.
keywords: risorse, squadra, attrezzatura, casseri, istogramma, livellamento, carenza, picco, 4d, cronoprogramma, sequenza costruttiva, linea del tempo, fasatura, programma, gantt, attività, date, simulazione, avanzamento, costruito, csv, fase, stage, phase, work package, wbs, gruppo, program
from: 4332bc8b
---

## Cosa farai

Osserva l'edificio che prende forma: ogni attività del cronoprogramma collegata agli elementi che costruisce, mostrata giorno per giorno.

## Passi

1. Apri un modello IFC e apri {{ui:4D schedule}} nel pannello a sinistra (nella scheda Model del layout PRO-cad1).
2. Clicca su {{ui:Download a template}} per un elenco di attività con una settimana per piano, e modificalo in un foglio di calcolo. Oppure scrivi il tuo.
3. Clicca su {{ui:Open a task list…}} e scegli il CSV.
4. Trascina il cursore delle date, oppure clicca su {{ui:Play}}.

## L'elenco delle attività

Un CSV con una riga di intestazione e le colonne **Task**, **Start**, **Finish**, **Field** e **Value**. Vanno bene sia le virgole sia i punti e virgola.

| Task | Start | Finish | Field | Value |
|---|---|---|---|---|
| Level 1 | 2026-11-02 | 2026-11-13 | Storey | Level 1 |
| Roof | 2026-11-16 | 2026-11-20 | Class | IfcRoof |
| Roof | 2026-11-16 | 2026-11-20 | Pset_WallCommon.IsExternal | Yes |

- Scrivi le date nel formato AAAA-MM-GG.
- Una riga collega l'attività a ogni elemento il cui **Field** ha esattamente quel **Value**. Il campo è una proprietà come Storey, Class, Name, Type, Material, Tag o GlobalId, oppure una proprietà scritta con il nome del suo insieme e del suo attributo: `Pset_WallCommon.FireRating`.
- Ripeti un'attività su più righe, con le stesse date, per collegare più elementi.

## Fasi e pacchetti di lavoro

Aggiungi una colonna **Stage**, una colonna **Package**, o entrambe, per raggruppare le attività in fasi e pacchetti di lavoro. Anche Phase e WBS funzionano come nomi di colonna.

| Task | Start | Finish | Field | Value | Stage | Package |
|---|---|---|---|---|---|---|
| Level 1 slab | 2026-11-02 | 2026-11-04 | Class | IfcSlab | Structure | Frame |
| Level 1 walls | 2026-11-05 | 2026-11-13 | Storey | Level 1 | Structure | Frame |
| Doors | 2026-11-30 | 2026-12-04 | Class | IfcDoor | Fit-out | Joinery |

- Un'attività appartiene a una sola fase e a un solo pacchetto. Se una riga successiva della stessa attività indica un altro valore, quella riga viene elencata con il suo numero di riga ed esclusa.
- Lo stesso nome di pacchetto in due fasi indica due pacchetti.

Quando l'elenco contiene dei gruppi, sopra la data compare un elenco {{ui:Show}}. Scegli una fase o un pacchetto e viene riprodotto come un unico insieme:

- il cursore e {{ui:Play}} vanno dal primo inizio del gruppo all'ultima fine,
- vengono elencate e colorate solo le attività del gruppo, e tutto ciò che è fuori dal gruppo diventa trasparente,
- la riga sotto l'elenco indica quante delle sue attività sono completate, in corso e ancora da fare in quella data,
- {{ui:Select its elements}} seleziona tutti gli elementi del gruppo, per {{ui:Show}}, {{ui:Section}} o un abaco.

Scegli **Every task** per rivedere l'intero cronoprogramma.

## Cosa dovresti vedere

- **Built**: elementi le cui attività sono tutte concluse, con i loro colori.
- **In progress**: elementi con un'attività in corso in quel giorno, in ocra. Un'attività è in corso dalla sua data di inizio fino alla sua data di fine.
- **Not started**: trasparenti.
- Gli elementi che non appartengono ad alcuna attività restano come sono. L'elenco indica quanti elementi ha trovato ciascuna attività. Le righe che non si possono leggere, o che non trovano nulla, sono elencate con il loro numero di riga.

## Collegamenti, diagramma di Gantt e MS Project

- Apri un file XML di Microsoft Project (`.xml`) o un CSV che abbia una colonna `Predecessors`. I collegamenti possono essere fine-inizio, inizio-inizio, fine-fine o inizio-fine, ciascuno con un anticipo o un ritardo in giorni.
- Sotto l'elenco delle attività, il diagramma di Gantt disegna ogni attività come una barra con frecce per i collegamenti. Le attività sul percorso critico sono rosse. Un ciclo di collegamenti o un predecessore che non esiste viene elencato nel pannello.
- {{ui:Save as MS Project XML}} e {{ui:Save CSV with links}} riscrivono il cronoprogramma con i suoi collegamenti.

## Squadre, attrezzature e casseri

Indica quanto ce n'è di ciascuna risorsa, indica cosa richiede ciascuna attività, e il pannello mostra la domanda giorno per giorno.

- **L'elenco delle risorse.** Sotto il diagramma di Gantt, clicca su {{ui:Add a resource}} e assegna a ciascuna un nome, un tipo (squadra, attrezzatura o cassero), la quantità disponibile e un costo al giorno. {{ui:Save resources}} scrive un CSV con l'intestazione `Resource,Kind,Count,Cost per day` (virgole o punti e virgola); {{ui:Open resources…}} lo rilegge. I nomi sono univoci senza distinguere maiuscole e minuscole; possono essere 60.
- **Di cosa ha bisogno un'attività.** Ogni attività ha un campo Needs. Scrivi il nome, due punti e la quantità, con una barra verticale tra le parti: `Carpenters:2|Crane:1`. Un nome da solo vale 1. Una parte che non si può leggere viene rifiutata con una frase, e il campo resta com'era. Un fabbisogno che nomina una risorsa non presente nell'elenco viene mostrato come sconosciuto ed escluso dai grafici.
- **Colonna Resources.** {{ui:Save CSV with links}} aggiunge una colonna `Resources` quando un'attività ha dei fabbisogni, scritta sulla prima riga dell'attività. Un elenco senza fabbisogni viene salvato esattamente come prima. Un CSV con una colonna `Resources` si apre con i fabbisogni già al loro posto. Microsoft Project XML non contiene i fabbisogni: vengono salvati solo dal CSV.
- **I grafici.** Un grafico per ogni risorsa, sulla stessa scala di giorni del diagramma di Gantt: una barra per ogni giorno, una linea tratteggiata alla quantità disponibile, e le barre sopra la linea in rosso. Sotto il grafico: il picco, i giorni in eccesso e il costo (il numero necessario ogni giorno moltiplicato per il costo al giorno, sommato). Un'attività richiede le sue risorse ogni giorno dalla data di inizio fino alla data di fine, nelle date che mostra il diagramma di Gantt.
- **Carenze.** I giorni consecutivi in eccesso sono elencati insieme con le attività che li causano. Clicca su uno di essi per portare il cursore della data al suo primo giorno.
- **Livella.** Livella propone spostamenti in passi semplici: scorre i giorni in ordine; in un giorno in eccesso, esamina le attività che usano quella risorsa e che hanno ancora margine (float), prima quella con il margine maggiore; sposta la prima che può essere spostata, del minor numero di giorni necessario a rientrare sotto ogni quantità che usa e senza superare il suo margine; sposta anche tutto ciò che ne dipende, così che ogni collegamento regga; passa al giorno successivo. Non sposta mai la data di fine, non rompe mai un collegamento e non sposta mai un'attività del percorso critico. La proposta è mostrata come tabella (attività, da, a) con la data di fine, e sotto di essa sono elencate le carenze che non è stato possibile risolvere. {{ui:Apply}} cambia le date delle attività in un solo passo; il diagramma di Gantt, i grafici e la riproduzione del modello seguono. {{ui:Undo leveling}} ripristina le date precedenti. {{ui:Cancel}} annulla la proposta. {{ui:Save CSV with links}} salva poi le date spostate.
- **Non ancora implementato.** Calendari di lavoro e giorni di chiusura, suddivisione di un'attività, livellamento che lascia slittare la data di fine, e risorse in Microsoft Project XML o in IFC.

## Avanti

- [Find elements by class, name or property](topic:find)
- [Color elements by a property](topic:color-by-property)
