---
title: Novidades da versão 0.9 (anteriores)
summary: Formas de parede, dividir, deslocar, esticar e travar a eixos, níveis abaixo do solo, cotas de eixo e Medir na planta, vistas duplicadas com estilos de trabalho funcionais e tabelas de canetas, Reportar como, exportação Collada e Google Earth, Scan to BIM, análise de vento e sísmica, complementos de impressão em resina.
keywords: novidades 0.9, versão anterior, novidades, notas de versão, formas de parede, retângulo, polígono, arco, linhas escolhidas, contorno, deslocamento, união, caixa de esticamento, alinhar e travar, dividir parede, vão, reunir, travar na grade, crescer a partir de, medir a partir de, adicionar um nível abaixo, subsolo, comando de nível, cotas de eixo, medir na planta, estilo de trabalho, duplicar vista, cópia própria, vista vinculada, tabela de canetas, imprimir como mostrado, reportar como, digitar uma escala, importar svg, posicionar na planta, posicionar no modelo, collada, dae, kmz, google earth, scan to bim, carga de vento, sísmica, elementos finitos, painel de documentos, impressão em resina, novidades, changelog, registro de alterações, 0.8, 0.8.1, versão, novos recursos, evacuação, pessoas, filas, acústica, reverberação, resposta ao impulso, enchente, vento, terremoto, perigo, ciclo de vida, vida útil, ids, etiquetas, tabelas, mover, alinhar, distribuir, imagem, fundo, varredura para paredes, terreno do civilcraft, desenhos de painéis, estrutura, solar, fotovoltaico, dividir, vrf, fan coil, dimensionamento de tubulação, eletrocalha, iluminância, concreto, sísmica, comparar varredura, epsg, projeção, documentos, modelo, carbono, custo, energyplus, motor de renderização, abrir em, usd, glb, unreal, desfazer, complementos, pcf, símbolos, plantas, decalque, canetas, faixa, navegador de projeto, layout
from: fb736a9c
---

Isto é o que mudou no BimCraft 0.9, em comparação com a 0.8.1. Os dois grandes temas são uma verdadeira ferramenta de parede e vistas que se comportam como as pessoas vindas dos grandes programas BIM esperam. Em torno deles vêm a exportação Collada, assistentes que podem posicionar dispositivos elétricos, Scan to BIM, e análise de vento, sísmica e de elementos finitos na guia {{ui:Análise}}.

## Novo

### Paredes

- **Desenhe formas inteiras.** Em {{ui:Desenhar}}, abra {{ui:Formas}} (ou escolha uma forma na lista Forma da linha Parede) para um retângulo, um retângulo girado, um polígono de 3 a 64 lados, um arco por centro, um arco tangente, paredes sobre linhas escolhidas, ou paredes em volta de uma área fechada em que você clica por dentro. Um retângulo são quatro paredes com quatro cantos unidos e uma etapa de desfazer. Veja [Formas de parede, dividir, deslocar, esticar e travar](topic:wall-tools).
- **Defina antes de desenhar, altere depois.** A linha Parede tem {{ui:Deslocamento}} e {{ui:União}} (desmarque para desenhar paredes livres). Depois, use {{ui:Deslocamento}}, {{ui:Esticar por caixa}} e {{ui:Alinhar e travar}} em paredes desenhadas. Uma parede movida ou esticada mantém as suas portas, janelas e cotas. Cada receita é uma etapa de desfazer.
- **Corte paredes.** {{ui:Dividir}}, {{ui:Vão}}, {{ui:Extremidades livres}}, {{ui:Excluir segmento}} e {{ui:Reunir}} cortam uma parede em um clique ou onde outra parede a cruza. Um corte através de uma porta é recusado. Veja [Formas de parede, dividir, deslocar, esticar e travar](topic:wall-tools).
- **Trave paredes a linhas de eixo.** Selecione uma parede ao longo de uma linha de eixo e marque {{ui:Travar na grade}} em {{ui:Propriedades}}. Com a ferramenta Eixos ativada, digite uma distância em {{ui:Mover em}} para uma linha escolhida, e as paredes travadas a acompanham em uma etapa de desfazer.
- **Dê forma a uma parede.** Em {{ui:Propriedades}} de uma parede você pode prender o seu topo ou a sua base a uma cobertura, piso ou forro, editar o seu contorno de elevação, inclinar a parede, ou cortar uma abertura de parede sem porta ou janela. Veja [Forma da parede](topic:wall-shape).
- **O comprimento diz qual extremidade permanece.** {{ui:Crescer a partir de}} define se o início, o fim ou o centro permanecem no lugar quando você altera o comprimento.
- **O comprimento e a cota da planta concordam.** {{ui:Medir a partir de}} (linha de centro, face interna ou face externa) comanda tanto a caixa Comprimento quanto as cotas de parede da planta. Ele começa na linha de centro, de modo que as cotas de parede da planta agora leem a linha de centro onde antes liam a face externa. Altere-o na linha Parede, em {{ui:Propriedades}} ou em {{ui:Configurações}} › {{ui:BimCraft}} › {{ui:Paredes}}.

