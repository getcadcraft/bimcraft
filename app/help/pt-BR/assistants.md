---
title: Deixe um assistente de IA trabalhar com o seu modelo
summary: Ative os assistentes em Configurações para que um assistente ou script possa localizar elementos, ler as suas propriedades, isolá-los na vista e desenhar paredes, portas, janelas, pisos, níveis, linhas de eixo, pilares, vigas, sapatas, escadas, telhados, fundações, fachadas-cortina, rampas, guarda-corpos, tubulações, dutos e equipamentos. Desligado até você ativá-lo.
keywords: IA, assistente, mcp, script, automação, bimcraftControl, ponte de script, console, pilares, escadas, telhados, fundações, fachadas-cortina, rampas, guarda-corpos, tubulações, dutos, equipamentos, ambientes, studio, localizar elementos, isolar, propriedades, permissões, desconectar, atividade, desenhar paredes, adicionar portas, adicionar janelas, níveis, eixos, pisos, desfazer, salvar, linha de comando, cli, sem janela, usar com assistentes de IA
from: be5df011
---

## O que você vai aprender

Como deixar um assistente de IA (qualquer assistente que fale MCP) olhar o modelo IFC aberto e desenhar nele, o que ele pode e o que não pode fazer, e como interrompê-lo.

## O que um assistente pode fazer no BimCraft

| Ele pede para | O que acontece | Precisa de |
|---|---|---|
| Localizar elementos | Ele recebe uma lista de elementos por classe, pavimento, nome ou valor de propriedade, como faz **Localizar** | Leitura |
| Ler propriedades | Ele recebe os atributos, o tipo, os conjuntos de propriedades e as quantidades de um elemento, como **Propriedades** os mostra | Leitura |
| Descrever o modelo, listar paredes | Ele recebe os níveis, as paredes, portas, janelas, ambientes, pisos, linhas de eixo e pilares, e as extremidades, o tipo e a altura de cada parede | Leitura |
| Isolar, tornar transparente, ocultar ou exibir | A vista 3D muda como se você tivesse usado o menu {{ui:Exibir}} | Alterar a vista e desenhar |
| Desenhar paredes, portas, janelas, pisos, níveis ou linhas de eixo | O modelo muda como se você tivesse usado as ferramentas de {{ui:Desenhar}}: as paredes se unem, e os ambientes, pisos e telhados acompanham | Alterar a vista e desenhar |
| Alterar um nome ou um valor de propriedade | O Nome, a Descrição, o Tipo de objeto ou a Etiqueta de um elemento, ou um valor de propriedade. Um valor que ele compartilha com outros elementos é copiado para ele antes; um valor do tipo só muda quando o assistente indicar, porque todo elemento daquele tipo acompanha | Alterar a vista e desenhar |
| Posicionar pilares, vigas, sapatas, estacas, escadas, telhados, planos de telhado, fundações, fachadas-cortina, rampas, guarda-corpos, trechos de tubulação e de duto, equipamentos MEP | O mesmo que as ferramentas de {{ui:Build}}, Estrutura e MEP posicionam: pilares e vigas de concreto, madeira ou perfil de aço até o nível acima; sapatas isoladas e blocos de estacas com suas estacas; uma escada com seus guarda-corpos e o vão na laje do pavimento acima; um telhado de quatro águas, de duas águas ou de uma água sobre as paredes; uma fundação sob elas; um trecho com suas conexões no seu sistema; um equipamento com suas portas. `building_elements_list` devolve cada elemento posicionado com o seu GlobalId | Alterar a vista e desenhar |
| Nomear e numerar ambientes | `rooms_list` dá a cada ambiente formado pelas paredes a sua área; `room_set` altera o nome ou o número, como faz {{ui:Propriedades}} | Leitura; alterar a vista e desenhar para definir |
| Mover, excluir, alterar paredes, portas e janelas | Os elementos são movidos ou excluídos junto com o que hospedam; paredes desenhadas com as ferramentas de {{ui:Desenhar}} mudam pelas extremidades ou pelo tipo, portas e janelas pela posição, tamanho ou tipo, e os ambientes e as uniões acompanham | Alterar a vista e desenhar |
| Montar, organizar e ler uma tabela | "Uma tabela de portas por pavimento, com resistência ao fogo e ferragens": o assistente nomeia a tabela, as suas colunas (uma propriedade ou etiqueta vira uma coluna) e o seu agrupamento; o BimCraft a preenche com o modelo e a organiza, tirando do padrão do escritório o que o assistente não informou. A configuração entra na sua lista de {{ui:Tabelas}}. Cada linha devolvida nomeia os seus elementos, para que ele possa selecioná-los | Leitura para ler; alterar a vista e desenhar para salvar uma configuração |
| Exportar uma tabela | CSV, Excel ou texto separado por tabulação para colar no Google Planilhas (nada é enviado ao Google) | Exportar |
| Ler e definir acabamentos de ambientes | Os tipos de acabamento, o piso, a parede e o forro de cada ambiente, as zonas; áreas, quantidades de peças e volumes de substrato então vêm das tabelas de acabamento | Leitura; alterar a vista e desenhar para definir |
| Selecionar elementos, desfazer os próprios passos | Os elementos são escolhidos na vista; o último passo dele é desfeito | Alterar a vista e desenhar |
| Salvar | Um novo arquivo IFC com todas as alterações, como faz {{ui:Salvar como IFC}} (o original nunca é alterado) | Salvar |
| Exportar USD | Os modelos abertos como OpenUSD (.usda, .usdc ou .usdz), como {{ui:USD}} na barra de ferramentas os grava | Exportar |
| Renderizar uma imagem, executar a fila de renderização | Uma imagem da vista 3D, como a caixa {{ui:Renderizar}} a faz com as suas configurações de renderização, a menos que ele peça outras; ou imagens de alta qualidade acrescentadas à fila da caixa e renderizadas uma após a outra (a fila precisa de WebGPU). Nada no modelo muda ([Renderizar uma imagem](topic:render)) | Exportar |

