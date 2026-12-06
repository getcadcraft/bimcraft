---
title: Inizia un nuovo edificio
summary: Crea un modello di edificio vuoto con i suoi livelli, disegna i suoi muri, posiziona elementi dalla libreria, e salvalo come IFC.
keywords: nuovo, nuovo edificio, vuoto, bianco, parti da zero, modello, livelli, piani, solai, crea, modello
from: ecf4f0b8
---

## Cosa farai

Inizi un modello di edificio dal nulla invece di aprirne uno. BimCraft crea un modello IFC vuoto con un progetto, un sito, l'edificio e i suoi livelli. Puoi posizionare sui livelli attrezzature e arredi dalla libreria e salvarlo come file IFC.

:::note
I muri si possono disegnare già ora: vedi [Disegna muri](topic:draw-walls). Porte, finestre, solai e tetti sono in fase di realizzazione.
:::

## Passi

1. Clicca su {{ui:New building}} sotto **Open a file or folder**, oppure nella pagina iniziale.
2. Digita il **Building name**.
3. Scegli quanti **Levels** ha (da 1 a 200).
4. Digita la **Level height**, da pavimento a pavimento: per esempio `10'-0"`, `10'6"` o `3000 mm`. Un numero semplice significa piedi negli Stati Uniti, millimetri altrove.
5. Scegli le **Units** in cui il nuovo file mostra le lunghezze (metriche o imperiali, tra le unità che offrono le tue Impostazioni). Cambiarle cambia anche l'altezza di piano, la carta e la scala con cui si parte, finché non digiti la tua altezza di piano. Una Default Policy per le unità fissa la scelta e lo indica. Il file viene comunque salvato in millimetri.
6. Ogni campo è già compilato, quindi puoi lasciarli tutti come sono. Sotto di essi la casella dice con che cosa si parte: le unità, il **Wall type** che lo strumento Muro disegna per primo (scegline un altro dall'elenco se preferisci) e la prima tavola.
7. Clicca {{ui:Create}}. I livelli vengono impilati a partire da 0, ciascuno un'altezza di piano sopra il precedente, e si chiamano Level 1, Level 2 e così via. Compaiono nell'albero del modello, e la pianta del Level 1 si apre accanto alla vista 3D con {{ui:Draw}} attivo.
8. Disegna i muri: clicca {{ui:Wall}} e due punti. Vedi [Disegna muri](topic:draw-walls). Rinomina i livelli o cambia le loro altezze nel pannello **Levels**.
9. Posiziona gli elementi: vedi [Posiziona attrezzature e arredi dalla libreria](topic:place-from-library). La barra di posizionamento elenca ogni livello.
10. Clicca {{ui:Save as IFC}}. Il file prende il nome dell'edificio, per esempio `Smith's house.ifc`.

## Un secondo edificio nello stesso modello

Con un modello già aperto, {{ui:New building}} chiede prima **Where it goes**: **Add to this model** (predefinito) oppure **Start a new file**.

- **Add to this model** crea un altro edificio sotto lo stesso sito, con i propri livelli, e nulla di ciò che è aperto viene sostituito. Un livello il cui nome è già usato riceve dietro il nome dell'edificio ("Level 1 (Barn)"), perché il pannello Levels elenca ogni livello del modello in base all'altezza. I livelli non sono condivisi tra edifici: in IFC un livello appartiene a un solo edificio, e una pianta di "Level 1" non deve mostrare i muri di due edifici sotto lo stesso nome.
- **Start point**: dove si trova l'origine propria del nuovo edificio sul sito. Parte a est di tutto ciò che è già disegnato, con uno spazio libero (6 m, nostra cifra di partenza, non tratta da una norma); digita un altro est e nord per metterlo altrove. BimCraft rifiuta solo un punto di partenza che si trova dentro il contorno di un altro edificio (il contorno è il contorno convesso di ciò che il modello disegna di quell'edificio, quindi un punto nel rientro di un edificio a L conta come dentro). Stare vicino, o toccare, è una tua scelta. Un edificio che non disegna ancora nulla non ha contorno.
- Il nome dell'edificio deve essere diverso dai nomi degli altri edifici.
- **Undo** rimuove l'edificio aggiunto e i suoi livelli in un solo passo.
- **Start a new file** chiude il modello aperto per uno vuoto. Se il modello aperto ha modifiche non salvate, ti viene chiesto prima di quelle, e solo allora.

Anche un metodo di edificio (il **Concrete shell dome** del generatore Dome) funziona con questo: la sua cupola viene posta sul livello più basso del nuovo edificio nel punto di partenza, e il primo edificio e la sua cupola restano come erano. Una cupola che starebbe dentro un altro edificio non viene posta, e la riga di stato indica quale.

## Metodi di edificio da add-on

Senza nulla di aggiunto, {{ui:New building}} crea l'edificio convenzionale descritto sopra. Un add-on può offrire un altro **Building method** nella stessa finestra, mostrato come una fila di schede sopra i livelli: **Conventional building** e una scheda per ogni metodo che l'add-on fornisce, con il suo nome e la sua provenienza. Per esempio, con il generatore Dome attivo, **Concrete shell dome** crea l'edificio con il suo primo livello, apre il generatore Dome con alcune domande (pianta, dimensioni, muro di sottofondazione, solai) e pone la cupola; i suoi solai diventano gli altri livelli dell'edificio. Un metodo nasconde le caselle Levels e Level height, perché crea lui stesso i livelli, e la riga dei modelli. Scegli di nuovo **Conventional building** per riaverle. Se nessun add-on offre un metodo, la riga non compare e la finestra è esattamente come prima. Per gli autori di add-on: vedi `api.wizard.provide` in [Scrivi un add-on per BimCraft](topic:addon-api).

## Buono a sapersi

- Il modello viene salvato in millimetri, come IFC4. Altri programmi BIM lo aprono.
- Un nuovo edificio ha una tavola, **A-101**, che contiene la pianta del livello più basso: A3 a 1:100 quando lavori in unità metriche, Tabloid a 1/8" = 1'-0" altrimenti. È vuota finché non c'è il primo muro, poi mostra la pianta man mano che disegni. Aprila sotto **Sheets** nel browser di progetto per cambiarne carta, scala o cartiglio, aggiungere viste o eliminarla. Un edificio avviato da un modello porta invece le tavole del modello.
- Per cambiare ciò con cui ogni nuovo edificio parte (il tipo di muro per i progetti metrici, i livelli, la prima tavola, lo strumento attivo dopo Create), vedi [Default Policies](topic:default-policies).
- Non c'è nulla da impostare prima del primo muro. Il tipo di muro, le altezze di piano, le unità e la tavola possono essere cambiati in seguito.
- **Storeys** nel pannello a sinistra elenca solo i livelli che hanno qualcosa sopra; l'albero del modello li elenca tutti.
- Finché non salvi, il nuovo edificio conta come lavoro non salvato. BimCraft chiede prima che tu apra un altro file o esca, e conserva una copia in questo browser nel caso la scheda si chiuda.
