---
title: Posicionar uma elevação e abrir a sua vista
summary: Coloque um marcador de elevação na planta baixa, aponte-o para o lado que ele deve olhar, depois encontre o seu desenho no navegador de projeto, edite nele e coloque-o em uma prancha. Passos para os layouts de faixa e para o layout clássico.
keywords: elevação, vista de elevação, marcador de elevação, etiqueta de elevação, posicionar elevação, nova elevação, criar elevação, elevação externa, vista lateral, vista frontal, vista a partir de um ponto, onde está a minha elevação, abrir elevação, elevação em prancha, inverter elevação, renomear elevação, elevação norte, vistas lado a lado, planta e 3d lado a lado
from: 17e1f7ee
---

## O que você vai fazer

Faça uma elevação própria: um desenho do edifício visto a partir de um ponto que você escolhe, olhando para o lado que você escolhe. São dois cliques em uma planta baixa. O desenho é então listado com as outras elevações do edifício.

:::note
Os quatro lados já existem. Todo edifício tem as elevações Norte, Leste, Sul e Oeste em {{ui:Elevações}} no {{ui:Navegador de projeto}}, sem posicionar nada, e toda planta baixa mostra uma marca para cada uma fora do edifício (um círculo com a sua letra e um ponteiro cheio apontando para a face). Clique em uma marca para abrir essa elevação como uma vista. As marcas se afastam quando o edifício cresce. Posicione uma própria quando quiser uma vista de outro lugar: em esquadro com uma ala inclinada, de dentro de um pátio, ou de uma parede dentro de um ambiente.
:::

## Onde fica a ferramenta

- Layouts de faixa: {{ui:Vista}} › **Criar** › {{ui:Elevação}}.
- Layout clássico: ative {{ui:Desenhar}}. {{ui:Elevação}} e {{ui:Corte}} são botões na linha Desenhar, ao lado de {{ui:Forro}} e {{ui:Cobertura}}.
- Qualquer estilo de menu: o comando se chama Elevação; a paleta de comandos o encontra, e a linha de comando aceita ELEVATION.

## Passos

1. Escolha {{ui:Elevação}}. Uma elevação é posicionada em uma planta baixa, então se você estava na vista 3D o BimCraft mostra a planta do nível em que você estava. O ponteiro diz **Clique onde a elevação fica**.
2. Clique de onde a vista é tomada. Para uma elevação externa, clique fora do edifício, um pouco afastado da parede que você quer ver.
3. O ponteiro agora diz **Clique no sentido em que ela olha**. Mova-se em direção ao edifício: uma seta mostra o sentido, e a pequena linha atravessando o seu primeiro clique é a borda de onde a vista olha. Clique.
4. Um círculo com um número e um ponteiro aparece na planta. É o marcador de elevação. O primeiro é 1, o próximo 2.
5. Pressione Esc para terminar, ou continue e posicione outro.

Posicionar um marcador é uma etapa: {{key:Mod+Z}} o desfaz.

## Abra o desenho

A planta permanece diante de você depois do segundo clique. O desenho fica no {{ui:Navegador de projeto}}:

1. Clique no marcador na planta, ou abra {{ui:Elevações}}. A sua aparece depois dos quatro lados como **Elevação 1**.
2. Clique na sua linha (ou no botão de lápis {{ui:Editar nesta vista}}) para ver o desenho na área da planta e trabalhar nele: mover paredes, portas, janelas e níveis, acrescentar notas e cotas. Veja [Editar em elevações e cortes](topic:edit-in-elevations).
3. Uma linha de planta leva você de volta à planta. Para pôr a vista em uma prancha sua, veja [Vistas e pranchas](topic:views-and-sheets).

No layout clássico, o navegador de projeto fica no painel esquerdo enquanto {{ui:Desenhar}} está ativado. Nos layouts de faixa, ele é a guia {{ui:Navegador do projeto}} sob Propriedades.

## O que a vista mostra

- Tudo o que está na frente do marcador, até onde o edifício vai. Nada atrás dele.
- Os níveis, com os seus nomes e alturas.
- Se o marcador estiver dentro do edifício, o que ele estiver dentro é cortado ali, como um corte faria. Para uma elevação externa limpa, fique fora.

## Altere-o

Selecione o marcador na planta (mantenha Ctrl ou Shift pressionado e clique no seu círculo com {{ui:Selecionar}}; um clique simples abre a sua vista). Propriedades tem:

- {{ui:Rótulo}}: o seu número ou um nome próprio, com até 8 caracteres.
- {{ui:Inverter a vista}}: olhar no sentido oposto a partir do mesmo ponto.
- {{ui:Olhar até}}: até onde a vista alcança à frente do marcador. 0 mostra tudo.

Pressione Delete para remover o marcador e o seu desenho. Desfazer os recoloca.

:::tip
Para ver a planta e a vista 3D ao mesmo tempo enquanto trabalha, use {{ui:Vista}} › **Janelas** › {{ui:Vistas lado a lado}} nos layouts de faixa, ou {{ui:Dividir}} no layout clássico. Um clique em uma guia de vista volta a uma só vista.
:::

## Limites

- Um marcador não pode ser arrastado nem girado na planta ainda. Exclua-o e posicione de novo, ou use {{ui:Inverter a vista}}.
- Na lista de vistas que você pode acrescentar a uma prancha, uma elevação própria é listada junto com os cortes.
- Portas e janelas com etiquetas são desenhadas nas quatro elevações laterais, não em uma que você posicionou.

## No IFC

O marcador é salvo no arquivo como um IfcAnnotation chamado "Elevação 1", com o tipo de objeto "Marcador de elevação", no nível em que foi posicionado. Outro programa o mostra como uma anotação; o desenho em si é feito pelo BimCraft a partir do modelo a cada vez.
