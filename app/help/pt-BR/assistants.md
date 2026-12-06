---
title: Deixe um assistente de IA trabalhar com o seu modelo
summary: Ative os assistentes em Configurações para que um assistente ou script possa encontrar elementos, ler as propriedades, isolá-los na vista e desenhar paredes, portas, janelas, pisos, níveis, eixos, pilares, vigas, sapatas, escadas, coberturas, fundações, fachadas-cortina, rampas, guarda-corpos, tubulações, dutos e equipamentos. Desligado até você ativar.
keywords: ia, assistente, mcp, script, automação, bimcraftControl, ponte de script, console, pilares, escadas, coberturas, fundações, fachadas-cortina, rampas, guarda-corpos, tubulações, dutos, equipamentos, ambientes, studio, encontrar elementos, isolar, propriedades, permissões, desconectar, atividade, desenhar paredes, adicionar portas, adicionar janelas, níveis, eixos, pisos, desfazer, salvar, linha de comando, cli, sem janela, usar com assistentes de IA
from: 30f16cb5
---

## O que você vai aprender

Como permitir que um assistente de IA (qualquer assistente que fale MCP) consulte o modelo IFC aberto e desenhe nele, o que ele pode e não pode fazer, e como interromper o acesso.

## O que um assistente pode fazer no BimCraft

| Ele pede para | O que acontece | Precisa de |
|---|---|---|
| Encontrar elementos | Recebe uma lista de elementos por classe, pavimento, nome ou valor de propriedade, como faz o **Localizar** | Leitura |
| Ler propriedades | Recebe os atributos de um elemento, tipo, conjuntos de propriedades e quantidades, como o **Propriedades** mostra | Leitura |
| Descrever o modelo, listar paredes | Recebe os níveis, paredes, portas, janelas, ambientes, pisos, eixos e pilares, e as extremidades, o tipo e a altura de cada parede | Leitura |
| Isolar, deixar transparente, ocultar ou exibir | A vista 3D muda como se você tivesse usado o menu {{ui:Exibir}} | Alterar a vista e desenhar |
| Desenhar paredes, portas, janelas, pisos, níveis ou linhas de eixo | O modelo muda como se você tivesse usado as ferramentas {{ui:Desenhar}}: as paredes se unem, e ambientes, pisos e coberturas acompanham | Alterar a vista e desenhar |
| Alterar um nome ou um valor de propriedade | Nome, Descrição, Tipo de objeto ou Etiqueta de um elemento, ou um valor de propriedade. Um valor compartilhado com outros elementos é copiado para ele antes; um valor do tipo só muda quando o assistente indicar, porque todo elemento do tipo acompanha | Alterar a vista e desenhar |
| Posicionar pilares, vigas, sapatas, estacas, escadas, coberturas, planos de cobertura, fundações, fachadas-cortina, rampas, guarda-corpos, trechos de tubulação e de duto, equipamentos MEP | O mesmo que as ferramentas de {{ui:Build}}, Estrutura e MEP fazem: pilares e vigas de concreto, madeira ou perfil de aço até o nível acima; sapatas isoladas e blocos de estacas com as suas estacas; uma escada com seus guarda-corpos e a abertura de escada no piso acima; uma cobertura de quatro águas, de duas águas ou de uma água sobre as paredes; uma fundação sob elas; um trecho com suas conexões no seu sistema; um equipamento com suas conexões. `building_elements_list` devolve todo elemento posicionado com o seu GlobalId | Alterar a vista e desenhar |
| Nomear e numerar ambientes | `rooms_list` dá a cada ambiente as paredes que o formam, com sua área; `room_set` altera o seu nome ou número, como faz o {{ui:Propriedades}} | Leitura; alterar a vista e desenhar para definir |
| Mover, excluir, alterar paredes, portas e janelas | Os elementos são movidos ou excluídos junto com o que hospedam; paredes desenhadas com as ferramentas {{ui:Desenhar}} mudam pelas extremidades ou pelo tipo, portas e janelas pelo lugar, tamanho ou tipo, e ambientes e junções acompanham | Alterar a vista e desenhar |
| Montar, organizar e ler uma tabela | "Uma tabela de portas por pavimento, com resistência ao fogo e ferragens": o assistente nomeia a tabela, as suas colunas (uma propriedade ou etiqueta vira uma coluna) e o agrupamento; o BimCraft a preenche com o modelo e a organiza, usando o padrão do escritório para o que o assistente não informar. A montagem entra na sua lista de Tabelas. Cada linha devolvida nomeia os seus elementos, para que possam ser selecionados | Leitura para ler; alterar a vista e desenhar para salvar uma montagem |
| Exportar uma tabela | CSV, Excel ou texto separado por tabulações para colar no Google Sheets (nada é enviado ao Google) | Exportar |
| Ler e definir acabamentos de ambientes | Os tipos de acabamento, o piso, a parede e o forro de cada ambiente, as zonas; áreas, quantidades de peças e volumes de substrato então vêm das tabelas de acabamento | Leitura; alterar a vista e desenhar para definir |
| Verificar interferências | Executa a mesma verificação do painel {{ui:Verificação de interferências}} no modelo aberto, com as mesmas escolhas (os dois conjuntos, a tolerância, deixar de fora peças conectadas em uma porta) e informa a quantidade, quais tipos de elemento interferem e as interferências mais profundas, cada uma com o seu lugar, para que possa corrigi-las e verificar de novo. Modelos grandes são verificados em partes: ele avisa quando um resultado não é o total. Seu painel permanece como está | Leitura |
| Verificar com um IDS | Verifica o modelo aberto com o IDS que você carregou ({{ui:Verificar com IDS}}), ou com um texto de IDS que você fornecer, e informa quais especificações passam e quais objetos falham, com o requisito que cada um não cumpriu. Nada é guardado nem alterado | Leitura |
| Selecionar elementos, desfazer os próprios passos | Os elementos são escolhidos na vista; o último passo dele é desfeito | Alterar a vista e desenhar |
| Salvar | Um novo arquivo IFC com todas as alterações, como faz o {{ui:Salvar como IFC}} (o original nunca é alterado) | Salvar |
| Exportar USD | Os modelos abertos como OpenUSD (.usda, .usdc ou .usdz), como o {{ui:USD}} da barra de ferramentas grava | Exportar |
| Renderizar uma imagem, executar a fila de renderização | Uma imagem da vista 3D, como o diálogo {{ui:Renderizar}} faz com as suas configurações de renderização, salvo se pedir outras, ou imagens de alta qualidade adicionadas à fila do diálogo e renderizadas uma após a outra (a fila precisa de WebGPU). Nada muda no modelo ([Renderizar uma imagem](topic:render)) | Exportar |

