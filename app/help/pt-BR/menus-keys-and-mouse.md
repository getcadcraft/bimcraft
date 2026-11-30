---
title: Menus, teclas e mouse
summary: Escolha um estilo de menu que combine com o jeito como você já trabalha, dê a qualquer comando a sua própria tecla, mova comandos entre menus e defina o que a roda e cada botão do mouse fazem.
keywords: estilo de menu, menus, barra de menus, faixa de opções, linha de comando, atalhos de teclado, teclas de atalho, teclas, personalizar, remapear, mouse, roda, inverter, sentido do zoom, botão do meio, deslocar, órbita, atalhos de duas teclas, exportar, importar, troca, familiar
from: 59bc3c0a
---

Os comandos do BimCraft são os mesmos, não importa por onde você os acesse. Um **estilo de menu** decide apenas onde eles ficam na tela, como são chamados ali e quais teclas os executam, para que você possa manter os hábitos que já tem. Escolha um em {{ui:Configurações}} ({{key:Mod+,}}) › {{ui:BimCraft}} › {{ui:Menus, teclas e mouse}}; a mudança é imediata, e este navegador a lembra.

## Os cinco estilos

| Estilo | O que você obtém |
|---|---|
| {{ui:CadCraft}} | A barra e as teclas próprias do BimCraft ({{key:W}} parede, {{key:D}} porta, {{key:N}} janela, {{key:X}} corte, {{key:F}} ajustar). O início. |
| {{ui:Projeto residencial}} | Uma barra de menus (Arquivo, Editar, Build, Biblioteca, 3D, CAD, Ferramentas, Vista) sobre uma linha de ferramentas de construção, como os programas de projeto residencial as organizam. As mesmas teclas simples, mais {{key:Mod+L}} para a biblioteca, {{key:F9}} para a vista 3D, {{key:F10}} para a planta e {{key:F11}} para as duas. |
| {{ui:Faixa de opções BIM}} | Abas de botões grandes (Arquitetura, Inserir, Anotar, Modificar, Vista, Saída) com um menu Arquivo e botões rápidos à direita. Teclas de duas letras: {{key:W}} e depois {{key:A}} para uma parede, {{key:D}} {{key:R}} porta, {{key:W}} {{key:N}} janela, {{key:S}} {{key:C}} corte, {{key:Z}} {{key:F}} ajustar. O botão do meio desloca; em 3D, {{key:Shift}} e o botão do meio orbitam, e um arraste com o botão esquerdo ou direito não faz nada. |
| {{ui:Desenho clássico}} | Uma pequena faixa e uma linha de comando, para quem digita comandos: WALL, DOOR, WINDOW, ROOF, U (desfazer), ZOOM, SECTION, PLOT, INSERT, HELP. Comece a digitar em qualquer lugar e as letras vão para a linha de comando; {{key:Enter}} executa, {{key:Enter}} sem nada repete o último comando, {{key:Esc}} a limpa. O botão do meio desloca; em 3D, {{key:Shift}} e o botão do meio orbitam, e um arraste com o botão esquerdo ou direito não faz nada. |
| {{ui:Visualizador}} | Para abrir e verificar modelos em vez de desenhá-los: menus {{ui:Arquivo}}, {{ui:Vista}}, {{ui:Exibir}}, {{ui:Verificar}} e {{ui:Editar}} sobre uma linha de ferramentas de visualização (ajustar, topo, frente, lateral, corte, medir, ocultar, isolar, transparente, exibir tudo, caminhar). As ferramentas de construção esperam em um menu {{ui:Modelo}} no fim. As mesmas teclas do estilo próprio do BimCraft. |

Os menus e as faixas aparecem assim que um modelo está aberto ou você inicia uma nova edificação; antes disso, o painel à esquerda abre arquivos e inicia edificações.

:::tip
Uma tecla que pertence ao layout próprio do BimCraft, mas não ao estilo que você escolheu, não faz nada, e a linha de status diz para onde foi o seu comando ("Em Faixa de opções BIM, Corte é SC"). {{key:Delete}}, {{key:Esc}}, {{key:Enter}}, {{key:Tab}}, {{key:Space}} e as setas sempre mantêm o seu significado, e uma ferramenta em execução mantém as suas próprias teclas: {{key:R}} e {{key:Tab}} ao posicionar, {{key:W}} {{key:A}} {{key:S}} {{key:D}} ao caminhar, {{key:H}} com as ferramentas de porta e janela, e números enquanto você digita um comprimento.
:::

## O que muda com o estilo

