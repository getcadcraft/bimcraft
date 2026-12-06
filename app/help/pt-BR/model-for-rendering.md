---
title: Enviar o modelo a um programa de renderização
summary: Salve o que a vista 3D mostra como um modelo glTF (.glb) com os seus materiais, texturas e luminárias, para programas de renderização e visualização que leem glTF.
keywords: glb, gltf, formato de transmissão glTF, exportar, renderização, renderizar, visualização, tempo real, archviz, materiais, texturas, luminárias, luzes, ativo, ativo personalizado
from: a67c89b7
---

{{ui:Para renderização}} na barra de ferramentas salva o que a vista 3D mostra como um único arquivo **.glb** (glTF 2.0, o formato aberto do Khronos Group). Programas de renderização que leem glTF o abrem com os materiais e as luminárias do modelo; o Twinmotion lista glTF e GLB entre os arquivos de geometria que importa e mantém as suas luzes (documentação da Epic, "Importing geometry in Twinmotion"): use {{ui:Para renderização}} e importe o .glb ali. Nada é enviado: o arquivo é feito neste computador.

## Salve

1. Abra o modelo IFC e configure a vista 3D: oculte os pavimentos, elementos ou modelos vinculados que não quer, e [pinte os materiais](topic:paint-materials) que quer ver.
2. Clique em {{ui:Para renderização}} (ou digite `GLB`).
3. O arquivo é baixado como "<nome do modelo>.glb". A barra de status diz quantos triângulos, materiais e luminárias ele contém.

## O que o arquivo carrega

- **Geometria** de cada elemento que a vista 3D mostra, em metros, com Y para cima (os próprios eixos do glTF). Um objeto por pavimento e material, chamado "Nível 1 — Tijolo, vermelho", para que você escolha um material no programa de renderização e o troque pelo seu.
- **Materiais:** cada cor com o aspecto que você escolheu para ela em [Renderizar](topic:render) (fosco, cetim, brilhante, metal, vidro…), e cada material de biblioteca pintado com a sua cor, rugosidade e **textura** (a sua imagem vai no arquivo, escalada para o seu tamanho real: um tijolo tem o tamanho de um tijolo). O vidro é transparente.
- **Luminárias:** cada luminária ligada em Renderizar › Luzes, como uma luz pontual ou de spot, com o seu brilho (lúmens convertidos em candela), cor e ângulo do feixe.
- **Onde fica o sítio:** a latitude e a longitude do sítio são escritas no arquivo para referência. Programas de renderização têm o seu próprio sol: digite ali o lugar.

## O que deixa de fora

- O corte de seção (os elementos inteiros entram) e os elementos mostrados transparentes (são deixados de fora).
- Objetos elemento por elemento (um objeto por pavimento e material em vez disso), propriedades IFC, mapas de relevo, vistas salvas e percursos gravados.
- Arestas e o fundo.

## Enscape e outros renderizadores de plug-in

O Enscape roda dentro de outro programa de projeto e não tem um arquivo para abrir um projeto inteiro. Duas formas:

- Abra o **IFC** do modelo (Arquivo › Salvar) no programa em que o Enscape roda; a maioria deles lê IFC. As cores vêm junto; os materiais de biblioteca vêm como as suas cores.
- Traga uma **parte pequena** (mobiliário, uma peça fixa) como um ativo personalizado: isole-a primeiro, depois clique em {{ui:Para Enscape (.gltf)}}. A biblioteca de ativos personalizados do Enscape lista arquivos .gltf, .obj e .fbx, não .glb, de modo que este botão salva a mesma cena como um **.gltf** autocontido (os dados binários e as imagens ficam dentro do arquivo; não há mais nada para copiar junto com ele). O Enscape recomenda ativos pequenos (abaixo de cerca de 20 000 triângulos).

:::note
No CadCraft Studio o mesmo arquivo glTF (e um arquivo USD) também pode ser salvo a partir de {{ui:Renderizar}} › Motor › **Arquivo glTF** / **Arquivo USD**, ou aberto diretamente em um programa neste computador: veja [Abrir a cena em outro programa](topic:render-open-in). Um plug-in ou um vínculo ao vivo para o Enscape ou o Twinmotion não está construído. O BimCraft também grava FBX ({{ui:FBX}} na barra de ferramentas: veja [Exportar o modelo como FBX](topic:fbx)); arquivos Datasmith não são gravados.
:::