Cada alteração feita por um assistente é um passo em **{{ui:Alterações}}**, com o nome "Assistente: …" (por exemplo "Assistente: adicionar 4 paredes"), então {{key:Mod+Z}} desfaz toda a ação dele, e você vê de quem foi cada passo. Na janela, ele não pode abrir arquivos: você abre o modelo, e ele trabalha com o que estiver aberto.

## Ative

Os assistentes chegam ao BimCraft pelo CadCraft Studio no seu computador; o navegador comum não tem como entrar.

1. Abra {{ui:Configurações}} e escolha a guia **BimCraft**.
2. Em **Assistentes**, marque **Permitir que assistentes de IA e scripts usem o BimCraft**.
3. **Leitura** já vem marcada para você. Marque também **Alterar a vista e desenhar** se o assistente puder isolar e ocultar elementos e desenhar, e **Salvar** se ele puder salvar o modelo como um novo arquivo.
4. Conecte o assistente no Studio (o Studio mostra o endereço e as configurações a colar nele).

## Enquanto um assistente está conectado

Uma nota no topo do painel direito diz qual assistente está conectado e o que ele pode fazer. Clique em {{ui:Desconectar}} para encerrar a sessão dele imediatamente; ele precisa se conectar de novo para continuar.

**Atividade**, em **Assistentes** nas Configurações, lista cada chamada feita pelo assistente, da mais recente para a mais antiga, com a indicação de ter funcionado ou não.

:::tip
Peça com palavras simples, por exemplo "isole as paredes externas do Nível 1", "quais portas não têm resistência ao fogo?" ou "desenhe um ambiente de 6 por 4 metros no Nível 1 com uma porta na parede sul". O assistente localiza os elementos e os mostra na sua vista, ou os desenha.
:::

## Sem janela: scripts e linha de comando

As mesmas ferramentas de desenho funcionam em arquivos IFC das pastas que você indicar, sem nenhuma janela aberta: o servidor MCP e a linha de comando do CadCraft podem iniciar uma nova edificação ou abrir um arquivo IFC, descrevê-lo, adicionar paredes, portas, janelas, pisos, níveis, linhas de eixo, pilares, vigas, sapatas, estacas, escadas, telhados, fundações, fachadas-cortina, rampas, guarda-corpos, trechos de tubulação e de duto e equipamentos, desfazer e salvá-lo como um novo arquivo `.ifc`. Cada ferramenta recebe os mesmos argumentos na janela e fora dela; o único extra é `doc`, o modelo sobre o qual ela trabalha. Quatro outras ferramentas servem a scripts: `ifc_batch` executa até 200 passos de edição como um só (tudo ou nada: um desfazer desfaz o lote inteiro, e um passo recusado desfaz os demais e informa qual passo foi); `ifc_describe` lista os níveis e cada parede com as suas portas e janelas; `ifc_render_png` grava uma imagem de verificação com sombreamento simples do modelo (sem materiais, texturas ou sombras) sem nenhuma janela; `usd_export` grava `.usda`, `.usdc` ou `.usdz`. Na linha de comando, `cadcraft bim script.json --from model.ifc -o out.ifc` executa um script de passos, e `--usd`, `--png` e `--plan` gravam um arquivo USD, uma imagem ou uma planta da mesma execução. Você decide quais pastas ele pode usar e se pode alterar ou salvar algo.

## A partir de um script na página: `window.bimcraftControl`

A página traz as mesmas ferramentas como `window.bimcraftControl`, o canal que o Studio usa. Um script que você executa no console do navegador (ou um favorito seu) pode chamá-lo quando os assistentes estiverem ativados nas Configurações; enquanto estiverem desativados, ele recusa todas as chamadas. Ele recebe as mesmas mensagens que um assistente envia (JSON-RPC 2.0):

```
const ask = (method, params) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method, params }, 'my-script');
const { result } = await ask('tools/list', {});
await ask('tools/call', { name: 'columns_add', arguments: { points: [[0, 0], [6000, 0]], width: 400 } });
```

- `tools/list` é o contrato da versão que você executa: o nome de cada ferramenta, o que ela faz e os argumentos que recebe. Leia-o quando o seu script começar, em vez de manter uma cópia, porque as ferramentas são acrescentadas de versão em versão. Os mesmos nomes e argumentos funcionam no servidor MCP e na linha de comando do CadCraft.
- O que as permissões permitem é o mesmo que para um assistente: **Leitura**, **Alterar a vista e desenhar**, **Salvar**, **Exportar**.
- Cada chamada é um passo em **{{ui:Alterações}}** chamado "Assistente: …", e aparece em **Atividade**.
- As unidades são milímetros; os pontos são `[x, y]` na planta do nível, com alturas acima do nível.

## Desative

Desmarque **Permitir que assistentes de IA e scripts usem o BimCraft**. Todo assistente é desconectado imediatamente, e a configuração fica guardada para a próxima vez.

## Veja também

- [Receitas para assistentes de IA](common:assistants-recipes): exemplos práticos, cada um com as ferramentas que chama.
- [Localizar elementos por classe, nome ou propriedade](topic:find)
- [Ocultar, isolar e tornar transparentes os elementos](topic:hide-and-isolate)
- [Configurações do BimCraft](topic:settings)
