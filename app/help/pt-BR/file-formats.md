---
title: O que o BimCraft lê de cada formato
summary: Exatamente o que o BimCraft lê dos arquivos IFC, de projeto e de família, DWG e DXF, e o que ele deixa de lado.
keywords: formatos, ifc, ifc2x3, ifc4, rvt, rfa, rte, rft, dwg, dxf, dgn, ifczip, versões, compatibilidade, o que é lido
from: 2df1a0b8
---

## IFC

| Lê | Detalhes |
|---|---|
| Geometria | Cada elemento com forma, colorido como o arquivo diz. Ambientes e espaços são desenhados transparentes e ocultos no início |
| Pavimentos | Pavimentos da edificação em ordem de elevação, e quais elementos ficam em cada um. Elementos em nenhum pavimento são agrupados como "Fora de pavimento" |
| Contagem de elementos | Quantos elementos de cada tipo (paredes, portas, lajes…), mostrados em {{ui:Elementos}} |
| Dados do projeto | Nome do projeto, nome longo e fase; esquema; o programa que exportou, o autor e a data de exportação, do cabeçalho do arquivo |
| Dados dos elementos | Nome, tipo, tipo de objeto, etiqueta, descrição, GlobalId; cada conjunto de propriedades e de quantidades no elemento e no seu tipo |

Editável: nome, tipo de objeto, etiqueta, descrição e valores únicos de propriedade. Salvo como um novo arquivo IFC. Os esquemas IFC2X3, IFC4 e IFC4X3 abrem, lidos pelo próprio motor IFC do BimCraft; o que ele ainda não consegue desenhar é listado em **Ainda não desenhado** no painel {{ui:Arquivo}}. O modelo é movido para a origem ao abrir, então um modelo posicionado longe dela ainda aparece no centro da tela. `.ifczip` e `.ifcxml` não abrem.

## Arquivos de projeto e de família

`.rvt` projetos, `.rte` modelos de projeto, `.rfa` famílias e `.rft` modelos de família.

| Lê | Detalhes |
|---|---|
| Informações do arquivo | Versão e build, compartilhamento, caminho do modelo central, caminho do último salvamento, nome do usuário, idioma, GUID do documento |
| Informações do projeto | Os campos do próprio projeto (nome, número, cliente, endereço, situação…), sem os padrões de novo projeto |
| Informações da família | Nome da família, categoria, versão, última atualização, e os seus parâmetros por grupo |
| Vínculos | A lista de modelos vinculados, vínculos CAD, imagens e tabelas de chaves que o arquivo aponta |
| Imagem de visualização | A miniatura salva no arquivo |

Não lidos: o modelo 3D, os elementos, as vistas, as folhas e as tabelas. Eles são guardados em um formato não documentado. O BimCraft lê apenas algumas dezenas de quilobytes de cada arquivo, então o tamanho do arquivo quase não importa.

## .pln, .pla, .tpl e .bpn (arquivos de projeto)

Ainda não lidos: o BimCraft informa isso quando você abre um deles. Exporte IFC para o modelo e DWG para os desenhos; veja [Abra arquivos de projeto .pln e .pla](topic:pln-project-files).

## DWG e DXF

| Lê | Detalhes |
|---|---|
| Espaços | Espaço modelo e cada folha (layout), na ordem das abas |
| Viewports | As viewports de cada folha, com a sua escala, rotação e camadas congeladas |
| Camadas | Nome, cor, ligada ou desligada, congelada, flag de plotagem e espessura de linha |
| Objetos | Linhas, polilinhas, arcos, círculos, elipses, splines, hachuras e sólidos, texto e texto de múltiplas linhas, blocos e atributos, cotas, linhas de chamada e multichamadas, tabelas, pontos, imagens |
| Desenhos vinculados | Desenhados onde são inseridos, quando os seus arquivos são encontrados |
| Imagens | Desenhadas a partir dos arquivos de imagem quando encontrados (PNG, JPEG, GIF, BMP, WebP; não TIFF) |
| Etiquetas de equipamentos | Etiquetas de itens de serviço de alimentação (atributos `KCL-ITEM`), para a tabela de equipamentos |

Qualquer outra coisa é contada em **Ainda não desenhado**, nunca adivinhada. Os formatos DWG do AutoCAD 2000 a 2018 são os verificados (arquivos R13 e R14 são aceitos também, mas nenhum estava no conjunto de testes; DWGs mais antigos não abrem); o painel {{ui:Desenho}} mostra o código do formato (como AC1032). Arquivos DXF de todas as versões abrem, inclusive R12. Ambos são lidos pelos leitores do próprio BimCraft, nesta guia. Um desenho que você abriu nunca é salvo de volta; as plantas, elevações e cortes do próprio BimCraft podem ser salvos como novos arquivos DWG ou DXF: veja [Salvar uma planta, elevação ou corte como DWG ou DXF](topic:save-dwg-dxf).

## Em uma pasta

| Tipo | Extensões | No relatório |
|---|---|---|
| Modelos | `.rvt` `.rfa` `.rte` `.rft` | Agrupados com cópias de segurança numeradas, verificados, cartão lido, vínculos conferidos |
| IFC | `.ifc` | Listados; abrem em 3D |
| CAD | `.dwg` `.dxf` `.dgn` | Listados com os modelos que os vinculam; DWG e DXF abrem em 2D, DGN não |
| Sobras | `.dwl` `.dwl2` `.bak` `.err` `.log` `.tmp` `.sv$` `.ac$` `.lck` `.slog` | Listadas em **Separados** |
| Pastas de manutenção | `*_backup`, `*_log`, `Revit_temp`, pastas ocultas | Listadas em **Separados**, não lidas |

Veja [Relatório da pasta: funções, situações e vínculos](topic:folder-roles).
