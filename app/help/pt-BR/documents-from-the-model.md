---
title: Documentos a partir do modelo
summary: Escreva uma especificação ou uma descrição uma vez como modelo de documento, com campos para quantidades, propriedades e etiquetas e blocos de cálculo com unidades, e preencha-o a partir do IFC aberto como PDF ou documento do Word.
keywords: cálculo, cálculos, bloco de cálculo, fórmula, unidades, mathcad, documento, documentos, especificação, descrição, modelo de documento, markdown, relatório, word, docx, pdf, quantidades, tabela, porta, acabamentos, documentcad
from: 0f9cd450
---

## O que você vai fazer

Um modelo de documento é um texto em Markdown com campos entre chaves duplas. O BimCraft preenche os campos a partir do modelo IFC aberto (contagens, quantidades por tipo, propriedades, as suas [etiquetas](topic:tags-and-schedules)) e salva o resultado como PDF, documento do Word (.docx) ou Markdown.

## Passos

1. Abra um modelo IFC.
2. No painel esquerdo, em {{ui:Quantidades}}, abra {{ui:Documentos a partir do modelo}}.
3. Escolha um modelo: {{ui:Portas e ferragens}}, {{ui:Paredes, revestimentos e acabamentos}} ou {{ui:Exemplo de cálculo}}, ou {{ui:Carregar um modelo de documento (.md)…}} para o seu próprio.
4. Se o modelo lê etiquetas que o modelo ainda não define, clique em {{ui:Adicionar as etiquetas deste modelo de documento}}, depois etiquete os elementos em {{ui:Etiquetas}}.
5. Altere o texto como quiser e clique em {{ui:Mostrar o documento}}.
6. Clique em {{ui:PDF}} (escolha antes A4 ou Carta) ou em {{ui:Word (.docx)}}.

## O que você deve ver

- O documento preenchido abaixo dos botões, com as suas tabelas.
- Uma lista de avisos quando um campo não pode ser lido (uma etiqueta não definida, uma propriedade que o modelo não tem, um bloco que nunca é fechado); esse campo é impresso como `[?…]`.
- Páginas em PDF com o título do documento e "Página 1 de 3" no rodapé de cada página; tabelas longas continuam com a linha de cabeçalho.

## Campos

| Campo | Resulta em |
|---|---|
| `{{project}}`, `{{project description}}`, `{{file}}`, `{{date}}` | o nome e a descrição do projeto, o nome do arquivo, a data de hoje |
| `{{count IfcDoor}}` | quantas portas |
| `{{sum IfcWall NetSideArea}}` | um total, com a sua unidade |
| `{{calc [sum IfcWall NetSideArea] * 1.1 round 1 unit m²}}` | aritmética (`+ - * /` e colchetes) sobre termos entre colchetes: `[sum …]`, `[count …]` e, dentro de um each, `[qty Width]`. `round n` define as casas decimais, `unit` acrescenta uma unidade. Algo que não consegue ler, ou uma divisão por zero, imprime `[?…]` e gera um aviso |
| `{{qty IfcWall NetSideArea by Type}}` | uma tabela: uma linha por tipo, com a sua contagem e total, e uma linha de total |
| `{{table IfcDoor cols Mark, Type, Width, tag:Fire rating}}` | uma tabela, uma linha por elemento |
| `{{tag Finish}}` | em um laço, o valor do elemento; fora dele, todos os valores usados (Carvalho, Tinta) |
| `{{tags}}` | as definições de etiqueta como uma tabela |
| `{{#each IfcDoor}} … {{else}} … {{/each}}` | o texto uma vez por elemento; a parte depois de `{{else}}` quando não há nenhum |
| `{{#group IfcWall by Type}} … {{/group}}` | o texto uma vez por tipo, com `{{value}}`, `{{count}}`, `{{sum Length}}` e um `{{#each}}` simples dentro |

Dentro de `{{#each}}`: `{{name}}`, `{{type}}`, `{{storey}}`, `{{class}}`, `{{material}}`, `{{mark}}` (a Tag do IFC), `{{guid}}`, `{{n}}` (1, 2, 3 …), `{{prop Pset_DoorCommon.FireRating}}`, `{{qty Width}}` (o do próprio elemento, com a sua unidade).

Uma classe pode ser várias (`IfcDoor|IfcWindow`) ou todos os elementos (`*`). Restrinja qualquer uma delas com `where`: `{{#each IfcDoor where Fire rating >= 60}}`, `{{count IfcWall where Wall finish hasnot}}`. Os testes são `=`, `!=`, `~` (contém), `>`, `<`, `>=`, `<=`, `has` e `hasnot`; junte vários com `and`; coloque um valor com espaços entre "aspas". `sort Name` ordena um laço.

