---
title: Etiquetas de ambientes e áreas
summary: Coloque uma etiqueta com o número, o nome e a área em um ambiente ou em uma área. A etiqueta acompanha o seu elemento e é dimensionada pela sua altura no papel.
keywords: etiqueta, etiqueta de ambiente, etiqueta de área, etiquetar ambiente, etiquetar área, etiquetar tudo, etiquetar todos os não etiquetados, rótulo, altura do texto, altura no papel, anotação
from: a67747ba
---

## O que você vai fazer

Etiquete ambientes e áreas um a um ou todos de uma vez, e mova uma etiqueta para onde ela se lê bem.

## Onde estão as ferramentas

- Layouts de faixa: {{ui:Arquitetura}} › **Ambiente e área** › {{ui:Etiquetar ambiente}} e {{ui:Etiquetar área}}.
- Layout clássico: a barra Desenhar › menu {{ui:Ambientes}}.
- Um ambiente ou área escolhido: Propriedades › {{ui:Adicionar uma etiqueta}}.

## Passos

1. Escolha {{ui:Etiquetar ambiente}} e clique em um ambiente, onde a etiqueta deve ficar.
2. Ou pressione {{ui:Etiquetar todos os não etiquetados}} na linha: cada ambiente deste nível que não tem etiqueta recebe uma, no seu meio. É um único passo de desfazer.
3. Para mover uma etiqueta, escolha-a com Selecionar e arraste-a. Propriedades tem {{ui:Devolver ao centro}}.
4. {{ui:Etiquetar área}} funciona do mesmo jeito para áreas.

## O que a etiqueta faz

- Diz o número, o nome e a área, nas suas unidades de exibição.
- Acompanha o seu ambiente: renomeie o ambiente, mova uma parede, e as palavras e o lugar da etiqueta mudam no mesmo passo.
- Seu tamanho é definido no papel: {{ui:Altura do texto no papel}} é em milímetros (2.5 para começar). Em uma escala de vista de 1:50, uma etiqueta de 2.5 mm tem 125 mm de altura no modelo; em 1:100, 250 mm.
- Um ambiente com etiqueta mostra a etiqueta em vez do seu rótulo simples.
- Quando o seu ambiente ou área deixa de existir, a etiqueta vai com ele. Desfazer traz os dois de volta.

## Em um modelo de outro programa

Quando você abre um arquivo IFC em vez de desenhar o modelo, os seus ambientes são os espaços próprios do arquivo. {{ui:Etiquetar ambiente}} e {{ui:Etiquetar todos os não etiquetados}} também os etiquetam: clique dentro de um espaço na planta. O contorno do espaço é tirado da sua forma, a etiqueta fica no seu meio, e a área é a área líquida de piso que o arquivo informa, quando informa uma, senão a área desse contorno. {{ui:Ambiente}} escolhe um espaço assim e mostra a sua área e perímetro; o seu nome e número permanecem como o arquivo os tem.

## No IFC

Uma etiqueta é um IfcAnnotation (ObjectType ROOMTAG ou AREATAG) com o seu texto como literal de texto, e o GlobalId do que ela nomeia. O texto no arquivo dá a área em metros quadrados.

## Não implementado

- Formas de etiqueta próprias, e uma linha de chamada.
- Etiquetas em portas, janelas e paredes são uma ferramenta à parte (veja os estilos de etiqueta das folhas).

Veja também [Ambientes e separadores de ambiente](topic:rooms-and-separators).
