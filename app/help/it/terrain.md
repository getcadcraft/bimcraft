---
title: Il terreno del sito, la piattaforma dell'edificio e le pavimentazioni
summary: Porta il terreno nel modello a partire da punti di rilievo, curve di livello, una scansione LAS / LAZ, un GeoTIFF, una superficie LandXML (di CivilCraft) o alcune quote puntuali; ricava nel terreno la piattaforma dell'edificio con le sue scarpate e lo scavo / riporto; fai scendere su di essa passi carrabili, percorsi e patii; consegnala a CivilCraft come LandXML.
keywords: terreno, suolo, sito, topografia, rilievo, punti, PNEZD, curve di livello, LAS, LAZ, LiDAR, GeoTIFF, DEM, quota, quota puntuale, pendenza, livellamento, piattaforma, piattaforma dell'edificio, scavo, riporto, movimento terra, sbancamento, scarpata, passo carrabile, percorso, patio, pavimentazione, LandXML, CivilCraft
from: 56f6d085
---

## Cosa farai

Posi la casa sul suo sito. Il terreno diventa parte del modello: mostrato in 3D, tagliato nelle sezioni e nei prospetti, con le curve di livello in pianta. Una piattaforma per l'edificio viene ricavata nel terreno sotto la casa, passi carrabili e percorsi la seguono, e le fondazioni scendono con essa.

## Porta dentro il terreno

1. Apri {{ui:Build}} e scegli {{ui:Terrain}}.
2. Oppure:
   - **Open a survey file…**: punti di rilievo (PNEZD, PENZD oppure semplicemente est, nord, quota; separati da virgola, tabulazione o spazio), curve di livello in DXF o DWG (polilinee alla loro quota, polilinee 3D), una scansione LAS o LAZ (punti del suolo conservati, diradati a circa uno per metro quadrato), un GeoTIFF o una griglia di quote ASCII, oppure una superficie **LandXML** come quelle che esporta CivilCraft (i suoi punti e triangoli vengono conservati; quando il file contiene più superfici, BimCraft chiede quale è il terreno; le sue unità vengono dal file). Scegli prima le unità del file (LandXML le dichiara da sé).
   - Oppure digita una **Spot elevation** (dal pavimento di questo livello, quindi `-1'` è un piede sotto di esso) e clicca i punti sulla pianta, cambia la quota e clicca altri punti, poi **Make the ground**. Tre punti bastano per cominciare.

Le coordinate di rilievo lontane dal modello (sistema di piano, UTM) vengono spostate sulla casa, e le quote vengono impostate in modo che il terreno alla casa stia circa 8" sotto il primo piano. **Raise the ground** nelle **Properties** lo corregge di qualunque valore.

## La piattaforma dell'edificio

