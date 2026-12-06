---
title: Unità split, VRF e fan coil
summary: Posiziona unità interne a parete, a cassetta e canalizzate, unità esterne single-split e VRF (pompa di calore o recupero di calore), giunti refnet, fan coil a 2 o 4 tubi, refrigeratori ad aria e ad acqua e pompe di calore aria-acqua, ciascuno con i propri attacchi di refrigerante, acqua, condensa e canali, e disegna tra di essi le linee frigorifere e le tubazioni dell'acqua.
keywords: refrigeratore, refrigeratore ad aria, refrigeratore ad acqua, refrigeratore idronico, pompa di calore aria-acqua, monoblocco, recupero di calore, vrv, acqua di condensazione, acqua refrigerata, ifcchiller, split, mini split, multi split, vrf, vrv, portata variabile di refrigerante, pompa di calore, unità interna, unità esterna, unità condensante, a parete, a soffitto, cassetta, canalizzata, incassata, fan coil, fcu, 2 tubi, 4 tubi, refnet, giunto di derivazione, giunto a Y, linea frigorifera, linea del liquido, linea del gas, linea di aspirazione, acr, rame, condensa, hvac, ifcunitaryequipment, splitsystem, ifcpipefitting
from: 5090bed4
---

## Cosa farai

Metti nel modello le unità di un sistema split, multi-split o VRF e i suoi fan coil, poi le colleghi con linee frigorifere: una linea del liquido e una del gas in rame ACR, fissate alle bocche delle unità. Le unità funzionano come ogni altro elemento di [Apparecchiature MEP con bocche](topic:mep-equipment): stessa barra, Properties, bocche e [collegamenti](topic:mep-connections).

:::note
Questo è un ausilio di disegno e di coordinamento. Le unità sono forme generiche dimensionate dai valori che digiti, non prodotti di un costruttore. Le loro dimensioni dei tubi derivano da una tabella di **valori tipici di esempio** per apparecchiature R410A e R32, non da un costruttore: il manuale di installazione del costruttore dell'unità decide le dimensioni reali, e le tratte lunghe o i grandi dislivelli le cambiano. Modifica la tabella, oppure digita le dimensioni, per adattarle alle unità che usi.
:::

## Posiziona un'unità

1. Attiva {{ui:Draw}}, apri {{ui:Build}} e scegli {{ui:Equipment}}.
2. Scegli il tipo e imposta i suoi valori:

