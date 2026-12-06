---
title: Configurações do BimCraft
summary: Escolha se os ambientes e espaços aparecem, se as arestas são desenhadas e em qual vista um modelo abre, e comece a posicionar com o encaixe de parede ativado.
keywords: configurações, preferências, opções, espaços, ambientes, ifcspace, arestas, linhas, desempenho, modelo grande, vista de abertura, câmera, vista de topo, encaixe de parede, snap, encaixe, pesquisar configurações, encontrar uma configuração
from: 0963875b
---

Abra {{ui:Configurações}} com a engrenagem na barra do aplicativo, ou {{key:Mod+,}}. A primeira guia, {{ui:BimCraft}}, traz as configurações que pertencem a este aplicativo; {{ui:Geral}} traz as que todos os aplicativos CadCraft compartilham (tema, barra de ferramentas, painéis). As configurações do BimCraft existem apenas no aplicativo: você as altera aqui, e este navegador as lembra. {{ui:Redefinir configurações do BimCraft}} na parte inferior do diálogo as devolve, e às compartilhadas, ao início.

## Menus, teclas e mouse

O estilo de menu (a barra de ferramentas própria do BimCraft, uma barra de menus de projeto de casas, uma faixa BIM ou uma linha de comando de desenho), as suas próprias teclas e menus, e o que a roda e os botões do mouse fazem. Veja [Menus, teclas e mouse](topic:menus-keys-and-mouse).

## Quando um modelo abre

- **Mostrar ambientes e espaços** (desligado no início): ambientes e espaços são caixas transparentes que podem esconder as paredes atrás deles, então começam ocultos. O botão {{ui:Espaços}} acima do modelo ainda os liga e desliga para o modelo aberto.
- **Arestas**: {{ui:Arestas ligadas}} (o início) desenha as linhas de aresta que dão o aspecto de desenho. {{ui:Só em modelos pequenos}} as desenha somente para modelos com menos de 300 000 triângulos, o que mantém os modelos grandes mais rápidos de alterar. {{ui:Arestas desligadas}} inicia todo modelo sem elas. O botão {{ui:Arestas}} ainda as alterna para o modelo aberto. Acima de 1.5 milhão de triângulos as arestas estão sempre desligadas.

## Desenhos abrem em

Como um desenho DWG ou DXF aparece primeiro: {{ui:3D (mais rápido)}} (o início) desenha até um desenho grande rapidamente, ou {{ui:Modelo (2D)}} abre a vista plana do espaço modelo. As guias acima do desenho alternam entre {{ui:Modelo}}, as pranchas e {{ui:3D}} a qualquer momento. Um desenho sem nada no espaço modelo, ou um navegador que não mostra 3D, sempre abre em 2D.

## Vista de abertura

O câmera com que um modelo abre: {{ui:Ajustar}} (o início, o modelo inteiro a partir de um canto), {{ui:Topo}}, {{ui:Frontal}} ou {{ui:Lateral}}. Os botões acima do modelo mudam a vista a qualquer momento.

**Um edifício girado no seu sítio**: muitos modelos chegam com o edifício em um ângulo com os eixos do arquivo (em levantamentos ou coordenadas compartilhadas). {{ui:Alinhada à edificação}} (o início) mostra um edifício desses em esquadro: {{ui:Ajustar}}, {{ui:Topo}}, {{ui:Frontal}}, {{ui:Lateral}}, as faces do cubo de vista e toda nova seção seguem as suas paredes, e a bússola do cubo de vista ainda aponta para o norte do modelo. {{ui:Como posicionada no terreno}} mantém os eixos do arquivo. Um edifício cujas paredes correm ao longo dos eixos parece o mesmo nos dois casos.

## Encaixe

{{ui:Snap}} define em que o ponteiro encaixa na planta, em todas as ferramentas: cada tipo de encaixe (extremidades, meios, centros, cruzamentos, perpendicular, mais próximo, borda de porta e janela, eixos, pontos escaneados) ligado ou desligado, o passo de ângulo, o passo de comprimento, os nomes dos tipos ao lado dos marcadores, e iniciar com o rastreamento ligado. Cada linha pode **Usar a configuração do Studio** (de {{ui:Global}}, {{ui:Snap}}) ou manter o seu próprio valor. Veja [Encaixe](topic:snapping).

