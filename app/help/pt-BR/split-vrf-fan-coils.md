---
title: Unidades split, VRF e fan coils
summary: Posicione unidades internas de parede, cassete e dutadas, unidades externas split simples e VRF (bomba de calor ou recuperação de calor), juntas refnet, fan coils de 2 ou 4 tubos, chillers refrigerados a ar e a água e bombas de calor ar-água, cada um com as suas conexões de refrigerante, água, condensado e duto, e desenhe os conjuntos de linhas e as tubulações de água entre eles.
keywords: chiller, chiller refrigerado a ar, chiller refrigerado a água, chiller hidrônico, bomba de calor ar-água, monobloco, recuperação de calor, vrv, água de condensação, água gelada, ifcchiller, split, mini split, multi split, vrf, vrv, fluxo de refrigerante variável, bomba de calor, unidade interna, unidade externa, unidade condensadora, parede, cassete, dutada, embutida, fan coil, fcu, 2 tubos, 4 tubos, refnet, junta de derivação, junta em Y, conjunto de linhas, refrigerante, linha de líquido, linha de gás, linha de sucção, acr, cobre, condensado, hvac, ifcunitaryequipment, splitsystem, ifcpipefitting
from: a2a0bd02
---

## O que você vai fazer

Coloque as unidades de um sistema split, multi-split ou VRF e dos seus fan coils no modelo, depois ligue-as com conjuntos de linhas: uma linha de líquido e uma de gás em cobre ACR, fixadas às portas das unidades. As unidades funcionam como qualquer outra peça de [Equipamentos MEP com portas](topic:mep-equipment): a mesma barra, Propriedades, portas e [conexões](topic:mep-connections).

:::note
Este é um auxílio de desenho e de coordenação. As unidades são formas genéricas dimensionadas pelos valores que você digita, não produtos de um fabricante. Os seus tamanhos de tubo vêm de uma tabela de **valores típicos de exemplo** para equipamentos R410A e R32, não de nenhum fabricante: o manual de instalação do fabricante da unidade decide os tamanhos reais, e linhas longas ou grandes diferenças de altura os alteram. Altere a tabela, ou digite os tamanhos, para corresponder às unidades que você usa.
:::

## Posicione uma unidade

1. Ligue {{ui:Desenhar}}, abra {{ui:Build}} e escolha {{ui:Equipamentos}}.
2. Escolha o tipo e defina os seus valores:

| Tipo | Você define | As suas portas |
|---|---|---|
| Unidade interna split, parede | capacidade, linha de líquido e de gás, comprimento, profundidade, altura, tamanho do condensado | refrigerante líquido e gás, dreno de condensado (na extremidade direita, perto da parede) |
| Unidade interna split, cassete | capacidade, linha de líquido e de gás, painel, corpo, altura, tamanho do condensado | refrigerante líquido e gás, dreno de condensado (em um lado, perto do topo) |
| Unidade interna split, dutada | capacidade, linha de líquido e de gás, comprimento, largura, altura, aberturas de insuflamento e de retorno, tamanho do condensado | duto de insuflamento de saída, duto de retorno de entrada, refrigerante líquido e gás, dreno de condensado |
| Unidade externa split | capacidade, linha de líquido e de gás, largura, profundidade, altura | refrigerante líquido e gás (no lado direito) |
| Unidade externa VRF | capacidade, linha de líquido e de gás, largura, profundidade, altura, **tipo** (só refrigeração, bomba de calor, recuperação de calor) | refrigerante líquido e gás (na frente, embaixo); uma unidade de recuperação de calor também tem uma porta de gás de alta pressão |
| Junta refnet | linha de líquido ou de gás, a carga em cada derivação, o tubo em cada extremidade | entrada, derivação A, derivação B |
| Fan coil | 2 tubos ou 4 tubos, comprimento, largura, altura, aberturas de insuflamento e de retorno, tubo e sistema da serpentina, tubo de aquecimento, tamanho do condensado | duto de insuflamento de saída, duto de retorno de entrada, entrada e saída da serpentina, entrada e saída de aquecimento (4 tubos), dreno de condensado |
| Chiller, refrigerado a ar | capacidade (kW), comprimento, largura, altura, tamanho da tubulação de água, alimentação elétrica | água gelada de saída e de retorno (em uma extremidade) |
| Chiller, refrigerado a água | capacidade (kW), comprimento, largura, altura, tamanho da tubulação de água, alimentação elétrica | água gelada de saída e de retorno (uma extremidade), água de condensação de entrada e de saída (a outra extremidade) |
| Bomba de calor, ar-água (monobloco) | capacidade (kW), comprimento, largura, altura, tamanho da tubulação de água, sistema (aquecimento ou água gelada), tamanho do condensado, alimentação elétrica | água de saída (suprimento) e de retorno, dreno de condensado |

