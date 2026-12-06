---
title: Das Modell an ein Renderprogramm senden
summary: Was die 3D-Ansicht zeigt, als glTF-Modell (.glb) mit seinen Materialien, Texturen und Lampen speichern, für Render- und Visualisierungsprogramme, die glTF lesen.
keywords: glb, gltf, glTF-Übertragungsformat, exportieren, Rendern, Render, Visualisierung, Echtzeit, Archviz, Materialien, Texturen, Lampen, Leuchten, Asset, eigenes Asset
from: a67c89b7
---

{{ui:Fürs Rendern}} in der Werkzeugleiste speichert, was die 3D-Ansicht zeigt, als eine **.glb**-Datei (glTF 2.0, das offene Format der Khronos Group). Renderprogramme, die glTF lesen, öffnen sie mit den Materialien und Lampen des Modells; Twinmotion listet glTF und GLB unter den Geometriedateien, die es importiert, und behält ihre Lichter (Epics Dokumentation „Importing geometry in Twinmotion“): Verwenden Sie {{ui:Fürs Rendern}} und importieren Sie dort die .glb. Nichts wird hochgeladen: Die Datei wird auf diesem Computer erstellt.

## Speichern

1. Öffnen Sie das IFC-Modell und richten Sie die 3D-Ansicht ein: Blenden Sie die Geschosse, Elemente oder verknüpften Modelle aus, die Sie nicht wollen, und [malen Sie die Materialien](topic:paint-materials), die Sie sehen möchten.
2. Klicken Sie auf {{ui:Fürs Rendern}} (oder tippen Sie `GLB`).
3. Die Datei wird als „<Modellname>.glb“ heruntergeladen. Die Statusleiste sagt, wie viele Dreiecke, Materialien und Lampen sie enthält.

## Was die Datei enthält

- **Geometrie** jedes Elements, das die 3D-Ansicht zeigt, in Metern, mit Y nach oben (die eigenen Achsen von glTF). Ein Objekt je Geschoss und Material, benannt „Geschoss 1 — Ziegel, rot“, sodass Sie ein Material im Renderprogramm wählen und durch ein eigenes ersetzen können.
- **Materialien:** jede Farbe mit der Oberfläche, die Sie für sie in [Rendern](topic:render) gewählt haben (matt, seidenmatt, glänzend, Metall, Glas …), und jedes gemalte Bibliotheksmaterial mit seiner Farbe, Rauheit und **Textur** (sein Bild ist in der Datei, auf seine wirkliche Größe skaliert: ein Ziegel ist eine Ziegelgröße). Glas ist durchsichtig.
- **Lampen:** jede Leuchte, die in Rendern › Lampen eingeschaltet ist, als Punkt- oder Strahlerlicht mit ihrer Helligkeit (Lumen in Candela umgerechnet), Farbe und Abstrahlwinkel.
- **Wo das Grundstück liegt:** Die Breiten- und Längengrade des Grundstücks sind zur Information in die Datei geschrieben. Renderprogramme haben ihre eigene Sonne: Geben Sie dort den Ort ein.

## Was weggelassen wird

- Der Schnitt (ganze Elemente werden übernommen) und Elemente, die transparent gezeigt werden (sie werden weggelassen).
- Objekte Element für Element (stattdessen ein Objekt je Geschoss und Material), IFC-Eigenschaften, Bump-Maps, gespeicherte Ansichten und aufgezeichnete Rundgänge.
- Kanten und Hintergrund.

## Enscape und andere Plug-in-Renderer

Enscape läuft innerhalb eines anderen Entwurfsprogramms und hat keine Datei, um ein ganzes Projekt zu öffnen. Zwei Wege:

- Öffnen Sie die **IFC** des Modells (Datei › Speichern) in dem Programm, in dem Enscape läuft; die meisten lesen IFC. Die Farben kommen mit; die Bibliotheksmaterialien kommen als ihre Farben.
- Bringen Sie ein **kleines Teil** (ein Möbelstück, eine Armatur) als eigenes Asset ein: Isolieren Sie es zuerst, dann klicken Sie auf {{ui:Für Enscape (.gltf)}}. Die Bibliothek der eigenen Assets von Enscape listet .gltf-, .obj- und .fbx-Dateien, nicht .glb, daher speichert diese Schaltfläche dieselbe Szene als eine in sich geschlossene **.gltf**-Datei (die Binärdaten und die Bilder liegen in der Datei; es gibt nichts anderes, das man mitkopieren müsste). Enscape empfiehlt kleine Assets (unter etwa 20.000 Dreiecken).

:::note
In CadCraft Studio kann dieselbe glTF-Datei (und eine USD-Datei) auch über {{ui:Rendern}} › Engine › **glTF-Datei** / **USD-Datei** gespeichert oder direkt in einem Programm auf diesem Computer geöffnet werden: siehe [Die Szene in einem anderen Programm öffnen](topic:render-open-in). Ein Plug-in oder eine Live-Verbindung für Enscape oder Twinmotion ist nicht umgesetzt. BimCraft schreibt auch FBX ({{ui:FBX}} in der Werkzeugleiste: siehe [Das Modell als FBX exportieren](topic:fbx)); Datasmith-Dateien werden nicht geschrieben.
:::
