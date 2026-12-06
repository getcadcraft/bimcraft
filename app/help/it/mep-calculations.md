---
title: Dimensiona tubi e canali, verifica il riempimento dei cavi e l'illuminazione
summary: Verifica i dimensionamenti di tubi di alimentazione e canali con la perdita di carico, instrada i cavi attraverso canali portacavi e tubazioni e vedine il riempimento, e calcola l'illuminamento nei locali da file IES o EULUMDAT. I valori predefiniti sono etichettati; digita i valori del codice in vigore.
keywords: dimensionamento, dimensionamento dei tubi, dimensionamento dei canali, perdita di carico, unità di apparecchio, domanda, hunter, hazen-williams, velocità, attrito, attrito uguale, pressione del ventilatore, serranda, percorso critico, canale portacavi, tubazione, riempimento, abaco dei cavi, ies, ldt, eulumdat, fotometria, illuminamento, lux, uniformità, calcolo dell'illuminazione, densità di potenza, mep, calcoli, problemi
from: e0caeb28
---

## Cosa farai

Disegna tubi, canali, canali portacavi e tubazioni come al solito, poi apri il riquadro **Calculations**. Ogni scheda legge il modello, mostra una tabella e elenca ciò che non va come Problems nel pannello ⚠. Quando una dimensione risolverebbe un Problem, **Apply sizes** modifica le tratte in un unico passo di annullamento.

Sono strumenti di supporto al disegno. Ogni valore predefinito è etichettato a schermo, e nessuno è una tabella di codice: digita i numeri della norma a cui progetti, e fai verificare il risultato dall'ingegnere che ne risponde.

## Tubi

1. Scegli il tasto del **system** (acqua fredda è `cw`, acqua calda `hw`).
2. Imposta la velocità massima e, se vuoi verificare la pressione, la pressione alla fonte e la pressione minima che un apparecchio richiede.
3. Scegli la **demand curve** (unità di apparecchio verso portata):
   - **Hunter 1940, curve 1 (flush valves)**: i valori pubblicati da Roy B. Hunter, dal rapporto BMS65 (1940, Tabella 9) del National Bureau of Standards degli Stati Uniti, di pubblico dominio. Dove predominano le cassette di scarico dà un po' più della sua curva per cassette: sta dal lato della sicurezza.
   - **The table of your code**: digita o incolla la tabella della domanda del codice idraulico in vigore, una riga di unità di apparecchio e portata alla volta (per esempio `10, 14.6`), in galloni statunitensi al minuto o litri al secondo. Le tabelle dei codici non sono integrate, perché i loro editori non consentono di copiarle.
   - **Example curve**: una curva inventata per provare lo strumento. Non dimensionare tubi reali con essa.
4. Clicca su {{ui:Check}}.

Ogni tubo porta la domanda delle unità di apparecchio che stanno a valle, letta dalla curva scelta; il risultato indica la curva usata. L'attrito è di Hazen–Williams, i raccordi sono coefficienti di perdita, e un dislivello costa 9,8 kPa per metro. Le unità di un apparecchio derivano dal suo tipo, oppure dal numero che imposti con lo strumento per assistenti `loads_set`.

## Canali

Imposta il sistema, la perdita unitaria per attrito (attrito uguale) oppure una velocità, e qualunque perdita di batteria, filtro o silenziatore. I terminali prendono la loro portata dal diffusore o dalla griglia: digitata in {{ui:Route ducts}} (viene mantenuta su ogni terminale) oppure impostata con `loads_set`. In un sistema di mandata l'aria parte dall'uscita del ventilatore o dell'unità di trattamento; in un sistema di **ripresa, espulsione o aria esterna** va nell'altro senso, quindi il controllo parte dall'ingresso del ventilatore o dell'unità di trattamento e le griglie sono i terminali. Trova da sé quella bocca e dice quale ha usato. Le note sotto il risultato dicono, a parole, qualunque cosa abbia dovuto ipotizzare o tralasciare, come una griglia senza portata. La tabella mostra velocità e attrito per ogni pezzo, la **fan pressure** sul percorso critico, e la pressione che la serranda di ciascun altro terminale deve assorbire. I coefficienti di perdita dei raccordi sono arrotondati valori predefiniti, non una banca dati di raccordi.

## Canali portacavi e tubazioni

Disegnali con lo strumento Duct: i sistemi **Cable tray** e **Conduit** sono salvati come portacavi, quindi gli altri programmi li leggono come canali portacavi e tubazioni. Nella scheda Cables incolla l'elenco dei cavi (etichetta, diametro esterno in mm, numero, da, a). `from` e `to` sono l'etichetta di un apparecchio oppure un punto `x,y,z` in millimetri. I cavi seguono il percorso continuo più breve attraverso canali e tubazioni; ogni tratta mostra il suo riempimento rispetto ai limiti che digiti, e l'abaco viene salvato come CSV con una lunghezza che include una percentuale di abbondanza e gli estremi.

## Illuminazione

Dai a ogni apparecchio il suo file IES (LM-63) o EULUMDAT con lo strumento per assistenti `photometry_set`. Digita i valori obiettivo, il passo della griglia e l'altezza del piano di lavoro. Il risultato è solo l'illuminamento **diretto**: nessuna riflessione tra le superfici e nessuna ombra, quindi in un locale è un limite inferiore.

## Sprinkler antincendio

Gli **Sprinkler antincendio** sono un add-on con una scheda propria; vedi il suo aiuto.
