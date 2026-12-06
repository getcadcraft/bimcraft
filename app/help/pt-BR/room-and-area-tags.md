---
title: Etiquetas de ambientes e de áreas
summary: Coloque uma etiqueta com o número, o nome e a área em um ambiente ou em uma área. A etiqueta acompanha o ambiente e é dimensionada pela sua altura no papel.
keywords: etiqueta, etiqueta de ambiente, etiqueta de área, etiquetar ambiente, etiquetar área, etiquetar tudo, rótulo, altura do texto, altura no papel, anotação
from: 83b52b07
---

## O que você vai fazer

Etiquete ambientes e áreas um a um ou todos de uma vez, e mova uma etiqueta para um lugar onde ela seja bem lida.

## Onde estão as ferramentas

- Layouts de faixa: {{ui:Arquitetura}} › **Ambiente e área** › {{ui:Etiquetar ambiente}} e {{ui:Etiquetar área}}.
- Layout clássico: a barra Desenhar › menu {{ui:Ambientes}}.
- Um ambiente ou área selecionado: Propriedades › {{ui:Adicionar uma etiqueta}}.

## Passos

1. Escolha {{ui:Etiquetar ambiente}} e clique em um ambiente, onde a etiqueta deve ficar.
2. Ou pressione {{ui:Etiquetar todos os não etiquetados}} na linha: cada ambiente deste nível que não tem etiqueta recebe uma, no meio dele. É uma etapa de desfazer.
3. Para mover uma etiqueta, selecione-a com Selecionar e arraste-a. Propriedades tem {{ui:Devolver ao centro}}.
4. {{ui:Etiquetar área}} funciona do mesmo jeito para áreas.

## O que uma etiqueta faz

- Diz o número, o nome e a área, nas suas unidades de exibição.
- Acompanha o seu ambiente: renomeie o ambiente, mova uma parede, e as palavras e o lugar da etiqueta mudam na mesma etapa.
- É dimensionada no papel: {{ui:Altura do texto no papel}} está em milímetros (2.5 para começar). Em escala 1:50 uma etiqueta de 2.5 mm tem 125 mm de altura no modelo; em 1:100, 250 mm.
- Um ambiente com etiqueta mostra a etiqueta em vez do seu rótulo simples.
- Quando o seu ambiente ou área deixa de existir, a etiqueta sai junto. Desfazer traz as duas de volta.

## Em um modelo de outro programa

Quando você abre um arquivo IFC em vez de desenhar o modelo, os seus ambientes são os espaços do próprio arquivo. {{ui:Etiquetar ambiente}} e {{ui:Etiquetar todos os não etiquetados}} os etiquetam também: clique dentro de um espaço na planta. O contorno do espaço é tomado da sua forma, a etiqueta fica no seu meio, e a área é a área líquida de piso do próprio arquivo quando ele a informa, senão a área desse contorno. {{ui:Ambiente}} seleciona um desses espaços e mostra a sua área e perímetro; o seu nome e número permanecem como o arquivo os tem.

## No IFC

Uma etiqueta é um IfcAnnotation (ObjectType ROOMTAG ou AREATAG) com o seu texto como um literal de texto, e o GlobalId do que ela nomeia. O texto no arquivo dá a área em metros quadrados.

## Ainda não implementado

- Formas de etiqueta desenhadas por você, e uma linha de chamada. As formas de etiqueta de portas e janelas estão construídas: caixa, círculo, hexágono ou pílula, com uma segunda linha (veja [Portas e janelas](topic:doors-and-windows)). As formas de etiqueta de ambientes e áreas permanecem como estão.
- Etiquetas em paredes são uma ferramenta separada (veja os estilos de etiqueta das pranchas).

Veja também [Divisórias de ambientes e separadores de ambientes](topic:rooms-and-separators).