3. Defina **Em**: a altura da base da unidade acima do nível. A base de uma unidade de parede é a sua face inferior (geralmente 2100 mm); a de um cassete é a sua face no forro; a de uma refnet é a altura da linha de centro do seu tubo.
4. Clique onde ela vai ({{key:R}} gira 90°).

**Capacidade** é a capacidade nominal de refrigeração da unidade em kW, com Btu/h ao lado. Com **Linha de líquido** e **Linha de gás** em **Da tabela**, as conexões da unidade assumem os tamanhos da tabela para essa capacidade; escolha um tamanho de tubo para usar o da sua unidade. A entrada de uma refnet é dimensionada para as duas derivações juntas, e cada derivação para a sua própria carga.

As portas de refrigerante funcionam nos dois sentidos (uma bomba de calor funciona nos dois). O dreno de condensado é um tamanho de tubo como qualquer ralo.

## Chillers e bombas de calor ar-água

Posicione-os como qualquer outra peça: {{ui:Desenhar}} › {{ui:Build}} › {{ui:Equipamentos}}, escolha **Chiller, refrigerado a ar**, **Chiller, refrigerado a água** ou **Bomba de calor, ar-água (monobloco)**, defina os valores e clique onde ele vai.

- **Capacidade** é a capacidade nominal de refrigeração em kW para um chiller, e a capacidade nominal de aquecimento para a bomba de calor.
- **Tamanho da tubulação de água** em **Da tabela** assume o tamanho que transporta a vazão de água da unidade a no máximo 2.4 m/s em tubo de aço Schedule 40. A vazão vem da capacidade: água gelada com elevação de temperatura de 5.5 K, a água da bomba de calor com 5 K, e a água de condensação de um chiller refrigerado a água com 5.5 K transportando a capacidade mais cerca de 20 % do calor rejeitado. Escolha um tamanho para usar o seu.
- Um **chiller** tem água gelada de saída (suprimento) e de retorno, no sistema Água gelada; um refrigerado a água também tem água de condensação de entrada e de saída, no seu próprio sistema de Água de condensação. A **bomba de calor** tem água de saída e de retorno no sistema Água quente de aquecimento (mude o **Sistema** para Água gelada para uma unidade reversível usada para refrigeração), e um dreno de condensado.
- **Alimentação elétrica** é uma propriedade (tensão e fases), não uma porta: as portas são de tubulações e dutos. Desenhe o cabo com as ferramentas elétricas.

Desenhe as tubulações de água com {{ui:Tubulação}}: comece em uma porta, ou termine nela, e o trecho assume o sistema e o tamanho dessa porta e fica fixo a ela. {{ui:Verificar conexões}} lista as portas ainda abertas e qualquer tamanho ou sistema que não combine.

Escolha uma unidade para ver a sua **entrada elétrica típica** e as **folgas** a manter livres (ao lado dela, em cada extremidade, acima dela; o chiller refrigerado a água mantém uma extremidade livre enquanto durar o puxamento do seu tubo). Os mesmos valores estão no arquivo, no conjunto de propriedades CadCraft_HvacPlant, com a capacidade nominal, a alimentação e as vazões, para que uma tabela ou o registro de ativos possa listá-los.

:::note
Tamanhos, folgas, vazões e entrada elétrica são **pontos de partida genéricos** para coordenação, não dados de nenhum fabricante. O desenho do fabricante da unidade e um engenheiro decidem os reais: digite-os por cima, ou substitua a unidade por uma família do fabricante.
:::

### Unidades externas VRF: bomba de calor e recuperação de calor

Uma **unidade externa VRF** tem um **tipo**. Unidades **só refrigeração** e **bomba de calor** usam duas tubulações, líquido e gás, como antes. Uma unidade de **recuperação de calor** usa três: líquido, gás de baixa pressão e uma linha de gás de alta pressão. {{ui:Conjunto de linhas}} desenha o líquido e o gás de baixa pressão; desenhe a terceira linha com {{ui:Tubulação}} a partir da porta de gás de alta pressão da unidade.

## Desenhe um conjunto de linhas

1. Escolha duas peças ({{key:Shift}}+clique na segunda): uma unidade externa e uma unidade interna (um split simples), ou uma unidade externa e uma refnet, uma refnet e uma unidade interna, ou duas refnets (VRF).
2. Abra {{ui:Build}} e escolha {{ui:Conjunto de linhas}}.