### Níveis, eixos e medição

- **Adicione um nível abaixo.** {{ui:Adicionar um nível abaixo}} no painel {{ui:Níveis}} acrescenta um nível sob o mais baixo, tão alto quanto ele, em uma elevação negativa (Nível -1, Nível -2). Nada mais se move. {{ui:Adicionar níveis…}} agora aceita alturas negativas. Digitar LEVEL, LEVELS, STOREY ou STOREYS na linha de comando abre {{ui:Adicionar níveis…}}, e há um botão {{ui:Níveis}} nos menus e nas guias da faixa. Veja [Sítios, edificações e níveis](topic:site-building-and-levels).
- **Cotas de eixo na planta.** Com a ferramenta {{ui:Eixos}} ativada, marque {{ui:Dimensões}} para desenhar o espaçamento entre linhas vizinhas e o tamanho total além das bolhas, na planta de cada nível. Veja [Cotar um eixo](topic:grid-dimensions).
- **Medir na planta.** {{ui:Medir}} no grupo {{ui:Desenhar}} dá uma distância com as diferenças X e Y entre dois cliques. Nada é salvo no modelo. Veja [Medir na planta](topic:measure-on-the-plan).
- **Altere várias colunas de uma vez.** Escolha colunas junto com uma parede e a escolha lista cada tipo com {{ui:Manter só estes}}. Um clique mantém as colunas e mostra os seus campos comuns.
- **Uma unidade de exibição em toda parte.** Coordenadas, medições, cortes, escalas de prancha, as cargas e resultados da guia de estrutura e o texto de Problemas seguem a unidade que você escolhe. As exportações permanecem em SI.

### Vistas, pranchas e impressão