Cada alteração feita por um assistente é uma etapa em {{ui:Alterações}}, com o nome "Assistant: …" (por exemplo "Assistant: add 4 walls"), de modo que {{key:Mod+Z}} desfaz a ação inteira, e você vê de quem foi cada etapa. Na janela, ele não pode abrir arquivos: você abre o modelo, e ele trabalha com o que estiver aberto.

## Ative

Os assistentes chegam ao BimCraft pelo CadCraft Studio no seu computador; o navegador comum não tem como entrar.

1. Abra {{ui:Configurações}} e escolha a guia **BimCraft**.
2. Em **Assistentes**, marque **Permitir que assistentes de IA e scripts usem o BimCraft**.
3. **Leitura** já vem marcada para você. Marque também **Alterar a vista e desenhar** se o assistente puder isolar e ocultar elementos e desenhar, e **Salvar** se ele puder salvar o modelo como um novo arquivo.
4. Conecte o assistente no Studio (o Studio mostra o endereço e as configurações que devem ser coladas nele).

## Enquanto um assistente está conectado

Uma nota no topo do painel direito diz qual assistente está conectado e o que ele pode fazer. Clique em {{ui:Desconectar}} para encerrar a sessão dele imediatamente; ele precisará conectar-se de novo para continuar.

**Atividade**, em **Assistentes** nas Configurações, lista cada chamada feita pelo assistente, da mais recente para a mais antiga, com a indicação de se deu certo.

:::tip
Peça em palavras simples, por exemplo "isole as paredes externas do Nível 1", "quais portas não têm resistência ao fogo?" ou "desenhe um ambiente de 6 por 4 metros no Nível 1 com uma porta na parede sul". O assistente encontra os elementos e os mostra na sua vista, ou os desenha.
:::

## Sem janela: scripts e linha de comando

