---
title: Envie um elemento para o PartCraft ou o ModelCraft e traga-o de volta
summary: Escolha um apoio, suporte, guarda-corpo ou peça de equipamento, projete-o no PartCraft ou no ModelCraft com a edificação em volta e aceite a nova forma de volta no modelo.
keywords: partcraft, modelcraft, peça, extrusão, sólido, csg, enviar, vínculo, elemento, apoio, suporte, guarda-corpo, equipamento, projeto, ida e volta, aceitar, alterado, vínculos de peça
from: 2c329bbe
---

## O que você vai fazer

Projete um elemento da edificação em outro aplicativo: envie-o para o PartCraft (cortar, adicionar, furar, redimensionar) ou para o ModelCraft (empurrar, puxar, desenhar sobre ele), altere-o ali e traga a nova forma de volta ao modelo.

## Passos

1. Escolha um elemento no modelo: um elemento genérico, um equipamento, um pilar, uma viga, um guarda-corpo ou um móvel.
2. Escolha {{ui:Links de peça}} na barra de ferramentas e depois {{ui:Enviar para o PartCraft}} ou {{ui:Enviar para o ModelCraft}}. O aplicativo abre em uma nova aba com o elemento nele (uma peça no PartCraft, um grupo no ModelCraft). Os elementos a até 3 m são desenhados em cinza ao lado, para que você possa projetar no lugar. Eles não podem ser alterados ali.
3. Altere-o ali e depois escolha {{ui:Arquivo}} › {{ui:Exportar}} › {{ui:Salvar de volta no BimCraft}} nesse aplicativo. Você pode salvar de volta quantas vezes quiser.
4. De volta ao BimCraft, o botão {{ui:Links de peça}} mostra uma contagem, e o cartão lista o elemento como {{ui:Alterado no PartCraft}} (ou {{ui:Alterado no ModelCraft}}), com a mudança de tamanho e de volume descrita em palavras.
5. Escolha {{ui:Exibir}} para olhar e depois {{ui:Aceitar}} para dar ao elemento a nova forma, ou {{ui:Manter o meu}} para deixá-lo como estava.

## O que você deve ver

- Aceitar é um único passo de desfazer. O elemento mantém o seu lugar, o seu GlobalId, o seu tipo, o seu material e as suas propriedades. Só o seu corpo é substituído.
- O elemento ganha um conjunto de propriedades {{ui:CadCraft_PartLink}} com o vínculo, a sua situação e a revisão.
- {{ui:Enviar novamente}} abre o mesmo elemento mais uma vez, no mesmo vínculo, no aplicativo de onde ele voltou por último.

## Bom saber

- Paredes, pisos, telhados, portas, janelas, escadas, rampas e espaços são desenhados pelas ferramentas de construção a partir de um contorno e refeitos após cada alteração. Um corpo vindo de outro aplicativo seria sobrescrito, então esses são recusados com um motivo.
- A forma volta como sólidos próprios do IFC quando ela é um deles. Uma peça feita no PartCraft a partir de um elemento reto, com extrusões e furos, volta como uma extrusão com cada recurso acrescentado ou cortado ({{ui:CSG}}). Uma forma que é um único prisma reto, vindo de qualquer um dos aplicativos, volta como uma extrusão ({{ui:SweptSolid}}). Qualquer outra coisa (concordâncias, formas curvas ou esculpidas) volta como uma malha (uma tesselação IFC). A linha de status após {{ui:Aceitar}} diz qual foi.
- O BimCraft verifica se os sólidos formam a forma que foi enviada (volume e tamanho). Se não formarem, ele grava a malha e informa isso.
- Concordâncias, padrões e o restante do histórico da peça permanecem no PartCraft.
- Se o elemento mudou no modelo depois de você tê-lo enviado, o cartão informa isso antes de você aceitar: aceitar substitui essas alterações.
- Nada é enviado a lugar nenhum. Os dois aplicativos são páginas de um mesmo site e passam o elemento entre si neste navegador. Ambos precisam estar abertos no mesmo navegador.
- O elemento precisa fechar-se em um sólido no PartCraft. Um elemento cuja forma tem grandes vãos abertos é recusado ali, com o número de arestas abertas.
- Para aceitar, torne ativo o modelo que contém o elemento.