O BimCraft desenha os trechos de líquido e de gás entre as suas portas livres, saindo de cada porta e subindo a uma altura comum, em cobre ACR (serpentina recozida até 1-5/8 in, tubo trefilado acima disso), como um passo de {{ui:Desfazer}}. Uma refnet só pega a sua própria linha: entra pela sua entrada, do lado externo, e sai por uma derivação em direção às unidades internas. Cada trecho assume o tamanho da sua extremidade a jusante (a unidade interna, ou a entrada da refnet); quando a porta da outra extremidade é de outro tamanho, {{ui:Verificar conexões}} a lista: é ali que vai uma redução. Duas unidades internas precisam de uma refnet entre elas.

Mova os trechos depois como qualquer trecho de tubulação; as suas extremidades permanecem nas portas. Trechos entre níveis são desenhados com {{ui:Tubulação}}: uma tubulação começada em uma porta de refrigerante assume o seu sistema, o cobre ACR e o seu tamanho.

## Altere a tabela de conjuntos de linhas

Abra {{ui:Build}} e escolha {{ui:Tamanhos do conjunto de linhas}}. Cada linha diz: até esta capacidade (kW), este tubo de líquido e este tubo de gás.

| Até | Líquido | Gás |
|---|---|---|
| 2.8 kW | Ø6.35 (1/4") | Ø9.52 (3/8") |
| 5.6 kW | Ø6.35 (1/4") | Ø12.7 (1/2") |
| 16 kW | Ø9.52 (3/8") | Ø15.88 (5/8") |
| 22.4 kW | Ø9.52 (3/8") | Ø19.05 (3/4") |
| 33 kW | Ø9.52 (3/8") | Ø22.22 (7/8") |
| 47 kW | Ø12.7 (1/2") | Ø28.58 (1-1/8") |
| 71 kW | Ø15.88 (5/8") | Ø28.58 (1-1/8") |
| 104 kW | Ø19.05 (3/4") | Ø34.92 (1-3/8") |
| 180 kW | Ø19.05 (3/4") | Ø41.28 (1-5/8") |

Estes são os valores iniciais, típicos. Altere uma linha, acrescente ou remova linhas e escolha {{ui:Salvar}}: a tabela fica guardada no modelo, para que todos que trabalham no arquivo usem a mesma, e {{ui:Desfazer}} a desfaz. {{ui:Usar os valores típicos}} devolve a tabela inicial. Peças já posicionadas mantêm as suas portas até que você as altere.

## No arquivo IFC

Unidades internas e externas de sistemas split e VRF são IfcUnitaryEquipment do tipo SPLITSYSTEM, com o tipo de objeto dizendo qual delas ("Split indoor unit, wall-mounted", "Split indoor unit, ceiling cassette", "Split indoor unit, ducted", "Split outdoor unit", "VRF outdoor unit"). Um fan coil é IfcUnitaryEquipment do tipo AIRHANDLER com o tipo de objeto "Fan coil unit": o IFC4 não tem tipo para fan coil, e um ventilador, uma serpentina e um filtro para um ambiente é o que AIRHANDLER descreve. Uma junta refnet é um IfcPipeFitting do tipo JUNCTION ("Refnet joint"). Arquivos IFC2X3 recebem IfcEnergyConversionDevice e IfcFlowFitting com os tipos correspondentes.

Chillers e a bomba de calor ar-água são IfcChiller (IFC2X3: IfcEnergyConversionDevice com um IfcChillerType): AIRCOOLED ou WATERCOOLED, com o tipo de objeto "Air-cooled chiller", "Water-cooled chiller" ou "Air-to-water heat pump". O IFC4 não tem classe para bomba de calor, e uma bomba de calor é um chiller refrigerado a ar reversível, então é um IfcChiller refrigerado a ar nomeado como bomba de calor; o conjunto de propriedades diz Heating. A água de condensação é um sistema CONDENSERWATER.

Portas e trechos de refrigerante estão em sistemas REFRIGERATION (um para as linhas de líquido, um para as linhas de gás), e o condensado, em um sistema DRAINAGE. Trechos ACR são nomeados pelo diâmetro externo. A tabela de conjuntos de linhas é o conjunto de propriedades CadCraft_HvacLineSets no projeto.

Veja também [Equipamentos MEP com portas](topic:mep-equipment), [Conecte tubulações e dutos a equipamentos](topic:mep-connections) e [Tubulações e dutos](topic:pipes-and-ducts).