As mesmas ferramentas de desenho funcionam em arquivos IFC das pastas que você indicar, sem nenhuma janela aberta: o servidor MCP e a linha de comando do CadCraft podem iniciar um novo edifício ou abrir um arquivo IFC, descrevê-lo, acrescentar paredes, portas, janelas, pisos, níveis, eixos, pilares, vigas, sapatas, estacas, escadas, coberturas, fundações, fachadas-cortina, rampas, guarda-corpos, trechos de tubulação e de duto e equipamentos, desfazer e salvá-lo como um novo arquivo `.ifc`. Cada ferramenta recebe os mesmos argumentos na janela e sem ela; o único extra é `doc`, o modelo em que ela trabalha. Quatro outras ferramentas servem a scripts: `ifc_batch` executa até 200 passos de edição como um só (tudo ou nada: um único desfazer desfaz o lote inteiro, e um passo recusado desfaz os demais e informa qual foi); `ifc_describe` lista os níveis e cada parede com as suas portas e janelas; `ifc_render_png` grava uma imagem de conferência com sombreamento simples do modelo (sem materiais, texturas nem sombras), sem janela; `usd_export` grava `.usda`, `.usdc` ou `.usdz`. Na linha de comando, `cadcraft bim script.json --from model.ifc -o out.ifc` executa um script de passos, e `--usd`, `--png` e `--plan` gravam um arquivo USD, uma imagem ou uma planta na mesma execução. Você decide quais pastas ele pode usar e se pode alterar ou salvar algo.

## De um script na página: `window.bimcraftControl`

A página traz as mesmas ferramentas como `window.bimcraftControl`, o canal que o Studio usa. Um script que você execute no console do navegador (ou um bookmarklet seu) pode chamá-lo quando os assistentes estiverem ativados nas Configurações; enquanto estiverem desligados, ele recusa cada chamada. Ele recebe as mesmas mensagens que um assistente envia (JSON-RPC 2.0):

```
const ask = (method, params) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method, params }, 'my-script');
const { result } = await ask('tools/list', {});
await ask('tools/call', { name: 'columns_add', arguments: { points: [[0, 0], [6000, 0]], width: 400 } });
```

- `tools/list` é o contrato da versão que você executa: o nome de cada ferramenta, o que ela faz e os argumentos que recebe. Leia-o quando o script iniciar, em vez de manter uma cópia, porque as ferramentas são acrescentadas de versão para versão. Os mesmos nomes e argumentos funcionam no servidor MCP e na linha de comando do CadCraft.
- O que as permissões permitem é o mesmo que para um assistente: **Leitura**, **Alterar a vista e desenhar**, **Salvar**, **Exportar**.
- Cada chamada é uma etapa em **Alterações**, chamada "Assistant: …", e aparece em **Atividade**.
- As unidades são milímetros; os pontos são `[x, y]` na planta do nível, com alturas acima do nível.

## Desligue

Desmarque **Permitir que assistentes de IA e scripts usem o BimCraft**. Todo assistente é desconectado imediatamente, e a configuração fica guardada para a próxima vez.

## Comece pelo que ele pode fazer, e trabalhos longos

Antes de começar, um assistente conectado pelo Studio pode pedir uma visão geral: quais aplicativos estão abertos e aceitam assistentes, o que você permitiu em cada um, o que as ferramentas de cada aplicativo podem ler, alterar, salvar ou exportar (uma linha para cada), quais apenas verificam, as unidades que o aplicativo usa, os fluxos prontos que o acompanham e quais ferramentas funcionam juntas (por exemplo: experimentar uma alteração com uma prévia primeiro, depois executar uma verificação). Ela é montada a partir do que os aplicativos e os complementos liberados oferecem no momento, por isso nunca fica desatualizada.

O assistente também fica sabendo quando essa lista muda. Quando você abre um aplicativo, liga ou desliga assistentes, altera o que é permitido, ou permite ou retira as ferramentas de um complemento, um assistente conectado pelo comando de conexão do Studio é avisado em poucos segundos e pede a nova lista por conta própria. Um assistente que se conecta por endereço e token vê a mudança na próxima vez que pedir.

Trabalhos longos informam o andamento e podem ser interrompidos. Quando um assistente desiste de esperar por uma chamada longa, o Studio também deixa de esperar e pede ao aplicativo que pare. Uma alteração que já está sendo feita é concluída, nunca fica pela metade, por isso continua sendo uma etapa que você pode desfazer. As notas de andamento chegam aos assistentes que usam o servidor de linha de comando; pelo Studio, por enquanto, ainda não chegam.

## Veja também

- [Receitas para assistentes de IA](common:assistants-recipes): exemplos resolvidos, cada um com as ferramentas que chama.
- [Encontrar elementos por classe, nome ou propriedade](topic:find)
- [Ocultar, isolar e deixar elementos transparentes](topic:hide-and-isolate)
- [Configurações do BimCraft](topic:settings)