## Cálculos em um documento

Um bloco de cálculo determina valores, com unidades, a partir do modelo e de números que você digita, e os imprime como uma tabela no documento, no PDF e no arquivo do Word. Ele usa o mesmo motor do painel {{ui:Cálculos}}, então as unidades e as funções são as mesmas.

```
{{#calc Paint estimate}}
# a line starting with # is a note
wall_area = [sum IfcWall NetSideArea]
coats = 2
coverage = 10 m^2/L
litres = wall_area * coats / coverage to L
tins = ceil(litres / 5 L)
{{/calc}}
```

- Cada linha é um **nome**, um sinal de igual e uma **fórmula**. Uma fórmula pode usar os nomes acima dela, números com unidades (`6 m`, `10 m^2/L`, `5 kN/m`), `+ - * / ^`, colchetes, `to` para mostrar a resposta em outra unidade, e funções como `sqrt`, `min`, `max`, `round`, `ceil`, `floor`, `if`.
- **Termos entre colchetes leem o modelo**: `[count IfcDoor]`, `[sum IfcWall NetSideArea]`, com `where` como em qualquer lugar (`[count IfcDoor where Fire rating >= 60]`), e, dentro de um `{{#each}}`, o `[qty Width]` do próprio elemento. Uma quantidade entra com a unidade que o arquivo usa. Um campo `{{count IfcDoor}}` ou `{{sum …}}` dentro do bloco é preenchido primeiro e também funciona.
- A tabela tem o nome, a fórmula como você a escreveu e o resultado com a sua unidade. Somar metros a quilonewtons, um nome que não existe ou uma quantidade que o modelo não tem imprime `[?…]` naquela linha e aparece nos avisos; as demais linhas continuam funcionando.
- O título depois de `{{#calc` é opcional e é impresso acima da tabela. Um bloco nunca altera o modelo.

O modelo {{ui:Exemplo de cálculo}} tem uma estimativa de pintura, ferragens de porta e um bloco por porta que você pode alterar.

**Ainda não implementado:** ler as linhas das suas folhas de {{ui:Cálculos}} salvas a partir de um documento, um total entre as linhas por elemento de um each, e gráficos dos resultados.

## Tabelas e a especificação em um documento

`{{schedule doors}}` imprime uma tabela do modelo, no seu layout de escritório: `doors`, `windows`, `walls`, `rooms`, `floors`, `roomfinishes`, `wallfinishes`, `zonefinishes`, `finishtotals`, `layers`, ou o nome de uma configuração que você salvou em {{ui:Tabelas}}. `{{specification}}` imprime a especificação do projeto. Os modelos **Tabelas de desenho de trabalho** e **Especificação** os usam. Na prévia, clique em um número de uma tabela desse tipo para selecionar os elementos de onde ele vem. Veja [Organize, salve e exporte uma tabela](topic:schedule-layouts) e [Escreva a especificação a partir do modelo](topic:specification).

## Bom saber

- Um campo nomeia um item interno (Name, Type, Storey, Class, Material, Mark), uma etiqueta (`tag:Fire rating`, ou o seu nome), uma propriedade (`Pset_WallCommon.FireRating`) ou apenas o nome de uma propriedade (`NetSideArea`, `Width`): um nome simples lê o conjunto de cada elemento, com os conjuntos de quantidades primeiro, então `Width` em uma porta é a largura da porta, não a espessura de uma parede. Dentro de `where`, um nome simples lê o conjunto que a maioria dos elementos escolhidos tem.
- As quantidades são o que os conjuntos de quantidades do arquivo dizem (o BimCraft os grava para o que desenha); as unidades vêm das configurações de unidades do arquivo.
- As palavras dos campos (`count`, `sum`, `qty`, `by`, `cols`, `where`, `each`, `group` …) permanecem em inglês em todos os idiomas. Os modelos de exemplo estão em inglês.
- O texto do modelo nunca vira formatação: um nome com `*` ou `|` é impresso como está.
- Guarde um modelo que você alterou com {{ui:Guardar neste navegador}} (só este navegador o tem) ou com {{ui:Baixar o modelo de documento}}.
- O texto do PDF usa as fontes padrão do PDF: um caractere fora do texto da Europa Ocidental é impresso como "?", e a linha de status diz quantos foram.
- Modelos por especialidade ficam na Biblioteca (tipo Modelo de documento). Em Documentos a partir do modelo, escolha {{ui:Da Biblioteca…}}, selecione um, e o texto dele e as etiquetas que ele lê entram; edite como quiser. Publicar o seu próprio modelo na Biblioteca é o mesmo envio de qualquer outro item.