| Tipo | Imposti | Le sue bocche |
|---|---|---|
| Unità interna split, a parete | potenza, linea del liquido e del gas, lunghezza, profondità, altezza, dimensione della condensa | refrigerante liquido e gas, scarico della condensa (sull'estremità destra, vicino alla parete) |
| Unità interna split, a cassetta | potenza, linea del liquido e del gas, pannello, corpo, altezza, dimensione della condensa | refrigerante liquido e gas, scarico della condensa (su un lato, vicino alla sommità) |
| Unità interna split, canalizzata | potenza, linea del liquido e del gas, lunghezza, larghezza, altezza, bocche di mandata e ripresa, dimensione della condensa | canale di mandata in uscita, canale di ripresa in entrata, refrigerante liquido e gas, scarico della condensa |
| Unità esterna split | potenza, linea del liquido e del gas, larghezza, profondità, altezza | refrigerante liquido e gas (sul lato destro) |
| Unità esterna VRF | potenza, linea del liquido e del gas, larghezza, profondità, altezza, **tipo** (solo raffrescamento, pompa di calore, recupero di calore) | refrigerante liquido e gas (sul fronte, in basso); un'unità a recupero di calore ha anche una bocca di gas ad alta pressione |
| Giunto refnet | linea del liquido o del gas, il carico di ciascuna derivazione, il tubo a ciascuna estremità | ingresso, derivazione A, derivazione B |
| Fan coil | 2 o 4 tubi, lunghezza, larghezza, altezza, bocche di mandata e ripresa, tubo e sistema della batteria, tubo di riscaldamento, dimensione della condensa | canale di mandata in uscita, canale di ripresa in entrata, batteria in entrata e in uscita, riscaldamento in entrata e in uscita (4 tubi), scarico della condensa |
| Refrigeratore ad aria | potenza (kW), lunghezza, larghezza, altezza, dimensione del tubo dell'acqua, alimentazione elettrica | acqua refrigerata in uscita e in entrata (su un'estremità) |
| Refrigeratore ad acqua | potenza (kW), lunghezza, larghezza, altezza, dimensione del tubo dell'acqua, alimentazione elettrica | acqua refrigerata in uscita e in entrata (un'estremità), acqua di condensazione in entrata e in uscita (l'altra estremità) |
| Pompa di calore aria-acqua (monoblocco) | potenza (kW), lunghezza, larghezza, altezza, dimensione del tubo dell'acqua, sistema (riscaldamento o acqua refrigerata), dimensione della condensa, alimentazione elettrica | acqua in uscita (mandata) e in entrata (ritorno), scarico della condensa |

3. Imposta **At**: l'altezza della base dell'unità sopra il livello. La base di un'unità a parete è il suo lato inferiore (spesso 2100 mm); quella di una cassetta è la sua faccia nel soffitto; quella di un giunto refnet è l'altezza della linea di mezzeria del suo tubo.
4. Clicca dove va ({{key:R}} la ruota di 90°).

**Capacity** è la potenza frigorifera nominale dell'unità in kW, con i Btu/h accanto. Con **Liquid line** e **Gas line** lasciate su **From the table**, gli attacchi dell'unità prendono le dimensioni della tabella per quella potenza; scegli una dimensione di tubo per usare quella propria della tua unità. L'ingresso di un refnet è dimensionato per entrambe le derivazioni insieme, ciascuna derivazione per il proprio carico.

I attacchi del refrigerante funzionano in entrambe le direzioni (una pompa di calore lavora in entrambi i sensi). Lo scarico della condensa è una dimensione di tubo come ogni scarico.

## Refrigeratori e pompe di calore aria-acqua

Posizionali come ogni altro elemento: {{ui:Draw}} › {{ui:Build}} › {{ui:Equipment}}, scegli **Chiller, air-cooled**, **Chiller, water-cooled** o **Heat pump, air-to-water (monobloc)**, imposta i valori e clicca dove va.

- **Capacity** è la potenza frigorifera nominale in kW per un refrigeratore, e la potenza termica nominale per la pompa di calore.
- **Water pipe size** lasciato su **From the table** prende la dimensione che porta la portata d'acqua dell'unità a non più di 2,4 m/s in acciaio Schedule 40. La portata deriva dalla potenza: acqua refrigerata con un salto termico di 5,5 K, acqua della pompa di calore con 5 K, e acqua di condensazione di un refrigeratore ad acqua con 5,5 K che porta la potenza più circa il 20 % per il calore ceduto. Scegli una dimensione per usare la tua.
- Un **refrigeratore** ha acqua refrigerata in uscita (mandata) e in entrata (ritorno), sul sistema Chilled water; uno **ad acqua** ha anche acqua di condensazione in entrata e in uscita, sul proprio sistema Condenser water. La **pompa di calore** ha acqua in uscita e in entrata su Heating hot water (passa il **System** ad Chilled water per un'unità reversibile usata per il raffrescamento) e uno scarico della condensa.
- **Electrical supply** è una proprietà (tensione e fasi), non una bocca: le bocche sono tubi e canali. Disegna il cavo con gli strumenti elettrici.

Disegna le tubazioni dell'acqua con {{ui:Pipe}}: inizia su una bocca, oppure termina su una, e la tratta prende il sistema e la dimensione di quella bocca e resta fissata ad essa. {{ui:Check connections}} elenca le bocche ancora aperte e ogni dimensione o sistema che non corrisponde.

Seleziona un'unità per vedere il suo **typical electrical input** e le **clearances** da tenere libere (accanto, a ciascuna estremità, sopra; il refrigeratore ad acqua tiene libera un'estremità finché serve per estrarre il tubo). Gli stessi valori sono nel file, nel set di proprietà CadCraft_HvacPlant, con la potenza nominale, l'alimentazione e le portate, così un abaco o il registro dei beni può elencarli.

:::note
Dimensioni, distanze libere, portate e assorbimento elettrico sono **punti di partenza generici** per il coordinamento, non dati di alcun costruttore. Il disegno del costruttore dell'unità e un ingegnere decidono quelli reali: sovrascrivili con i tuoi, oppure sostituisci l'unità con una famiglia di un costruttore.
:::

### Unità esterne VRF: pompa di calore e recupero di calore

Un'**unità esterna VRF** ha un **tipo**. Le unità **solo raffrescamento** e **pompa di calore** usano due tubi, liquido e gas, come prima. Un'unità a **recupero di calore** ne usa tre: liquido, gas a bassa pressione e una linea del gas ad alta pressione. {{ui:Line set}} disegna il liquido e il gas a bassa pressione; disegna la terza linea con {{ui:Pipe}} a partire dalla bocca del gas ad alta pressione dell'unità.

## Disegna una linea frigorifera

1. Scegli due elementi ({{key:Shift}}+clic sul secondo): un'unità esterna e un'unità interna (uno split singolo), oppure un'unità esterna e un refnet, un refnet e un'unità interna, oppure due refnet (VRF).
2. Apri {{ui:Build}} e scegli {{ui:Line set}}.

BimCraft disegna le tratte del liquido e del gas tra le loro bocche libere, uscendo da ciascuna bocca e salendo a un'altezza comune, in rame ACR (tubo ricotto in matassa fino a 1-5/8 in, tubo trafilato sopra), come un passo di {{ui:Undo}}. Un refnet prende solo la propria linea, nel suo ingresso dal lato esterno e in uscita da una derivazione verso le unità interne. Ogni tratta prende la dimensione della sua estremità a valle (l'unità interna, oppure l'ingresso del refnet); dove la bocca dell'altra estremità ha un'altra dimensione, {{ui:Check connections}} la elenca: lì va un riduttore. Due unità interne richiedono un refnet tra di esse.

Sposta poi le tratte come ogni tratta di tubo; le loro estremità restano sulle bocche. Le tratte tra livelli si disegnano con {{ui:Pipe}}: un tubo iniziato su una bocca del refrigerante prende il suo sistema, il rame ACR e la sua dimensione.

## Cambia la tabella delle linee frigorifere

Apri {{ui:Build}} e scegli {{ui:Line set sizes}}. Ogni riga dice: fino a questa potenza (kW), questo tubo del liquido e questo tubo del gas.

| Fino a | Liquido | Gas |
|---|---|---|
| 2,8 kW | Ø6,35 (1/4") | Ø9,52 (3/8") |
| 5,6 kW | Ø6,35 (1/4") | Ø12,7 (1/2") |
| 16 kW | Ø9,52 (3/8") | Ø15,88 (5/8") |
| 22,4 kW | Ø9,52 (3/8") | Ø19,05 (3/4") |
| 33 kW | Ø9,52 (3/8") | Ø22,22 (7/8") |
| 47 kW | Ø12,7 (1/2") | Ø28,58 (1-1/8") |
| 71 kW | Ø15,88 (5/8") | Ø28,58 (1-1/8") |
| 104 kW | Ø19,05 (3/4") | Ø34,92 (1-3/8") |
| 180 kW | Ø19,05 (3/4") | Ø41,28 (1-5/8") |

Sono valori iniziali e tipici. Modifica una riga, aggiungi o rimuovi righe e scegli {{ui:Save}}: la tabella viene conservata nel modello, quindi tutti quelli che lavorano sul file la usano, e {{ui:Undo}} la riporta indietro. {{ui:Use the typical values}} rimette la tabella iniziale. Gli elementi già posati mantengono le loro bocche finché non le cambi.

## Nel file IFC

Le unità interne ed esterne dei sistemi split e VRF sono IfcUnitaryEquipment di tipo SPLITSYSTEM, con il tipo di oggetto che indica quale ("Split indoor unit, wall-mounted", "Split indoor unit, ceiling cassette", "Split indoor unit, ducted", "Split outdoor unit", "VRF outdoor unit"). Un fan coil è un IfcUnitaryEquipment di tipo AIRHANDLER con il tipo di oggetto "Fan coil unit": IFC4 non ha un tipo per il fan coil, e un ventilatore, una batteria e un filtro per un unico locale è ciò che AIRHANDLER descrive. Un giunto refnet è un IfcPipeFitting di tipo JUNCTION ("Refnet joint"). I file IFC2X3 ricevono IfcEnergyConversionDevice e IfcFlowFitting con i tipi corrispondenti.

I refrigeratori e la pompa di calore aria-acqua sono IfcChiller (IFC2X3: IfcEnergyConversionDevice con un IfcChillerType): AIRCOOLED o WATERCOOLED, con il tipo di oggetto "Air-cooled chiller", "Water-cooled chiller" o "Air-to-water heat pump". IFC4 non ha una classe per la pompa di calore, e una pompa di calore è un refrigeratore ad aria reversibile, quindi è un IfcChiller ad aria chiamato come pompa di calore; il set di proprietà dice Heating. L'acqua di condensazione è un sistema CONDENSERWATER.

Le bocche e le tratte del refrigerante stanno nei sistemi REFRIGERATION (uno per le linee del liquido, uno per quelle del gas), la condensa in un sistema DRAINAGE. Le tratte ACR sono denominate per diametro esterno. La tabella delle linee frigorifere è il set di proprietà CadCraft_HvacLineSets sul progetto.

Vedi anche [Apparecchiature MEP con bocche](topic:mep-equipment), [Collega tubi e canali alle apparecchiature](topic:mep-connections) e [Tubi e canali](topic:pipes-and-ducts).
