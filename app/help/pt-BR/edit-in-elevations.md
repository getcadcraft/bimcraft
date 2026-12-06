---
title: Editar em elevações e cortes, tamanhos de prancha, legendas e renomear
summary: Mova paredes, portas, janelas e níveis e desenhe paredes, aberturas, níveis, cotas e notas diretamente em uma elevação ou corte; mantenha os seus próprios tamanhos de prancha e legendas como dados; e renomeie famílias, tamanhos e elementos pelo navegador de projeto.
keywords: novo nível em elevação, cota em elevação, editar em elevação, editar em corte, vista de elevação, vista de corte, mover parede em elevação, peitoril de janela, altura de nível, arrastar nível, desenhar parede em corte, notas em elevação, anotação, tamanho de prancha, tamanho personalizado de prancha, tamanho de papel, legenda, modelo de legenda, formato de prancha, moldura, campos, cliente, desenhado por, revisão, renomear família, renomear tipo, renomear elemento, navegador de projeto
from: 164a857c
---

## O que você vai fazer

Altere o edifício onde você o vê de lado, configure as pranchas que o seu escritório usa, e dê às famílias, tamanhos e elementos os nomes que quiser.

## Edite em uma elevação ou corte

Uma elevação ou um corte é uma vista, como uma planta baixa. Ele se abre na área de desenho onde as plantas aparecem, não em uma janela separada.

1. Ative {{ui:Desenhar}}. Ou clique em uma marca de elevação em uma planta baixa (toda planta tem uma marca para Norte, Leste, Sul e Oeste, fora do edifício), ou abra {{ui:Elevações}} ou {{ui:Cortes}} no {{ui:Navegador de projeto}} e clique em uma linha: a vista se abre para edição na hora. O pequeno botão de impressora no fim da linha a plota: uma nova prancha se abre já com essa vista. Em um layout com guias de vista, cada vista que você abre (uma planta baixa, uma planta de forro, uma elevação, um corte ou a vista 3D) tem uma guia própria na barra de vistas: feche-a com o seu x, e arraste uma guia (ou pressione Alt+Esquerda ou Alt+Direita sobre ela) para colocá-la em outro lugar.
2. A vista se abre como as pranchas a desenham, com o que você pode alterar por cima. Sua linha no navegador de projeto é marcada como a vista atual. {{ui:Voltar à planta}}, um clique em uma linha de planta, outro nível ou uma ferramenta de desenho o levam de volta à planta.
3. Com {{ui:Selecionar e mover}}:
   - arraste uma parede voltada para a vista ao longo dela;
   - arraste uma porta ou janela ao longo da sua parede, e uma janela para cima ou para baixo para alterar o seu peitoril;
   - arraste a linha de um nível para cima ou para baixo para alterar a sua altura;
   - arraste uma nota.
4. {{ui:Porta}} e {{ui:Janela}}: clique em uma parede onde ela deve ir (uma janela na altura em que você clicar).
5. {{ui:Parede}} (em cortes): clique onde ela começa e onde termina no plano do corte; ela é desenhada no nível sob o seu primeiro clique, até o próximo nível.
6. {{ui:Nota}}: clique e escreva na caixa que se abre na vista. As notas são guardadas no arquivo e desenhadas em cada prancha que mostra a vista.
7. {{ui:Nível}}: clique na altura em que um novo nível deve ir. Ele tem a altura da distância até o nível acima (3000 mm no topo); arraste a sua linha para alterá-la. Um segundo nível a menos de 50 mm de outro é recusado.
8. {{ui:Cota}}: clique onde ela começa e onde termina. Os cliques encaixam nas bordas de paredes, portas, janelas e níveis, e a cota é horizontal ou vertical, conforme o sentido em que você move. Ela é guardada no arquivo e desenhada, com o seu comprimento, em cada prancha que mostra a vista. Clique nela com {{ui:Selecionar e mover}} para selecioná-la.
9. {{ui:Zona de acabamento}}: aplique um acabamento de parede na face que esta vista olha. Escolha o tipo de acabamento ao lado do botão (crie um antes em {{ui:Revestimentos de parede}}, guia {{ui:Tipos de acabamento}}), clique em um canto na parede e depois no canto oposto. A zona é medida ao longo da parede e para cima a partir da sua base, e é uma etapa de desfazer. As zonas de acabamento dessa face são desenhadas na vista, e um acabamento de peças mostra as suas peças até a linha de corte: as peças inteiras em contorno, as cortadas sombreadas. {{ui:Mostrar acabamentos}} desliga o desenho.
10. {{ui:Excluir}} ou a tecla Delete remove a parede, porta, janela, cota ou nota selecionada. Ctrl+Z desfaz a última alteração enquanto a vista está aberta. Esc volta a {{ui:Selecionar e mover}}; pressionado de novo, retorna à planta.

Cada alteração é a mesma alteração que a planta faz, uma etapa de desfazer: a planta, a vista 3D e as pranchas acompanham.

## Tamanhos de prancha e legendas

1. Abra uma prancha ({{ui:Nova prancha}}, ou uma das suas em {{ui:Pranchas}}). Ao lado de {{ui:Papel}} estão {{ui:Legenda}} e {{ui:Formatos…}}.
2. {{ui:Papel}} lista cada tamanho padrão (Letter até Arch E, A4 até A0) e os seus próprios.
3. {{ui:Legenda}}: {{ui:Faixa (embaixo)}}, {{ui:Coluna (à direita)}} com os campos usuais, ou a sua própria. Os campos da que você escolher aparecem sob o nome da prancha: digite o cliente, quem desenhou, a revisão.
4. {{ui:Formatos…}} cria os seus próprios: um tamanho de prancha (nome, largura, altura, moldura) e uma legenda (onde fica, a sua largura, os seus campos, um por linha; termine um campo com * para torná-lo grande).
5. {{ui:Exportar}} os salva como um arquivo da biblioteca, e {{ui:Importar…}} acrescenta um a outro modelo. Eles são mantidos no modelo, de modo que um modelo de prancha carrega esses dados.

## Renomeie famílias, tamanhos e elementos

1. No {{ui:Navegador de projeto}}, abra {{ui:Famílias}}.
2. O lápis ao lado de uma família a renomeia; o tipo de cada tamanho recebe o novo nome.
3. Abra os tamanhos de uma família para renomear um tamanho, ou um elemento posicionado a partir dele (até 40 por tamanho são listados).

Cada renomeação é uma etapa de desfazer.
