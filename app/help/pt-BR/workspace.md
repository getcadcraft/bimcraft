---
title: A tela do BimCraft
summary: Um tour por cada barra, painel e botão, pelo seu nome na tela, e como a tela muda para cada tipo de arquivo.
keywords: tela, layout, painéis, barra de ferramentas, interface, ui, tour, painel de propriedades, navegador, barra do aplicativo
from: 272817ea
---

A tela do BimCraft tem uma barra no topo e três áreas abaixo dela: um painel à esquerda, a área central e o painel de {{ui:Propriedades}} à direita. O que aparece em cada área depende do que você abriu: um modelo IFC, um arquivo de projeto ou de família, um desenho ou uma pasta.

## A barra do aplicativo

A barra fina no topo pertence ao site do CadCraft, não ao próprio BimCraft. Da esquerda para a direita:

- A marca do CadCraft: leva à página inicial do CadCraft.
- O nome do aplicativo e um menu de versões. Na versão de equipe, ele mostra qual build você está executando e permite trocar para uma versão lançada.
- {{ui:Sobre o BimCraft}}: a página do aplicativo no site.
- {{ui:Configurações}}: as configurações próprias do BimCraft e as que todos os aplicativos compartilham. Veja [Configurações do BimCraft](topic:settings).
- {{ui:Tela cheia}}: alterna entre os modos de tela. Veja [Modos de tela](topic:workspace#screen-modes) abaixo.
- {{ui:Papel}} e {{ui:Modelo}}: os temas claro e escuro. A vista 3D e os desenhos 2D seguem o tema que você escolher.

## O painel esquerdo

O painel esquerdo sempre começa com **Abrir um arquivo ou pasta**:

- A área de soltar, {{ui:Escolha um arquivo ou solte aqui um arquivo ou pasta}}. Clique nela para escolher um arquivo, ou solte um arquivo ou pasta nela (ou em qualquer lugar da página).
- {{ui:Abrir uma pasta}}: escolhe uma pasta inteira de projeto. Veja [Abra uma pasta inteira de projeto](topic:open-project-folder).
- {{ui:Pastas recentes}}: aparece no Chrome e no Edge depois que você abre uma pasta pelo seletor de pastas ou soltando-a. Clique em {{ui:Reabrir}} e no nome da pasta para abri-la de novo, ou no pequeno × para esquecê-la.

Abaixo dele, seções aparecem conforme se aplicam:

| Seção | Quando aparece | O que há nela |
|---|---|---|
| {{ui:Alterações}} | Um modelo IFC está aberto | As suas edições não salvas, a mais recente primeiro, com {{ui:Desfazer}} e {{ui:Salvar como IFC}} |
| {{ui:Arquivo}} | Um modelo ou cartão de arquivo está aberto | Dados do arquivo: tamanho, esquema ou versão, projeto, autor, contagem de elementos |
| {{ui:Desenho}} | Um DWG ou DXF está aberto | Formato, unidades, contagens de entidades e de camadas, folhas, desenhos vinculados, equipamentos |
| {{ui:Pasta}} | Uma pasta está aberta | Contagens de arquivos e modelos, tamanho, problemas encontrados |
| {{ui:Voltar à pasta}} | Você abriu um arquivo a partir de uma pasta | Volta ao relatório da pasta |
| {{ui:Layers}} | Um desenho está aberto | Uma caixa de seleção por camada, com {{ui:Ligar todos}} e {{ui:Desligar todos}} |
| {{ui:Pavimentos}} | Um modelo IFC está aberto | Uma caixa de seleção por pavimento, o mais alto primeiro |
| {{ui:Elementos}} | Um modelo IFC está aberto | Quantos elementos de cada tipo o modelo tem (os 30 mais comuns) |

## A área central

A área central da tela mostra o arquivo aberto.

- **Vazia**: "Abra um modelo de edificação." com {{ui:Escolher um arquivo}} e {{ui:Abrir uma pasta}}, e uma breve descrição de cada formato.
- **Modelo IFC**: a vista 3D com uma barra de ferramentas no topo, em grupos nomeados, como os do aplicativo de desenho CadCraft, com o ícone de cada ferramenta acima do seu nome: {{ui:Arquivo}} ({{ui:Novo}}, {{ui:Abrir}} e {{ui:Salvar como IFC}}); {{ui:Editar}} ({{ui:Desfazer}}, {{ui:Refazer}}, {{ui:Copiar}}, {{ui:Colar}} e {{ui:Mais}}, veja [Copie, cole e duplique itens da biblioteca](topic:copy-paste)); {{ui:Modelo}} ({{ui:Unidades}} e {{ui:Desenhar}}); {{ui:Vista}} ({{ui:Ajustar}}, {{ui:Topo}}, {{ui:Frontal}}, {{ui:Lateral}}, {{ui:Arestas}}, {{ui:Espaços}}); {{ui:Biblioteca}} ({{ui:Biblioteca}}, {{ui:Equipamentos}}, {{ui:Atualizações}}, {{ui:Créditos}}); {{ui:Revisão}} ({{ui:Exibir}}, {{ui:Corte}}, {{ui:Caminhar}}, {{ui:Medir}}; veja [Corte um modelo IFC com um plano de corte](topic:section-plane)); e {{ui:Saída}} (renderização, vista ao vivo, VR, exportações, pintura e vistas salvas). Com {{ui:Desenhar}} ligado, a barra de Desenho abaixo dela tem a mesma aparência: {{ui:Vista}} (o nível e o tipo de planta), {{ui:Desenhar}}, {{ui:Editar}} e {{ui:Biblioteca}}. Um cubo de vista fica no canto inferior direito. Veja [Abra um modelo IFC e olhe em 3D](topic:open-ifc-model). {{ui:Configurações}}, {{ui:Geral}} escolhe ícones, rótulos ou ambos nesses botões, mostra ou oculta os nomes dos grupos, e clique com o botão direito na barra para organizar as suas ferramentas e grupos. Em uma janela estreita, a barra tira os nomes sob os seus ícones.
- **Arquivo de projeto ou de família**: o cartão do arquivo, com a imagem de visualização, as informações do projeto e os arquivos vinculados. Veja [Leia um arquivo de projeto ou de família](topic:read-rvt-file).
- **DWG ou DXF**: uma fileira de abas ({{ui:Modelo}}, depois uma por folha, depois {{ui:Equipamentos}} quando o desenho tem equipamentos etiquetados, {{ui:3D}}, {{ui:Ajustar}} e {{ui:Vista de impressão}}), o desenho, e as coordenadas X e Y ao vivo em um canto. Veja [Veja um desenho DWG ou DXF](topic:view-dwg) e [Veja um desenho DWG ou DXF em 3D](topic:dwg-in-3d).
- **Pasta**: o relatório da pasta, com a caixa {{ui:Comece aqui}} e tabelas de modelos, vínculos, modelos IFC e desenhos. Veja [Abra uma pasta inteira de projeto](topic:open-project-folder).

A **linha de status** na parte inferior da área central informa o que o BimCraft está fazendo ("Lendo o modelo…", "Construindo a geometria: 1200 de 5400 elementos") e o que deu errado, em vermelho, quando algo falha. Mensagens de sucesso desaparecem após alguns segundos.

## O painel de Propriedades

O painel direito mostra:

- Para um modelo IFC: o elemento em que você clicou, com o seu nome, tipo, etiqueta, GlobalId e cada conjunto de propriedades. Valores que você pode alterar parecem botões. Veja [Campos do painel de Propriedades](topic:properties-panel).
- Para um desenho: como se mover, os desenhos vinculados e imagens do desenho e se cada um foi encontrado, e uma lista do que ainda não é desenhado.
- Para um cartão de arquivo ou uma pasta: uma breve nota sobre o que abrir em seguida.

## Em uma tela pequena

Quando a janela é mais estreita que a tela de um notebook, o BimCraft empilha as suas áreas: a área central no topo, e os painéis embaixo. Role a página para alcançar os painéis. Em um celular eles formam uma só coluna; em um tablet, duas.

## Modos de tela

O botão {{ui:Tela cheia}} na barra do aplicativo, ou {{key:Ctrl+Shift+F}} em todas as plataformas, alterna entre três modos:

1. Normal.
2. Tela cheia, com as barras ainda visíveis.
3. Tela cheia com a barra do aplicativo oculta. Mova o ponteiro para a borda superior, ou toque ali, para trazê-la de volta.

Pressione {{key:Esc}} para voltar ao normal. Navegadores sem suporte a tela cheia (como no iPhone) alternam apenas entre normal e barras ocultas.

## Relacionados

- [Teclas e mouse](topic:keyboard)
- [Arquivos que o BimCraft abre e salva](topic:files)