Um estilo muda mais do que a posição dos botões. Ele também pode mudar os seus atalhos de teclado e o que os botões do mouse fazem. Sob os cartões de estilo, {{ui:Configurações}} lista o que o estilo escolhido faz: o que aparece na tela, o que um arraste faz em 3D, quais botões deslocam, a roda e o teclado. A disposição da tela em {{ui:Configurações}} › {{ui:Geral}} › {{ui:Layout}} é uma escolha à parte: um layout com "Faixa" no nome não é a mesma coisa que um estilo de menu em faixa.

:::tip
**Um arraste com o botão esquerdo já não gira o modelo 3D?** {{ui:Faixa de opções BIM}} e {{ui:Desenho clássico}} fazem isso de propósito, como os programas que eles seguem. Nesses estilos, mantenha {{key:Shift}} pressionado e arraste com o botão do meio para orbitar, ou use o cubo de vista. Para ter a órbita com o arraste esquerdo de volta, escolha o estilo próprio do aplicativo (o primeiro cartão), ou clique em {{ui:Personalizar…}}, abra {{ui:Mouse}} e defina o botão esquerdo em {{ui:Arrastar nas vistas 3D}} como órbita.
:::

## Personalize

1. Escolha o estilo mais próximo do que você quer e depois clique em {{ui:Personalizar…}}.
2. Em {{ui:Teclas e menus}}, encontre um comando (a caixa de busca ajuda). {{ui:Adicionar uma tecla}} e pressione a tecla, ou duas teclas em sequência para uma tecla de duas letras. Clique em uma tecla para retirá-la.
3. Com uma barra de menus ou uma faixa, {{ui:Onde fica}} move o comando para outro menu ou painel, ou para {{ui:Só por teclas}}.
4. Em {{ui:Mouse}}, defina a roda, os botões que deslocam a planta e o que cada botão faz nas vistas 3D.
5. Dê um nome e clique em {{ui:Salvar}}.

Salvar um estilo embutido cria a sua própria cópia ("Meu Projeto residencial"); o embutido nunca muda. Uma tecla dada a dois comandos, ou uma que executaria antes que uma tecla de duas letras pudesse ser digitada, aparece em vermelho e precisa ser corrigida antes que você possa salvar.

## Mouse

- **Roda do mouse**: {{ui:Rolar para cima aproxima}} (o início) ou {{ui:Rolar para cima afasta}}, e a velocidade. Um pinçamento no trackpad sempre dá zoom no sentido em que os seus dedos se movem.
- **Deslocar a planta e os desenhos com**: qualquer um dos botões esquerdo, do meio e direito. {{key:Space}} e um arraste também deslocam; um arraste com o botão esquerdo só desloca onde um clique não escolheria ou desenharia.
- **Arraste nas vistas 3D**: {{ui:Cada uma com a sua}} mantém os botões do BimCraft (esquerdo orbita, direito desloca). Ou defina cada botão para orbitar, deslocar, dar zoom ou nada; {{key:Shift}} com o botão troca órbita e deslocamento. Um clique sem arrastar ainda escolhe.

## Ajuda e Sobre

{{key:F1}} ou o botão {{ui:Ajuda}} abre esta ajuda ao lado do desenho. O menu Ajuda também tem {{ui:Sobre o BimCraft}}, que mostra a versão e a edição em execução, um link para a página do aplicativo e um botão {{ui:Relatar um problema}}; a paleta de comandos também o encontra.

## Leve com você

{{ui:Exportar}} salva o estilo em uso como um pequeno arquivo `.ccinput.json`; {{ui:Importar…}} adiciona um, de outro computador ou de um colega. Um arquivo importado só pode apontar para comandos próprios do BimCraft: o que mais houver nele (um comando que esta versão não tem, uma tecla que não funciona aqui) fica de fora e é contado na linha de status. {{ui:Excluir este estilo}} remove um dos seus.

:::note
Essas configurações ficam neste navegador. {{ui:Usar este estilo em todos os aplicativos}} sob os cartões de estilo faz cada aplicativo abrir no seu estilo correspondente (a sua própria barra de ferramentas, uma barra de menus, uma faixa ou Desenho clássico; {{ui:Visualizador}} é exclusivo do BimCraft e não tem correspondente nos outros), com as alterações que você fez em cada um; um aplicativo sem estilo correspondente mantém o seu. Escolher outro estilo em um aplicativo altera apenas esse aplicativo.
:::

Veja também: [Teclado e mouse](topic:keyboard) · [Configurações do BimCraft](topic:settings) · [Vindo de outros programas BIM e de desenho](topic:coming-from)
