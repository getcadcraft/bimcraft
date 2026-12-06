---
title: O terreno natural do sítio, a plataforma da edificação e a pavimentação
summary: Traga o terreno natural para o modelo a partir de pontos de levantamento, curvas de nível, uma varredura LAS / LAZ, um GeoTIFF, uma superfície LandXML (do CivilCraft) ou algumas cotas pontuais; corte a plataforma da edificação com os seus taludes e corte / aterro; posicione entradas de veículos, caminhos e pátios sobre ele; entregue-o ao CivilCraft como LandXML.
keywords: terreno, terreno natural, sítio, topografia, levantamento, pontos, PNEZD, curvas de nível, LAS, LAZ, LiDAR, GeoTIFF, MDE, cota, cota pontual, greide, terraplenagem, plataforma, plataforma da edificação, corte, aterro, movimento de terra, talude, inclinação, entrada de veículos, caminho, pátio, pavimentação, LandXML, CivilCraft
from: 56f6d085
---

## O que você vai fazer

Assente a casa no seu sítio. O terreno passa a fazer parte do modelo: mostrado em 3D, cortado em cortes e elevações, com curvas de nível na planta. Uma plataforma da edificação é cortada nele sob a casa, entradas de veículos e caminhos o seguem, e as fundações descem com ele.

## Traga o terreno

1. Abra {{ui:Build}} e escolha {{ui:Terreno}}.
2. Ou:
   - **Abrir um arquivo de levantamento…**: pontos de levantamento (PNEZD, PENZD ou simplesmente leste, norte, cota; separados por vírgula, tabulação ou espaço), curvas de nível em um DXF ou DWG (polilinhas na sua cota, polilinhas 3D), uma varredura LAS ou LAZ (pontos do solo mantidos, reduzidos a cerca de um por metro quadrado), um GeoTIFF ou uma grade de cotas em ASCII, ou uma superfície **LandXML** como as que o CivilCraft exporta (os seus próprios pontos e triângulos são mantidos; quando o arquivo tem várias superfícies, o BimCraft pergunta qual é o terreno; as suas unidades vêm do arquivo). Escolha primeiro as unidades do arquivo (o LandXML informa as suas próprias).
   - Ou digite uma **Cota pontual** (a partir do piso deste nível, de modo que `-1'` é um pé abaixo dele) e clique em pontos na planta, altere a cota e clique em mais pontos, depois em **Criar o terreno**. Três pontos bastam para começar.

Coordenadas de levantamento distantes do modelo (sistema estadual, UTM) são movidas para cima da casa, e as cotas são definidas de modo que o terreno junto à casa fique cerca de 8" abaixo do primeiro piso. **Elevar o terreno** em **Propriedades** corrige isso em qualquer valor.

## A plataforma da edificação

