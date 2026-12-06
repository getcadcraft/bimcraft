---
title: Apparecchiature MEP con bocche
summary: Posiziona trattamento d'aria generici, ventilatori, pompe, caldaie, scaldabagni, unità terminali, diffusori, griglie e serbatoi dimensionati dai valori che digiti, ciascuno con i collegamenti di tubi e canali a cui si uniscono le altre tratte.
keywords: caldaia a parete, caldaia murale, caldaia combinata, collettore, distributore, collettore per riscaldamento a pavimento, crea 3d da disegno, disegno cadcraft, mep, apparecchiatura, unità di trattamento aria, ahu, ventilatore, ventilatore in linea, pompa, caldaia, scaldabagno, unità terminale, vav, diffusore, griglia, bocchetta, serbatoio, bocca, bocche, collegamento, collo, dimensione del collo, hvac, idraulica, meccanica, ifc, ifcpump, ifcairterminal, ifcunitaryequipment
from: 36e09d1c
---

## Cosa farai

Metti le apparecchiature alle estremità dei tuoi tubi e canali. Ogni pezzo è una forma generica dimensionata dai valori che digiti, con i suoi collegamenti come **bocche**: dove un tubo o un canale si unisce, quale sistema, in che verso va il flusso e quale dimensione. Tubi e canali tirati da una bocca prendono la sua dimensione e il suo sistema e restano fissati ad essa: vedi [Connect pipes and ducts to equipment](topic:mep-connections).

:::note
È uno strumento di disegno e coordinamento, dimensionato da un ingegnere. L'apparecchiatura non è un prodotto di un costruttore: nessuna portata, peso o dimensione di collegamento del costruttore. Porta il modello di un costruttore dal tuo programma MEP in IFC quando ti serve.
:::

## Posiziona un pezzo

1. Attiva {{ui:Draw}}, apri {{ui:Build}} e scegli {{ui:Equipment}}.
2. Nella barra scegli il tipo e digita le sue dimensioni. Ogni tipo chiede le proprie:

