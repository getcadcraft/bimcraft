---
title: Cosa BimCraft legge da ogni formato
summary: Esattamente ciò che BimCraft legge da file IFC, di progetto e di famiglia, DWG e DXF, e ciò che lascia stare.
keywords: formati, ifc, ifc2x3, ifc4, rvt, rfa, rte, rft, dwg, dxf, dgn, ifczip, versioni, compatibilità, cosa viene letto
from: 2df1a0b8
---

## IFC

| Legge | Dettagli |
|---|---|
| Geometria | Ogni elemento con una forma, colorato come indica il file. Locali e spazi sono disegnati trasparenti e nascosti all'inizio |
| Piani | I piani dell'edificio nell'ordine di quota, e quali elementi stanno su ciascuno. Gli elementi su nessun piano sono raggruppati come "Not on a storey" |
| Conteggi degli elementi | Quanti elementi per tipo (muri, porte, solai…), mostrati in {{ui:Elements}} |
| Dati del progetto | Nome del progetto, nome lungo e fase; schema; il programma che ha esportato, l'autore e la data di esportazione dall'intestazione del file |
| Dati degli elementi | Nome, tipo, object type, tag, descrizione, GlobalId; ogni insieme di proprietà e insieme di quantità dell'elemento e del suo tipo |

Modificabili: nome, object type, tag, descrizione e singoli valori di proprietà. Salvati come nuovo file IFC. Si aprono gli schemi IFC2X3, IFC4 e IFC4X3, letti dal motore IFC proprio di BimCraft; ciò che non può ancora disegnare viene elencato sotto **Not drawn yet** nel pannello {{ui:File}}. Il modello viene spostato sull'origine all'apertura, quindi un modello posato lontano da essa compare comunque al centro dello schermo. `.ifczip` e `.ifcxml` non si aprono.

## File di progetto e di famiglia

`.rvt` progetti, `.rte` modelli di progetto, `.rfa` famiglie e `.rft` modelli di famiglia.

| Legge | Dettagli |
|---|---|
| Informazioni sul file | Rilascio e build, lavoro condiviso, percorso del modello centrale, ultimo percorso salvato, nome utente, lingua, GUID del documento |
| Informazioni di progetto | I campi propri del progetto (nome, numero, committente, indirizzo, stato…), senza i valori predefiniti di un nuovo progetto |
| Informazioni di famiglia | Nome della famiglia, categoria, rilascio, ultimo aggiornamento, e i suoi parametri per gruppo |
| Collegamenti | L'elenco dei modelli collegati, dei collegamenti CAD, delle immagini e delle tabelle di keynote a cui punta il file |
| Immagine di anteprima | La miniatura salvata nel file |

Non letti: il modello 3D, gli elementi, le viste, le tavole e gli abachi. Sono memorizzati in un formato non documentato. BimCraft legge solo qualche decina di kilobyte da ogni file, quindi la dimensione del file conta poco.

## File di progetto .pln, .pla, .tpl e .bpn

Non ancora letti: BimCraft lo dice quando ne apri uno. Esporta IFC per il modello e DWG per i disegni; vedi [Open .pln and .pla project files](topic:pln-project-files).

## DWG e DXF

| Legge | Dettagli |
|---|---|
| Spazi | Spazio modello e ogni foglio (layout), nell'ordine delle schede |
| Viewport | I viewport di ciascun foglio, con la loro scala, rotazione e layer congelati |
| Layer | Nome, colore, acceso/spento, congelato, flag di stampa e spessore di linea |
| Oggetti | Linee, polilinee, archi, cerchi, ellissi, spline, tratteggi e solidi, testo e testo multilinea, blocchi e attributi, quote, linee di richiamo e linee di richiamo multiple, tabelle, punti, immagini |
| Disegni collegati | Disegnati dove sono inseriti, quando i loro file vengono trovati |
| Immagini | Disegnate dai file immagine quando trovati (PNG, JPEG, GIF, BMP, WebP; non TIFF) |
| Etichette delle apparecchiature | Etichette di articoli di ristorazione (attributi `KCL-ITEM`), per l'abaco delle apparecchiature |

Tutto il resto viene contato sotto **Not drawn yet**, mai indovinato. I formati DWG da AutoCAD 2000 a 2018 sono quelli verificati (anche i file R13 e R14 sono accettati, ma nessuno era nell'insieme di prova; i DWG più vecchi non si aprono); il pannello {{ui:Drawing}} mostra il codice del formato (come AC1032). I file DXF di ogni versione si aprono, R12 compreso. Entrambi sono letti dai lettori propri di BimCraft, in questa scheda. Un disegno che hai aperto non viene mai riscritto; piante, prospetti e sezioni di BimCraft possono essere salvati come nuovi file DWG o DXF: vedi [Save a plan, elevation or section as DWG or DXF](topic:save-dwg-dxf).

## In una cartella

| Tipo | Estensioni | Nel rapporto |
|---|---|---|
| Modelli | `.rvt` `.rfa` `.rte` `.rft` | Raggruppati con i backup numerati, controllati per integrità, scheda letta, collegamenti verificati |
| IFC | `.ifc` | Elencati; si aprono in 3D |
| CAD | `.dwg` `.dxf` `.dgn` | Elencati con i modelli che li collegano; DWG e DXF si aprono in 2D, DGN no |
| Residui | `.dwl` `.dwl2` `.bak` `.err` `.log` `.tmp` `.sv$` `.ac$` `.lck` `.slog` | Elencati sotto **Set aside** |
| Cartelle di servizio | `*_backup`, `*_log`, `Revit_temp`, cartelle nascoste | Elencate sotto **Set aside**, non lette |

Vedi [Folder report: roles, statuses and links](topic:folder-roles).