1. Escolha {{ui:Plataforma da edificação}}.
2. Defina a **Margem** em torno da casa, quanto a **plataforma fica abaixo do piso** (8" sob uma laje, mais sob um vão técnico) e os **Taludes** até o terreno existente (`2:1` = dois pés para fora para cada pé para cima ou para baixo).
3. Aponte para dentro da casa e clique.

O terreno é aplainado sob a casa e até a margem, e depois sobe para dentro da encosta (corte) e desce para o lado baixo (aterro) até encontrar o terreno existente. **Propriedades** do terreno e da plataforma informam os volumes de corte e aterro. Mova as paredes e a plataforma as acompanha.

## Entradas de veículos, caminhos e pátios

Escolha {{ui:Pavimentação}}, escolha **Caminho**, **Entrada de veículos** ou **Pátio**, e clique nos cantos. Clique no primeiro canto de novo, clique duas vezes ou pressione {{key:Enter}} para terminar. A pavimentação segue o greide acabado; altere o seu tipo ou a sua espessura em **Propriedades**.

## Os pés das fundações acompanham o greide

Com o terreno no modelo, os embasamentos e as sapatas de vão técnico o seguem: ao longo de cada parede, a sapata permanece na sua profundidade sob o terreno do lado de fora, descendo em degraus inteiros de 8" onde o terreno cai (veja [Fundações sob as paredes](topic:foundations)).

## Passe para o CivilCraft

**LandXML para o CivilCraft** (na linha Terreno, ou em **Propriedades** do terreno) baixa o terreno existente e o greide acabado como um arquivo LandXML. Abra-o no CivilCraft para o nivelamento, a drenagem e a terraplenagem reais.

## De uma nuvem de pontos ou do CivilCraft para um terreno editável

O terreno não precisa ser refeito à mão entre os aplicativos. Escolha o caminho que corresponde ao que você tem.

**De uma varredura, em um único fluxo.** No complemento Nuvens de pontos, abra a nuvem (LAS, LAZ, E57, PLY, PCD, XYZ ou PTS) e execute {{ui:Classificar}} para encontrar os pontos do solo. Na seção {{ui:Criar terreno}} escolha o {{ui:Detalhe do terreno}} e o {{ui:Corpo}}, e depois pressione {{ui:Criar terreno}}. O terreno é feito a partir dos pontos do solo da nuvem, e o BimCraft informa quantos manteve e a que distância os pontos do solo da nuvem ficam da superfície. A ferramenta Terreno então pergunta sobre unidade, sistema e datum, como faz para qualquer arquivo. Se o modelo já tiver o seu terreno, você é consultado antes de ele ser substituído; a plataforma, a pavimentação e as regiões permanecem. Veja [Mostrar uma nuvem de pontos ao lado do modelo](topic:point-clouds).

**De um arquivo.** O {{ui:Abrir um arquivo de levantamento…}} da ferramenta Terreno também abre varreduras E57, PLY, PCD, XYZ e PTS, e um modelo IFC que contenha uma superfície de terreno (um terreno com um corpo triangulado, como o terreno IFC do CivilCraft).

**Detalhe do terreno.** Escolha quantos pontos o terreno mantém: 20.000, 50.000, 100.000 (o início) ou 200.000 (marcado como mais lento). Um arquivo com mais pontos é reduzido ao ponto mais baixo de cada célula, e o resultado informa quantos manteve dos lidos e a distância típica e a maior dos pontos deixados de fora em relação ao terreno. Mais pontos acompanham melhor o terreno e tornam cada alteração de greide mais lenta.

**Corpo.** O terreno é um sólido. Em {{ui:Corpo}} escolha {{ui:Até um nível abaixo do ponto mais baixo}} e digite a {{ui:Profundidade abaixo do ponto mais baixo}}, ou {{ui:Espessura constante}} e digite a {{ui:Espessura do terreno}}: a face inferior então segue o terreno nessa espessura. Uma espessura constante precisa ser maior que zero.

**Sub-regiões.** Escolha {{ui:Região}} nas ferramentas de terreno e clique nos seus cantos para marcar uma área nomeada do terreno: {{ui:Gramado}}, {{ui:Cascalho}}, {{ui:Plantio}}, {{ui:Faixa de terra vegetal}}, {{ui:Base de pavimentação}} ou {{ui:Outra}}, cada uma com o seu próprio {{ui:Nome}} e {{ui:Profundidade}} (acima de zero). Ela precisa de pelo menos três cantos e tem de estar sobre o terreno. A região segue o greide, e {{ui:Propriedades}} informa a sua {{ui:Área (planta)}}, {{ui:Área na inclinação}} e {{ui:Volume}}. As regiões são mantidas quando você salva e abre o arquivo de novo.

**Do CivilCraft.** O terreno do CivilCraft chega pelo link do terreno (veja [Edificações vizinhas e o lote do CivilCraft](topic:site-from-civilcraft)) como terreno editável. Quando chega, ele substitui o terreno no lugar e mantém as suas plataformas, pavimentações e regiões; uma etapa de desfazer devolve o terreno anterior.

## Bom saber

- O terreno exige um modelo IFC4, como toda nova edificação.
- As curvas de nível aparecem na planta do nível do terreno no intervalo definido em **Propriedades** do terreno; cada quinta é mais grossa.
- O terreno é salvo como um elemento de terreno IFC (uma superfície triangulada fechada, de modo que os cortes a cortam); a plataforma e a pavimentação são salvas com ele. Exclua o terreno para começar de novo — a sua plataforma e a sua pavimentação vão junto.
