---
title: Stile di lavoro, viste duplicate, penne su carta, Report as e modelli
summary: Scegli come si comporta BimCraft per il tuo modo di lavorare, duplica qualunque vista come copia propria o collegata, conserva le sostituzioni di penna nel file e stampa come visto o tramite una tabella di penne, riporta un elemento come un'altra classe IFC, e avvia i progetti dai tuoi modelli.
keywords: stile di lavoro, vista duplicata, duplica, copia vista, vista dipendente, vista collegata, copia propria, copia di vista, sostituzioni di penna, penne, spessori di linea, stampa come visto, tabella delle penne, stile di stampa, ctb, monocromatico, scala di grigi, riporta come, classe IFC, riclassifica, tipo predefinito, modello generico, soletta come strada, muro come pannello, tetto come rampa, modello di progetto, modello, nuovo da modello, salva come modello, standard dell'ufficio
from: 07c04d2b
---

## Cosa farai

Imposti BimCraft per il modo in cui lavori, duplichi le viste, le stampi come ti aspetti, conti gli elementi come ciò che sono davvero, e avvii ogni progetto dal modello del tuo ufficio.

## Scegli uno stile di lavoro

1. Apri {{ui:Settings}} e la scheda {{ui:BimCraft}}. Trova {{ui:Working style}}.
2. Scegli uno:
   - {{ui:Each view its own}} (la prima scelta): una vista duplicata copia le sue annotazioni e restano di quella vista; le tavole stampano come mostra lo schermo.
   - {{ui:Shared annotations and pen tables}}: le viste duplicate condividono le annotazioni; la stampa passa attraverso una tabella di penne.
3. Sotto la scelta ci sono le quattro cose che imposta. Cambiane una da sola; lo stile allora risulta {{ui:Custom}}.

Lo stile di lavoro è conservato in questo browser, come lo stile dell'interfaccia. Un modello lo porta ai nuovi modelli.

## Duplica una vista

1. Nel {{ui:Project browser}}, ogni pianta di piano, pianta del soffitto, ingrandimento, prospetto e sezione ha un pulsante {{ui:Duplicate}} (due fogli).
2. Dai un nome alla copia e scegli come si comporta:
   - {{ui:Own copy}}: il suo disegno, le quote, il ritaglio, gli elementi nascosti e le penne vengono copiati e restano suoi. Modificare una delle due viste non cambia mai l'altra, quindi una vista su una tavola emessa resta com'era emessa.
   - {{ui:Linked}}: mostra la stessa vista con un solo insieme di annotazioni e impostazioni.
3. La copia è elencata sotto {{ui:Duplicated views}}. Cliccaci per aprirla; la barra sopra la pianta dice che è una copia, con {{ui:Up}} per tornare alla sua vista.
4. Il suo pulsante a cursore apre le sue impostazioni: il nome, {{ui:View range}} (una copia propria ne ha uno suo), {{ui:Make own copy}} per una collegata, e {{ui:Delete}}.

Le copie di prospetti e sezioni vanno sulle tue tavole come le viste da cui provengono. Duplicare è un passo di annullamento, e le copie sono conservate nell'IFC accanto agli ingrandimenti.

## Penne conservate con la vista, e stampate come visto

1. Attiva {{ui:Draw}} e scegli {{ui:Pens}}.
2. {{ui:For}} ora elenca ogni categoria: muri, porte e finestre, solette, tetti, pilastri, scale, arredi e il resto, e disegno e quote.
3. {{ui:Apply}} conserva la penna nell'IFC con la vista mostrata: una pianta, una pianta del soffitto, un ingrandimento o una vista duplicata. Le penne create prima della 0.9 erano conservate nel browser; {{ui:Keep these in the file}} le sposta.
4. Le tavole e il PDF disegnano ogni penna come la mostra lo schermo.

Per stampare invece attraverso una tabella di penne, imposta {{ui:Print}} nella riga Pens su {{ui:Through a pen table}}, poi scegli una tabella (colore, monocromatico, scala di grigi) oppure {{ui:Edit pen table…}}: ogni colore ottiene il colore, lo spessore e il retino con cui si stampa. La tabella è il file di stile di stampa di CadCraft, quindi {{ui:Import…}} accetta una tabella fatta nell'app CadCraft e {{ui:Export}} ne restituisce una. Il modello conserva la sua scelta; senza scelta, decide lo stile di lavoro.

## Riporta un elemento come un'altra classe

Una soletta disegnata come strada, un muro usato come pannello, un tetto modellato come rampa: mantieni lo strumento con cui l'hai disegnato e riportalo come ciò che è.

1. Scegli l'elemento e apri {{ui:Properties}}. Apri {{ui:Report as}}.
2. Digita nella casella di ricerca per trovare una classe adatta alla forma, scegline una e il suo tipo predefinito. Per un tipo tuo, scegli USERDEFINED e dagli un nome.
3. {{ui:Apply}} (un passo di annullamento). {{ui:Clear}} lo riporta come disegnato.

Lo modifichi ancora con lo strumento con cui è stato disegnato. L'IFC salvato lo scrive come la classe riportata, quindi altri programmi, il computo di {{ui:Quantities}}, Find, Color by, le verifiche del modello e {{ui:Problems}} lo contano come tale. Gli abachi escludono dall'abaco dei muri un muro riportato come pannello, e {{ui:Elements by reported class}} elenca ciascuno. Funziona nei file IFC4 e IFC2X3; l'elenco offre solo le classi che la versione IFC del file prevede. Porte, finestre, scale, locali e livelli mantengono la loro classe.

## Salva un progetto come modello, e parti da esso

1. Con un progetto aperto, clicca {{ui:Save as template}} accanto a {{ui:Save}}.
2. Dagli un nome. Spunta {{ui:Also download the template file}} per condividerlo come file IFC, e {{ui:Start new models from it}} per farne il tuo predefinito.
3. Un modello conserva i livelli, i modelli di vista e le impostazioni di vista, le viste duplicate e gli ingrandimenti, il disegno, le penne e la tabella delle penne, le etichette, le famiglie e i tipi, le tavole, le dimensioni delle tavole, i cartigli e lo stile di lavoro. Muri, solai, porte e ogni altro elemento del modello sono esclusi.
4. Clicca {{ui:New building}} e scegli il modello sotto {{ui:Start from}}, oppure scegli {{ui:A template file…}} per uno che ti è stato inviato. Il nuovo progetto ottiene il proprio nome e la propria identità di progetto; tutto il resto è come lo ha il modello.

:::note
I modelli sono conservati in questo browser. I modelli condivisi di squadra tramite CadCraft Studio non sono ancora realizzati: invia invece il file del modello.
:::