## Posicionar itens da biblioteca

**Começar com o snap na parede ligado** (desligado no início): quando o posicionamento ou a colagem de um item da biblioteca começa, o seu verso encaixa na parede mais próxima, voltado para o ambiente. {{key:Tab}} ou {{ui:Snap na parede}} na barra de posicionamento o desliga por enquanto. Um pavimento sem paredes começa sem ele.

## Caixa de corte

{{ui:Folga em volta da seleção}} é o espaço que {{ui:Caixa de corte em volta da seleção}} deixa em cada lado dos elementos selecionados, em milímetros: 300 para começar, até 5000. Veja [Cortar um modelo IFC com um plano de corte](topic:section-plane).

## Localização

{{ui:Latitude e longitude em}} escolhe o sistema em que {{ui:Medir}} › {{ui:Localização}} dá latitudes e longitudes: WGS 84 (EPSG:4326, o início, como usam o GPS e os mapas da web), {{ui:O datum do próprio arquivo}}, ou um de ETRS89, NAD83, GDA94, GDA2020, NZGD2000, JGD2011 e CGCS2000. O sistema de mapa e o datum próprios do arquivo também são sempre mostrados. Veja [Medir distâncias, áreas de faces e localizações em 3D](topic:measure).

## Indicador de canto

O que fica no canto inferior direito das vistas 3D (um modelo IFC, e um desenho trocado para 3D): {{ui:Cubo de vistas}} (o início), {{ui:Ícone de eixos}} (um pequeno X, Y e Z) ou {{ui:Nenhum}}. Muda na hora. A vista 2D de um desenho nunca mostra um.

No cubo de vista, clique em uma face, uma aresta ou um canto para olhar daquele lado, arraste o cubo para orbitar, arraste o anel para girar, e clique na casa para a vista inicial.

## Seu nome nas ocorrências

Com a sessão iniciada, as ocorrências trazem o nome da sua conta e o BimCraft não pede nada: esta parte mostra {{ui:Da sua conta (<nome>)}}. {{ui:Usar outro nome}} abre uma caixa para um nome diferente, que prevalece até você escolher {{ui:Usar o nome da minha conta}}. Sem sessão iniciada, o formulário de ocorrência pede um nome como antes. Veja [Ocorrências e arquivos BCF](topic:issues-bcf).

## Assistentes

**Permitir que assistentes de IA e scripts usem o BimCraft** (desligado no início) permite que um assistente no seu computador alcance o modelo aberto pelo CadCraft Studio: **Leitura** encontra elementos e lê as suas propriedades, **Alterar a vista** isola, oculta e exibe. **Atividade** lista as chamadas dele. Veja [Deixe um assistente de IA trabalhar com o seu modelo](topic:assistants).

:::note
As outras configurações se aplicam quando um modelo abre ou o posicionamento começa. Um modelo já aberto mantém a sua aparência até você usar os botões da barra de ferramentas ou abri-lo de novo.
:::

## Pesquisar as configurações

Digite na caixa **Pesquisar configurações**, no topo de {{ui:Configurações}} (ou pressione {{key:Ctrl+F}} com Configurações aberta) para encontrar uma configuração sem saber em qual guia ou seção ela está. A busca olha o nome da configuração, o texto de ajuda dela e o nome da seção em que ela está, nas duas guias. Cada palavra que você digita restringe a lista; uma seção cujo próprio nome combina mostra tudo nela. Enquanto você pesquisa, a lista de seções dá lugar a cada resultado, um após o outro, com as partes recolhidas que contêm um resultado abertas. Se nada combinar, Configurações diz "Nenhuma configuração corresponde". Pressione {{key:Esc}} para limpar a caixa (pressione de novo para fechar Configurações), ou escolha uma guia para voltar à vista normal.

## Relacionados

- [Copiar, colar e duplicar itens da biblioteca](topic:copy-paste)
- [Posicionar equipamentos e mobiliário da biblioteca](topic:place-from-library)
- [A tela do BimCraft](topic:workspace)
- [Deixe um assistente de IA trabalhar com o seu modelo](topic:assistants)