- **Estilo de trabalho.** {{ui:Configurações}} › {{ui:BimCraft}} › {{ui:Estilo de trabalho}} escolhe entre cada vista ter as suas próprias anotações e tabelas de canetas, ou compartilhá-las. Veja [Estilo de trabalho, vistas duplicadas, canetas no papel, Reportar como e modelos](topic:working-style).
- **Duplicar uma vista.** Plantas, plantas de forro, chamadas, elevações e cortes podem ser duplicados como {{ui:Cópia própria}} ou {{ui:Vinculado}}; {{ui:Tornar cópia própria}} torna um vinculado independente. Veja [Estilo de trabalho, vistas duplicadas, canetas no papel, Reportar como e modelos](topic:working-style).
- **Imprima como mostrado, ou por uma tabela de canetas.** As substituições de caneta são guardadas no IFC com a vista, e as pranchas e os PDFs as desenham como a tela. O mesmo tópico cobre as tabelas de canetas.
- **Reportar como.** {{ui:Reportar como}} em {{ui:Propriedades}} grava uma laje desenhada como uma via, uma parede como um painel ou uma cobertura como uma rampa no IFC, como a classe que você escolher, e a conta desse modo em tabelas, Quantidades, Localizar, Cor por e Problemas.
- **Edite em elevações e cortes.** Desenhe e mova paredes, aberturas, níveis, cotas e notas diretamente em uma elevação ou corte, com os seus próprios tamanhos de prancha e legendas. Veja [Editar em elevações e cortes](topic:edit-in-elevations).
- **Pranchas.** Cada prancha pode ser na horizontal ou na vertical. Uma caixa {{ui:Digite uma escala}} fica ao lado da lista de escalas em cada vista colocada (1:64, 2:1, 1/4" = 1'). Você pode arrastar um desenho colocado ou empurrá-lo com as teclas de seta, e {{ui:Formatos…}} › {{ui:Importar SVG…}} transforma o desenho da sua própria prancha em uma legenda, com campos digitados por prancha.
- **Créditos de biblioteca em uma prancha.** Um conjunto de desenhos com itens da biblioteca ganha uma tabela de créditos da biblioteca que você pode colocar em qualquer prancha. Veja [Créditos da biblioteca](topic:library-credits).

### Biblioteca: posicionamento

- **O posicionamento segue a vista.** Na vista de Planta, a Biblioteca mostra {{ui:Posicionar na planta}}; em 3D, mostra {{ui:Posicionar no modelo}}; em Dividir, mostra um botão dividido com {{ui:Posicionar na planta}} como ação principal. Ambas as formas gravam o mesmo elemento IFC. Você também pode arrastar um cartão da Biblioteca para a planta ou para a vista 3D; com uma caneta ou um dedo, pressione e segure, depois arraste. Veja [Posicionar a partir da Biblioteca](topic:place-from-library).

### Arquivos e assistentes

- **Collada e Google Earth.** {{ui:Collada}} na barra de ferramentas (menu Arquivo nos estilos de menu) grava um .dae, ou um .kmz posicionado onde o modelo fica no mapa. Veja [Exportar o modelo como Collada ou para o Google Earth](topic:collada).
- **Assistentes podem posicionar dispositivos elétricos.** O seu assistente conectado tem novas ferramentas para acrescentar, listar, alterar e excluir dispositivos e para definir luminárias. Os assistentes ficam desligados até você ligá-los em {{ui:Configurações}}. Veja [Deixe um assistente de IA trabalhar com o seu modelo](topic:assistants).
- **Scan to BIM (complemento).** Desligado por padrão e precisa do complemento Nuvens de pontos. Ele propõe pisos, paredes, portas e janelas a partir de uma varredura, com o desvio medido de cada um; aceitar é uma etapa de desfazer.

### Análise

- **Dados de vento e sísmicos do local.** Na guia {{ui:Análise}}: cargas de vento pela ASCE 7-10 ou 7-16 para uma edificação rígida fechada, com uma força em cada piso como casos de carga, e dados sísmicos do local com uma consulta ao USGS e o espectro de projeto.
- **Acompanhamento estrutural e elementos finitos.** Verificações de concreto pela ACI 318-19, forças laterais equivalentes pela ASCE 7-22, deslocamento entre pavimentos, lajes e paredes como placas, e combinações de carga pela ASCE 7 e pela EN 1990. Nosso próprio motor de elementos finitos faz cascas, tetraedros e análise modal. Veja [Verificar elementos de concreto e gerar cargas sísmicas](topic:concrete-and-seismic) e [Análise de pórticos](topic:frame-analysis).

### Outros complementos e documentos

- **Iluminação interna (complemento).** Posiciona luminárias e escreve o lux como números na planta de cada nível, com uma estimativa de ofuscamento e um relatório imprimível.
- **Painel de documentos.** {{ui:Arquivo}} › {{ui:Documentos…}} tem retirada e devolução com um arquivo de bloqueio, letras de revisão, estados de liberação e histórico.
- **Regiões e aço.** Pacotes sul-africanos de desenho e de normas de construção no complemento Normas, e 976 tamanhos de aço do Reino Unido na tabela de seções compartilhada.
- **Complementos livres de impressão em resina.** Fatiador, suportes e base, teste de exposição, e os formatos de arquivo GOO, SL1, Chitubox e Anycubic, todos desligados por padrão.

## Em todos os aplicativos

- Passar o mouse sobre um botão ou controle mostra uma dica de ferramenta do Bootstrap.
- A dica de início em uma área de desenho vazia tem um botão de fechar; o BimCraft se lembra de que ela foi fechada.
- A faixa de guias de um painel que não cabe agora rola em vez de ser cortada.
- Com um documento aberto, a guia do navegador lê "<documento> - BimCraft | CadCraft".
- Em {{ui:Configurações}} › {{ui:Geral}} › {{ui:Layout}}, os layouts são uma lista suspensa de escolhas de duas linhas.
- A lista de idiomas em {{ui:Configurações}} oferece mais idiomas que na 0.8; os idiomas diferentes do inglês são rascunhos de máquina.

## Corrigido

- **Mover funciona em escadas,** e em rampas, guarda-corpos, planos de cobertura, dispositivos livres, imagens e caminhos.
- **Arrastar uma parede não distorce mais o ambiente.** A alça central move a parede em esquadro consigo mesma, e os seus cantos deslizam ao longo das paredes unidas. Segure {{key:Mod}} para o antigo movimento livre; {{ui:Esquadrar}} devolve os 90 graus.
- **Uma alteração de espessura ou de tipo em um nó unido** agora mantém o canto fechado em um L, um T, um nó de três paredes e ao lado de uma parede curva.
- **Mover ou copiar um grupo de ambientes** mantém as paredes unidas de fora do grupo unidas.
- **Redefinir mantém a identidade de uma cota de parede.**
- **Escolher uma parede com Desenhar desligado** não gera mais um erro em Propriedades.
- **A renderização volta ao WebGL** quando a GPU não consegue iniciar, em vez de parar.
- **A verificação com EnergyPlus pode ser ligada** de novo.
- **Documentos abre como um diálogo centralizado.** {{key:Esc}}, o X ou um clique na página escurecida fecham.
- **Os botões {{ui:Planta}}, {{ui:Dividir}} e {{ui:3D}} aparecem** assim que um modelo é aberto, e não apenas depois de Desenhar ter sido ativado uma vez.

## Limites francos

- Nada foi impresso em hardware real. Os suportes de resina são novos e não comprovados.
- Os resultados de vento, sísmica, concreto e elementos finitos são auxílios de verificação para um engenheiro, conferidos contra soluções fechadas, não contra um edifício real.
- Scan to BIM foi testado em um edifício sintético, não em uma varredura real, e encontra apenas ambientes retilíneos.
- O Collada não foi aberto no Blender ou no Google Earth aqui.
- A estimativa de iluminação é conferida contra o nosso próprio rastreamento, não contra outros programas de iluminação.
- Os números sul-africanos não são verificados.
- Os estilos de união de parede (topo, meia-esquadria, esquadrar) e a prioridade de camada não estão construídos; os cantos são em meia-esquadria.
- Os idiomas diferentes do inglês são rascunhos de máquina.

Todo o resto está em [O que ainda não está construído](topic:not-built-yet). As alterações anteriores estão nas notas da 0.8 e da 0.8.1 mais abaixo nesta página.

## Anteriores: 0.8 e 0.8.1

Isto é o que mudou no BimCraft 0.8 (2026-11-01) e 0.8.1 (2026-11-02), em comparação com a 0.7. O BimCraft agora pode responder perguntas sobre uma edificação e testá-la, com pessoas, som, água, vento e terremotos, e desenhá-la com mais ferramentas; a 0.8.1 é uma versão de correções.

### Novo

**Teste a edificação**

- **Pessoas na edificação.** A seção {{ui:Pessoas no edifício}} do painel à esquerda leva uma evacuação ou a chegada normal de um dia pelos seus ambientes, portas e escadas. Você vê as filas onde a edificação se estreita, a caminhada mais longa até uma saída a partir de cada ambiente e quanto tempo a última pessoa leva. Marque {{ui:Fechada}} em uma porta para ver o que muda, e marque {{ui:Mostrar as pessoas na vista 3D}} para acompanhar os caminhantes. Os resultados vão para Problemas. Um modelo grosseiro de multidão para decisões de projeto, não um certificado de segurança contra incêndio. Veja [Fazer pessoas percorrerem a edificação](topic:people-in-the-building).
- **Acústica de ambientes, e ouvi-la.** A seção {{ui:Acústica de ambientes}} dá a cada ambiente o seu tempo de reverberação por banda de oitava (Sabine e Eyring) a partir do seu tamanho e dos acabamentos que você escolhe, e, com uma meta própria, diz quanta absorção atenderia a ela. {{ui:Reproduzir neste ambiente}} toca uma voz, uma palma, notas dedilhadas ou o seu próprio arquivo de som por uma resposta ao impulso calculada para o ambiente. Os valores de absorção são valores publicados típicos para você substituir. Veja [Acústica de ambientes](topic:room-acoustics).
- **Reprodução de enchente, vento e terremoto.** {{ui:Reprodução de risco}} reproduz a água subindo pelos ambientes, a pressão do vento em cada pavimento e um terremoto sacudindo os pavimentos, em uma planta ou em uma elevação com um controle de tempo. Modelos simples com as suas premissas no painel; não é uma verificação de norma. Veja [Reproduzir uma enchente, um vento ou um terremoto](topic:hazard-playback).
- **O que se desgasta em cinquenta anos.** {{ui:Visão do ciclo de vida}} lista as janelas, portas, acabamentos e a cobertura com uma vida útil cada, os anos em que são substituídos e, quando você digita um custo por unidade, o custo por ano e o seu valor presente. {{ui:Salvar o cronograma (CSV)}} o grava. As vidas úteis são valores de planejamento. Veja [Veja o que se desgasta em cinquenta anos](topic:life-cycle-view).
- **Verificações de concreto e sísmicas.** Os blocos {{ui:Elementos de concreto}} e {{ui:Cargas sísmicas}} da guia {{ui:Análise}} verificam vigas e pilares de concreto pela ACI 318-19 e geram forças laterais equivalentes pela ASCE 7-22 em pisos rígidos, com deslocamento entre pavimentos. Para um engenheiro verificar. Veja [Verificar elementos de concreto e gerar cargas sísmicas](topic:concrete-and-seismic).

**Verifique e relate**

- **Verifique contra um IDS.** Carregue o arquivo `.ids` que um cliente lhe deu e veja cada elemento que não o atende em Problemas, antes de entregar o IFC. Abra {{ui:Verificar com IDS}} em {{ui:Verificações do modelo}}. Veja [Verificar um modelo contra o IDS de um cliente](topic:check-against-ids).
- **Etiquetas e tabelas.** Defina as suas próprias etiquetas, atribua-as a muitos elementos de uma vez e faça tabelas cujas colunas, filtros e agrupamentos as leiam; as etiquetas são mantidas no IFC. Veja [Etiquetar elementos e fazer tabelas por etiqueta](topic:tags-and-schedules).
- **Documentos a partir do modelo.** {{ui:Documentos a partir do modelo}} preenche um modelo de especificação a partir do IFC aberto e o salva como PDF, documento do Word ou Markdown. Veja [Documentos a partir do modelo](topic:documents-from-the-model).
- **Compare uma varredura com o modelo.** Com uma nuvem de pontos aberta, {{ui:Comparar}} julga cada elemento como construído, parcialmente construído, faltante ou não alcançado, e mostra o percentual construído. Veja [Comparar uma varredura com o modelo](topic:compare-scan-with-model).
- **Carbono e custo.** O painel Carbono soma o carbono incorporado a partir de uma tabela de fatores que você pode editar, e o painel Custo distribui os preços pelo cronograma 4D. Os fatores que vêm com o BimCraft são genéricos e marcados como não verificados. Veja [Carbono incorporado e custo](topic:embodied-carbon-and-5d-cost).
- **Qualquer projeção de mapa.** {{ui:Medir}} › {{ui:Sistema de coordenadas…}} aceita um número EPSG, um fuso UTM, um nome ou a sua própria definição de projeção. Veja [Georreferenciar com qualquer projeção](topic:georeference-any-projection).

**Desenhe e edite**

- **Mover, Alinhar e Distribuir.** Em {{ui:Build}}; {{key:Shift+M}} inicia Mover (o simples {{key:M}} continua sendo Medir). Mover copia à medida que você avança com {{key:C}}, cada passo é um desfazer, e ele viaja em uma sessão do Live TeamWork. Veja [Mover, copiar, alinhar e distribuir](topic:move-align-distribute).
- **Imagens sob a planta.** {{ui:Build}} › {{ui:Imagem}} posiciona um PNG, JPEG ou WebP sob a planta de um nível ou em um plano vertical. Defina a escala por dois pontos, e mova, gire, esmaeça e trave-a. Uma área copiada no MarkupCraft é colada na escala da sua prancha. Veja [Colocar uma imagem sob a planta](topic:pictures-as-backgrounds).
- **Paredes a partir de uma varredura.** Com uma varredura aberta, paredes, portas e ambientes chegam como propostas que você mantém ou rejeita uma a uma, em uma etapa de desfazer. Só são encontradas paredes em duas direções perpendiculares. Veja [Transformar uma varredura em paredes](topic:scan-to-walls).
- **Decalque, canetas e escada a partir de um esboço.** {{ui:Decalque}} mostra outro nível tracejado sob a planta, {{ui:Canetas}} dá às paredes, portas e janelas a sua própria espessura de linha em uma só vista, e {{ui:Esboçar escada}} transforma uma linha de caminhada em escada. Um malha Wavefront OBJ se abre. Veja [Decalcar um nível, canetas e uma escada a partir de um esboço](topic:trace-pens-stairs-obj).
- **Vizinhança por endereço.** As edificações e o lote que o Endereço para terreno do CivilCraft encontrou chegam como sugestões; você marca as que quer acrescentar. Veja [Começar a partir do terreno do CivilCraft](topic:site-from-civilcraft).
- **Desenhos de painéis.** {{ui:Build}} › {{ui:Desenhos de painéis}} enquadra paredes, pisos e coberturas em madeira ou aço leve, e salva uma lista de corte como CSV e desenhos de oficina como PDF. Valores iniciais, não um projeto estrutural. Veja [Desenhos de painéis](topic:panel-drawings).
- **Paleta de símbolos e plantas.** {{ui:Build}} › {{ui:Paleta de símbolos}} encontra símbolos elétricos e hidráulicos pelo nome; a fonte {{ui:Plantas}} da {{ui:Biblioteca}} lista cerca de 400 plantas com símbolos de planta. Veja [Paleta de símbolos](topic:symbol-palette) e [Posicionar uma planta](topic:plant-list).

**Tubulações, dutos e energia**

- **Split, VRF e fan coils.** Unidades internas e externas com as suas conexões, e linhas de conexão dimensionadas a partir de uma tabela de valores típicos de exemplo que você pode alterar. Veja [Split, VRF e fan coils](topic:split-vrf-fan-coils).
- **Cálculos.** O painel Cálculos verifica o dimensionamento de tubulações de alimentação e de dutos com a perda de pressão, roteia cabos por eletrocalhas e eletrodutos e mostra o seu preenchimento, e calcula a iluminância a partir de arquivos IES ou EULUMDAT. Os padrões são identificados; digite os valores da sua norma. Veja [Cálculos de tubulações, dutos, cabos e luz](topic:mep-calculations).
- **Arquivos PCF.** O **Exportar PCF** da ferramenta Tubulação grava os trechos para programas de análise de tensões em tubulações e de isométricas, e um arquivo PCF lido de volta desenha a sua tubulação. Veja [Arquivos de componentes de tubulação](topic:piping-pcf).
- **Fotovoltaico.** Posicione conjuntos de módulos em coberturas ou no solo, faça o sombreamento a partir do modelo, estime a energia anual, verifique as strings e gere os dados de um diagrama unifilar. O módulo inicial e as perdas são genéricos. Veja [Fotovoltaico](topic:solar-pv).
- **Arquivo EnergyPlus.** O painel Verificar com EnergyPlus grava o modelo como um IDF para executar no seu próprio EnergyPlus. Executá-lo no navegador exige uma versão que você hospeda e cujo endereço você digita; o BimCraft não a traz. Veja [Verificar aquecimento e resfriamento com EnergyPlus](topic:check-with-energyplus).

**Imagens e arquivos**

- **Escolha o motor de renderização.** {{ui:Renderizar}} tem uma escolha {{ui:Motor}}. Nossos dois motores embutidos (Rápido e Rastreador de caminhos) continuam como padrão. **Abrir em** salva a cena como um arquivo USD ou glTF, e uma pasta de projeto Unreal como um .zip; no CadCraft Studio, um complemento pode acrescentar um motor. O plug-in do Unreal que abre o projeto não foi lançado. Veja [Escolher qual programa desenha a imagem](topic:render-engines).
- **Desfazer no Studio.** Dentro do CadCraft Studio, o BimCraft informa ao Studio cada etapa concluída, para que o Studio possa desfazer a sua última etapa na janela que você usou por último. Veja [Desfazer entre aplicativos](topic:undo-across-apps).
- **Complementos no seu arquivo.** Um IFC registra quais complementos escreveram nele, e oferece os que você não tem quando o abre. Veja [Complementos no seu arquivo](topic:add-ons-in-your-file).

**Em todos os aplicativos**

- **Conecte a sua IA.** O seu próprio assistente pode dirigir o BimCraft pela conexão do Studio e responder perguntas sobre o modelo, como quais ambientes estão sob uma determinada área. O Studio não tem IA própria. Veja [Deixe um assistente de IA trabalhar com o seu modelo](topic:assistants).
- **Linhas de barra de ferramentas.** {{ui:Configurações}} › {{ui:Geral}} › {{ui:Linhas da barra de ferramentas}} oferece Quebrar, 2 linhas ou 1 linha; Quebrar continua como padrão.
- **Dispositivos de entrada.** As configurações de trackpad, caneta, mouse 3D, controle e MIDI são compartilhadas por todos os aplicativos.
- **Problemas e Live.** O painel de alertas e as sessões Live funcionam como antes, com as novas verificações acima alimentando Problemas.
- **Idiomas.** 54 idiomas, dez deles novos. Os diferentes do inglês são rascunhos de máquina ainda não lidos por um falante nativo; os tópicos de ajuda são, em sua maioria, em inglês.

### Corrigido na 0.8.1

- **Layout de faixa + Navegador de projeto.** Inserir › Importar CAD, Inserir › Imagem e Gerenciar › Unidades do projeto diziam "Ainda não construído no BimCraft". Imagem agora abre a ferramenta Imagem, Importar CAD abre {{ui:Build}} › {{ui:A partir de um desenho…}} (DWG, DXF, PDF ou uma varredura), e Unidades do projeto abre {{ui:Configurações}} › {{ui:Global}} › {{ui:Unidades}}. Mover e Alinhar executam as ferramentas Mover e Alinhar, Nível abre {{ui:Adicionar níveis…}}, Fases abre a seção de fases de renovação, e Materiais abre a biblioteca de materiais.
- **Seção de tabela de DWG.** Era lida como o tipo errado; corrigida no BimCraft e nos outros aplicativos que leem DWG.
- **Idioma em tempo de execução.** O Studio e as edições empacotadas agora podem trocar de idioma sem reinício. Isso ainda não foi testado em todas as plataformas; avise-nos se o idioma não mudar.
- **Script de bundle para Archicad.** `archicad_bundle.py`, um download separado, agora encontra o caminho do Archicad, observa a pasta por até 20 segundos e tenta novamente ao lado do bundle.

### Ainda não nesta versão

- **Ferramentas de segurança e de projeto.** Pessoas na edificação não tem limite de distância de percurso de nenhum código de edificações (você digita o limite) e não foi verificado à mão em uma planta real. Os valores de acústica, ciclo de vida e perigo são valores de planejamento, não uma verificação de norma.
- **Clima futuro e EnergyPlus.** Não há clima futuro embutido: você pode carregar um arquivo de cenário para a execução de enchente. A execução do EnergyPlus no navegador não faz parte desta versão.
- **Layout da faixa.** Quantitativo de Materiais continua "Não construído" porque o BimCraft não tem uma lista de quantidades de materiais, e outras 54 ferramentas da faixa em cinza não têm uma ferramenta do BimCraft por trás.
- **Assinatura e plataformas.** Os instaladores do Windows e o .dmg do macOS não são assinados, então o SmartScreen mostra {{ui:Mais informações}}, depois {{ui:Executar assim mesmo}}, e o macOS precisa de clique com o botão direito e depois {{ui:Abrir}}. A versão para iPad e iPhone não foi refeita para a 0.8.1.
- **Testes em páginas reais.** Alguns testes mais antigos do navegador do BimCraft ainda falham na nossa página de teste, como falhavam antes da 0.8.1.

Todo o resto está em [O que ainda não está construído](topic:not-built-yet). As alterações anteriores estão em [Novidades da versão 0.7](topic:whats-new-0-7).
