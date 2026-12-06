---
title: Etiquetar elementos e fazer tabelas por etiqueta
summary: Defina as suas próprias etiquetas (um nome, um tipo, os valores permitidos, quais classes), etiquete muitos elementos de uma vez, e faça tabelas cujas colunas, filtros e agrupamentos leiam as etiquetas. As etiquetas são guardadas no IFC.
keywords: etiquetas, etiqueta, etiquetagem, propriedades próprias, parâmetros, parâmetros compartilhados, conjunto de propriedades, pset, tabela, filtro, agrupar por, acabamento, resistência ao fogo, edição em lote, csv
from: 42520a94
---

## O que você vai fazer

Uma etiqueta é uma propriedade sua, como *Acabamento* ou *Resistência ao fogo*. Você a define uma vez para o projeto, a atribui a muitos elementos de uma vez, e toda tabela do BimCraft pode lê-la: a tabela de etiquetas aqui, {{ui:Quantidades}}, Localizar, Cor por propriedade e [Documentos a partir do modelo](topic:documents-from-the-model).

## Passos

1. Abra um modelo IFC, ou comece uma nova edificação.
2. No painel à esquerda, em {{ui:Quantidades}}, abra {{ui:Etiquetas}}.
3. Clique em {{ui:Adicionar uma etiqueta}}. Dê-lhe um nome, escolha o seu tipo e, se quiser, liste os valores permitidos (separados por vírgulas) e as classes para as quais ela serve (`IfcDoor`, `IfcWall` …). Clique em {{ui:Adicionar a etiqueta}}.
4. Selecione os elementos no modelo (Localizar ajuda: escolha todas as portas de uma vez).
5. Em {{ui:Etiquetar a seleção}}, escolha ou digite um valor para cada etiqueta que você quer definir, deixe as outras como estão, e clique em {{ui:Aplicar a … elementos selecionados}}.
6. Em {{ui:Tabela de etiquetas}}, marque as colunas, acrescente filtros, escolha {{ui:Agrupar por}} e depois {{ui:Baixar CSV}}.

## O que você deve ver

- Uma etapa na lista de alterações para cada definição salva e cada etiquetagem; {{ui:Desfazer}} a desfaz.
- Elementos de uma classe para a qual uma etiqueta não serve ficam de fora dessa etiqueta, e a linha de status diz quantos são.
- A tabela de etiquetas lista uma linha por elemento, agrupada pelo campo que você escolheu; clique na primeira célula de uma linha para escolher esse elemento.
- {{ui:Quantidades}} lista as etiquetas sob `CadCraft_Tags`, de modo que você pode totalizar áreas ou contagens por etiqueta ali.

## Tipos

Os tipos são a mesma lista dos parâmetros de família: Comprimento (milímetros), Ângulo (graus), Número, Número inteiro, Sim / Não, Caneta (1–16), Texto, Material e Preenchimento. Um valor que não cabe no seu tipo, ou que não é um dos valores permitidos, é recusado com uma mensagem, e nada muda.

## Bom saber

- Tudo é IFC comum, de modo que outros programas leem os valores: as definições ficam em um conjunto de propriedades `CadCraft_TagDefs` no projeto, e os valores em um conjunto de propriedades `CadCraft_Tags` em cada elemento (uma propriedade por etiqueta). Os comprimentos são gravados na unidade de comprimento do arquivo.
- `IfcWall` nas classes de uma etiqueta também inclui paredes de caso padrão e paredes com elementos.
- Renomear uma etiqueta renomeia os seus valores em todos os elementos na mesma etapa. Remover uma etiqueta remove apenas a sua definição: os valores já definidos permanecem nos elementos como propriedades comuns. Limpe-os antes (escolha {{ui:Limpar}}) para retirá-los.
- Etiquetas no aplicativo de desenho CadCraft (atributos de bloco) ainda não estão construídas.
- A linha de cabeçalho de uma tabela pode trazer campos do projeto, como o número do trabalho (tópico de ajuda: Informações do projeto, com campos e grupos próprios).