| Tipo | Digiti | Le sue bocche |
|---|---|---|
| Unità di trattamento aria | lunghezza, larghezza, altezza; aperture di mandata e ripresa; dimensione e sistema del tubo della batteria; dimensione della condensa | canale di mandata in uscita, canale di ripresa in ingresso, batteria in entrata e in uscita, scarico della condensa |
| Ventilatore in linea | diametro, lunghezza, sistema | canale in ingresso e in uscita |
| Pompa | dimensione del tubo, sistema | ingresso e uscita |
| Caldaia | lunghezza, larghezza, altezza, dimensione del tubo, dimensione del gas, diametro del camino | mandata di riscaldamento in uscita e ritorno in ingresso, gas in ingresso, fumi in uscita |
| Scaldabagno | diametro, altezza, dimensione del tubo, gas o elettrico | acqua fredda in ingresso, acqua calda in uscita (e gas in ingresso e un camino quando brucia gas) |
| Unità terminale | lunghezza, larghezza, altezza, ingresso tondo, larghezza e altezza dell'uscita | aria di mandata in ingresso e in uscita |
| Diffusore | faccia, collo, sistema | il suo collo (aria in ingresso) |
| Griglia | larghezza e altezza della faccia, larghezza e altezza del collo, sistema | il suo collo (aria in uscita verso il canale di ripresa o di espulsione) |
| Serbatoio | diametro, altezza, dimensione del tubo, sistema | ingresso in alto, uscita vicino al fondo |
| Radiatore | lunghezza, altezza, profondità, dimensione del tubo, sistema | mandata in ingresso in alto a un'estremità, ritorno in uscita in basso all'altra |
| Convettore / pannello radiante | lunghezza, altezza, profondità, dimensione del tubo, sistema | mandata in ingresso a un'estremità, ritorno in uscita all'altra |
| Famiglia del costruttore | la famiglia (vedi [Pipe specs, valves, dampers and manufacturers' families](topic:pipe-specs)) | le bocche che la sua famiglia ha ricevuto |

3. Imposta **At**, l'altezza della base dell'apparecchio sopra il livello. L'altezza di un diffusore o di una griglia è la sua faccia: digita l'altezza del soffitto.
4. Digita un **Tag** se ne vuoi uno (`AHU-1`); il pezzo successivo dello stesso tipo riceve il numero successivo.
5. Muovi il puntatore sulla pianta: l'ingombro e le sue bocche lo seguono. Premi {{key:R}} per ruotarlo di 90°. Clicca dove deve andare.

Le dimensioni dei tubi sono quelle dei tubi d'acciaio (ASME B36.10M). Un tubo tirato da una pompa in un altro materiale prende la stessa dimensione nominale nel suo materiale.

## Caldaia a parete e collettore

**Caldaia a parete:** una caldaia che si appende a un muro. Il suo dorso è la faccia del muro (ruotala in modo che il dorso sia contro il muro); parte a 1200 mm sopra il livello (cambia Height) e ha mandata, ritorno, gas, acqua calda in ingresso e acqua calda in uscita, e un camino in alto, tutti collegati come ogni bocca. È un IfcBoiler di tipo WATER con object type "Wall-hung boiler". **Collettore:** un distributore con una barra di mandata e una di ritorno, da 2 a 12 coppie di uscite, e una mandata e un ritorno principali a un'estremità; le uscite si chiamano flow-1, return-1 e così via. È un IfcPipeFitting di tipo JUNCTION con object type "Manifold", la classe usata dal giunto refnet. Entrambi sono generici, dimensionati da valori digitati; l'ingegnere decide l'unità reale. Ogni apparecchiatura, comprese queste due, è elencata in Schedules, MEP equipment.

## Crea il 3D da un disegno CadCraft

Nel nastro MEP, **Build 3D from drawing** legge un disegno fatto con l'add-on di disegno MEP di CadCraft (un DXF, oppure un elenco JSON dei suoi record) e posiziona le sue apparecchiature (radiatore, caldaia, caldaia a parete, collettore, ventilconvettore, unità di trattamento, refrigeratore, serbatoio, diffusori, griglie, bocchette) e le sue tratte di tubi e canali sul livello corrente, in un unico passo di {{ui:Undo}}. Le tratte prendono l'altezza memorizzata nel disegno, altrimenti le altezze digitate nella finestra (canali 2700 mm, tubi 300 mm); le estremità delle tratte che erano su una bocca di apparecchiatura vengono unite a quella bocca. La finestra elenca ciò che è stato tralasciato e perché: scambiatori di calore (nessun equivalente qui), refrigerante e i tuoi servizi (nessun sistema), e i simboli di valvole o serrande in linea. Verifica il risultato: è uno strumento di disegno.

## Cambia o rimuovi

Selezionalo nella pianta o nella vista 3D. Properties mostra ogni dimensione che hai digitato, il suo tag, X, Y, altezza e rotazione, e ogni bocca: dimensione, sistema, verso del flusso e se qualcosa è collegato. Ogni modifica è un passo di {{ui:Undo}}; le tratte fissate alle sue bocche si spostano con esso. {{key:Delete}} lo rimuove; le tratte che erano fissate ad esso restano, e il controllo delle connessioni le elenca.

## Nel file IFC

Ogni tipo è salvato con la sua classe IFC: IfcUnitaryEquipment (unità di trattamento), IfcFan, IfcPump, IfcBoiler (caldaia; uno scaldabagno è un IfcBoiler di tipo water con object type "Water heater"), IfcAirTerminalBox (unità terminale), IfcAirTerminal (diffusore, griglia) e IfcTank, con un tipo condiviso da ogni pezzo dello stesso tipo e dimensione. I file IFC2X3 ricevono IfcEnergyConversionDevice, IfcFlowMovingDevice, IfcFlowController, IfcFlowTerminal e IfcFlowStorageDevice con i tipi corrispondenti. Ogni bocca è un IfcDistributionPort posizionato dove sta la connessione, rivolto verso l'esterno, con il suo verso di flusso e il suo sistema; altri programmi leggono quale tratta si collega a quale bocca. Il pezzo si unisce al sistema di ciascuna delle sue bocche e porta gli insiemi di proprietà che ha ogni elemento della libreria posato.