1. Scegli {{ui:Building pad}}.
2. Imposta il **Margin** attorno alla casa, di quanto la **pad sits below the floor** sta sotto il pavimento (8" sotto una platea, di più sotto un vespaio) e le **Slopes** verso il terreno esistente (`2:1` = due piedi in fuori per ogni piede in su o in giù).
3. Punta all'interno della casa e clicca.

Il terreno viene livellato sotto la casa e fino al margine, poi sale nel pendio (scavo) e scende verso il lato basso (riporto) finché non incontra il terreno esistente. Le **Properties** del terreno e della piattaforma danno i volumi di scavo e di riporto. Se sposti i muri, la piattaforma li segue.

## Passi carrabili, percorsi e patii

Scegli {{ui:Paving}}, scegli **Walk**, **Driveway** o **Patio**, e clicca sugli angoli. Clicca di nuovo sul primo angolo, fai doppio clic oppure premi {{key:Enter}} per finire. La pavimentazione segue la pendenza finita; cambia il suo tipo o spessore in **Properties**.

## Le fondazioni si adeguano alla pendenza

Con il terreno nel modello, i muri di sottofondazione e le fondazioni del vespaio lo seguono: lungo ogni muro la fondazione resta alla sua profondità sotto il terreno esterno, con gradini di 8" interi dove il terreno scende (vedi [Fondazioni sotto i muri](topic:foundations)).

## Consegnalo a CivilCraft

**LandXML for CivilCraft** (nella riga Terrain, oppure nelle **Properties** del terreno) scarica il terreno esistente e la pendenza finita come file LandXML. Aprilo in CivilCraft per la vera livellazione, il drenaggio e i movimenti di terra.

## Da una nuvola di punti o da CivilCraft a un terreno modificabile

Il terreno non va ricostruito a mano tra le app. Scegli la via che corrisponde a ciò che hai.

**Da una scansione, in un unico flusso.** Nell'add-on Point clouds, apri la nuvola (LAS, LAZ, E57, PLY, PCD, XYZ o PTS) ed esegui {{ui:Classify}} per trovare i punti del suolo. Nella sezione {{ui:Make terrain}} scegli il {{ui:Ground detail}} e il {{ui:Body}}, poi premi {{ui:Make terrain}}. Il terreno viene ricavato dai punti del suolo della nuvola, e BimCraft dice quanti ne ha tenuti e quanto distano i punti del suolo della nuvola dalla superficie. Lo strumento Terrain chiede poi unità, sistema e datum come per ogni file. Se il modello ha già il suo terreno, ti viene chiesto prima di sostituirlo; la piattaforma, le pavimentazioni e le regioni restano. Vedi [Mostra una nuvola di punti accanto al modello](topic:point-clouds).

**Da un file.** {{ui:Open a survey file…}} dello strumento Terrain apre anche scansioni E57, PLY, PCD, XYZ e PTS, e un modello IFC che contiene una superficie del suolo (un terreno con un corpo triangolato, come il terreno IFC di CivilCraft).

**Ground detail.** Scegli quanti punti conserva il terreno: 20.000, 50.000, 100.000 (predefinito) oppure 200.000 (contrassegnato come più lento). Un file con più punti viene diradato tenendo il punto più basso di ogni cella, e il risultato dice quanti ne ha tenuti sul totale letto e quanto distano dal terreno i punti lasciati fuori (tipico e massimo). Più punti seguono il terreno più da vicino e rendono più lenta ogni modifica di livellamento.

**Body.** Il terreno è un solido. Sotto {{ui:Body}} scegli {{ui:Down to a level under the lowest point}} e digita la {{ui:Depth under the lowest point}}, oppure {{ui:Constant thickness}} e digita lo {{ui:Ground thickness}}: il lato inferiore segue allora il terreno a quello spessore. Lo spessore costante deve essere maggiore di zero.

**Sottoregioni.** Scegli {{ui:Region}} negli strumenti del terreno e clicca i suoi angoli per segnare un'area con nome del terreno: {{ui:Lawn}}, {{ui:Gravel}}, {{ui:Planting}}, {{ui:Topsoil strip}}, {{ui:Paving base}} oppure {{ui:Other}}, ciascuna con il proprio {{ui:Name}} e la propria {{ui:Depth}} (maggiore di zero). Servono almeno tre angoli, e devono stare sopra il terreno. La regione segue la pendenza, e {{ui:Properties}} dà la sua {{ui:Area (plan)}}, la {{ui:Area on the slope}} e il {{ui:Volume}}. Le regioni vengono conservate quando salvi e riapri il file.

**Da CivilCraft.** Il terreno di CivilCraft arriva tramite il collegamento al sito (vedi [Edifici vicini e lotto da CivilCraft](topic:site-from-civilcraft)) come terreno modificabile. Quando arriva sostituisce il terreno sul posto e conserva le tue piattaforme, pavimentazioni e regioni; un solo passo di annullamento rimette il terreno precedente.

## Buono a sapersi

- Il terreno richiede un modello IFC4, come ogni nuovo edificio.
- Le curve di livello si mostrano in pianta al livello del terreno, con l'intervallo impostato nelle **Properties** del terreno; ogni quinta è più spessa.
- Il terreno viene salvato come elemento IFC di terreno (una superficie triangolata chiusa, così le sezioni lo tagliano); la piattaforma e le pavimentazioni vengono salvate con esso. Elimina il terreno per ricominciare: la sua piattaforma e le sue pavimentazioni vanno via con esso.
