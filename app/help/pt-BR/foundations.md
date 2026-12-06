---
title: Fundações sob as paredes
summary: Coloque uma laje sobre o terreno, paredes de fundação com laje, um vão de ventilação ou um porão sob a edificação com um clique; as sapatas são dimensionadas a partir das paredes e do número de pavimentos, e a fundação acompanha quando as paredes se movem.
keywords: fundação, sapata, laje sobre o terreno, borda engrossada, laje monolítica, parede de fundação, vão de ventilação, porão, parede de porão, geada, concreto, largura de sapata
from: c23c837a
---

## O que você vai fazer

Dê à edificação uma fundação que combine com as suas paredes. O BimCraft segue o lado externo das paredes, dimensiona as sapatas a partir do tipo de parede e de quantos pavimentos se apoiam nelas, e refaz a fundação sempre que as paredes mudam.

## Coloque uma fundação

1. No nível cujas paredes se apoiam nela (geralmente o primeiro), abra {{ui:Build}} e escolha {{ui:Fundação}}.
2. Escolha o tipo:
   - **Laje sobre o terreno**: uma laje de concreto de 4" cujo topo é o piso, com uma borda engrossada sob as paredes.
   - **Paredes de fundação e laje**: paredes de fundação até o piso, sobre sapatas, com uma laje dentro delas.
   - **Vão de ventilação**: paredes de fundação que param sob a estrutura do piso, sobre sapatas, sem laje.
   - **Porão**: paredes de fundação de altura total sobre sapatas, com uma laje de porão, sob a estrutura do piso.
3. Aponte dentro da edificação: as sapatas aparecem tracejadas com o seu tamanho. Clique.

Clicar em uma edificação que já tem uma fundação a escolhe, para que você a altere em vez de adicionar uma segunda.

## Altere-a

Escolha a fundação (clique dentro da edificação com {{ui:Fundação}}, ou clique em qualquer uma das suas partes na vista 3D ou na árvore do modelo) e altere-a em **{{ui:Propriedades}}**: o tipo, a largura e a profundidade da sapata, a que profundidade fica a face inferior da sapata, a espessura da parede, a que altura abaixo do piso as paredes param, a altura do porão e a espessura da laje. Cada alteração é um passo de desfazer.

Os tamanhos marcados **auto** vêm das paredes: sapatas de 12", 15" ou 23" de largura para um, dois ou três pavimentos, sobre laje ou paredes de fundação; 18", 22" ou 27" sobre um vão de ventilação ou porão; e 4" a mais sob paredes de alvenaria ou concreto. Digite um tamanho para definir o seu; digite `0` para voltar ao automático.

:::warning
Os tamanhos automáticos são padrões identificados para casas típicas de light-frame, não engenharia. Um projetista ou engenheiro verifica sapatas, profundidades e paredes quanto ao solo, à profundidade de geada e às cargas.
:::

## O que é salvo

Uma fundação é salva como um conjunto de elementos IFC ("Foundation") feito de uma sapata (ou da borda engrossada de uma laje), uma parede de fundação e uma laje, conforme o seu tipo exigir, todos de concreto, cada um com as suas quantidades: comprimentos, larguras, alturas, áreas e volumes, prontos para quantitativos.

## Bom saber

- Mover, acrescentar ou excluir paredes refaz a fundação sob elas; desenhar paredes no nível acima faz as sapatas abaixo se alargarem para o pavimento extra.
- {{key:Delete}} remove uma fundação escolhida com todas as suas partes.
- Com o terreno do local no modelo (veja [O terreno do local, a plataforma da edificação e a pavimentação](topic:terrain)), as paredes de fundação e as sapatas do vão de ventilação descem com ele em degraus de 8".
- Sapatas sob paredes internas ainda não são feitas.
- Blocos sob pilares, blocos de estacas e estacas são posicionados com {{ui:Build}} › {{ui:Sapata}}; a sapata corrida aqui para onde um bloco assume, e o seu topo pode ser definido (veja [Sapatas isoladas, blocos de estacas e estacas](topic:footings-and-piles)).
- A sapata corrida tem um tipo (IfcFootingType, STRIP_FOOTING) e Pset_FootingCommon, então pode ser filtrada e tabelada.
