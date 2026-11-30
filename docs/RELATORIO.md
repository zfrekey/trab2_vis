# Trabalho 2 de Visualização de Dados

**Órbita: uma história em lançamentos, um sistema de visual analytics sobre lançamentos espaciais**

Filype Abreu, Felipe Gomes e Lucas Paixão

---

## 1. Introdução

Desde o Sputnik 1, em 1957, o mundo fez mais de 7 mil lançamentos orbitais. No começo, só duas potências lançavam. Hoje há vários países e empresas privadas, e o ritmo nunca foi tão alto. O **Órbita** usa os dados do GCAT e a geometria do world-atlas para mostrar essa mudança: quem lança, quanto lança, com que resultado e de onde.

**Público:** estudantes e pessoas curiosas sobre tecnologia e história, sem conhecimento técnico de astronáutica. O próprio sistema traz um bloco "Como usar" e uma janela "Sobre os dados" com perguntas, fontes e limitações.

**Motivação:** em uma tabela com milhares de linhas, perguntas simples como "quem lançava mais nos anos 1980?" exigem filtrar, agrupar e comparar. Vistas coordenadas deixam essas perguntas diretas.

**Escopo:** cinco vistas coordenadas em D3.js, alimentadas por sete consultas SQL no DuckDB-Wasm, sobre dados que passam por junção de tabelas e por atributos derivados criados no navegador.

**Perguntas de análise:**

- **P1.** Como o protagonismo mudou ao longo das décadas?
- **P2.** O que explica o aumento recente de lançamentos?
- **P3.** Os lançamentos ficaram mais confiáveis com o tempo?
- **P4.** De onde se lança e como isso mudou?

---

## 2. Dados e tarefas

### 2.1 Fonte e atributos

Os dados principais vêm do **GCAT** (*General Catalog of Artificial Space Objects*, de Jonathan McDowell), em três arquivos ligados por chave: lançamentos, operadores e bases. O snapshot é de 17/10/2026, e a geometria do mapa vem do **world-atlas**. O dado é tabular: cada item é um lançamento.

| Atributo | Tipo | Uso no sistema |
|---|---|---|
| Ano (da data de lançamento) | Temporal, 1957 a 2026 | Eixo X, brush e blocos de 3 anos |
| Operador, ligado ao país | Categórico | **Ator** (EUA, URSS/Rússia, China, Europa, Japão, Índia, Outros) |
| Classe do operador | Categórico | **Setor** (Comercial, Civil, Militar) |
| Código do lançamento | Categórico | Resultado e fração de sucesso |
| Base, ligada a latitude e longitude | Espacial | Posição das bases no mapa |

### 2.2 Preparação

Toda a preparação é feita no navegador, em SQL, quando o DuckDB carrega os arquivos:

- **Filtro orbital.** Dos 76.005 registros do GCAT, ficam os 7.196 lançamentos orbitais.
- **Junções.** Cada lançamento é ligado ao seu operador e à sua base. Só 1 lançamento fica sem base e 4 sem operador.
- **Ator derivado do país do operador.** URSS e Rússia formam um só ator, porque são o mesmo programa (bases e foguetes como a Soyuz); separar criaria uma queda artificial em 1991. Países europeus viram **Europa** e atores de baixo volume viram **Outros**, o que limita a paleta a 7 cores.
- **Setor derivado** da classe do operador no GCAT (B, C e D).
- **Resultado em categorias** a partir do código: sucesso (6.640), falha (424), parcial (115), explosão na plataforma (11) e aborto (6).
- **Fração de sucesso:** sucesso vale 1, falha vale 0 e o parcial vale a fração do GCAT (por exemplo, 0,8). Explosão na plataforma e aborto ficam fora da taxa, porque o foguete nem voou.

### 2.3 Limitações

- O GCAT é mantido por uma pessoa e suas classificações podem mudar.
- "País" pode ser base, operador ou cliente. Usamos o operador nos gráficos e a base no mapa.
- Os agrupamentos (URSS/Rússia, Europa, Outros) escondem diferenças entre países. O painel de detalhe mostra os operadores reais de cada ator.
- A classe comercial, civil ou militar é a do GCAT, e empresas estatais podem aparecer como comerciais.
- "Sucesso" é propulsivo: o foguete chegou à órbita, mesmo que a carga tenha falhado depois.

### 2.4 Tarefas

| Tarefa | Pergunta | Como o sistema apoia |
|---|---|---|
| T1. Acompanhar a tendência no tempo | P1, P2 | Linha do tempo com marcos históricos |
| T2. Comparar atores e setores | P1, P2 | Linhas por ator ou setor, ranking, botões de cor |
| T3. Selecionar um período | todas | Brush; todas as vistas respondem |
| T4. Comparar a composição dos resultados entre períodos | P3 | Gráfico de resultados em blocos de 3 anos |
| T5. Localizar e comparar bases | P4 | Mapa com área proporcional ao volume |
| T6. Consultar um ator ou setor e valores exatos | todas | Seleção por clique, detalhe e tooltip |

---

## 3. Interface e decisões de design

A página abre com o título, instruções "Como usar" e uma barra de estado com os campos do período e os filtros ativos. Em telas largas, a linha do tempo ocupa a área principal à esquerda, os filtros ficam em uma coluna fixa à direita, e resultados e detalhe dividem a linha seguinte; o mapa fica abaixo. Em telas estreitas, os cartões passam para uma coluna e o painel de filtros deixa de ser fixo. A hierarquia prioriza visão geral, controles acessíveis e detalhes sob demanda.

### 3.1 Vistas

| Vista | Marcas e canais | Decisão e alternativa descartada |
|---|---|---|
| **Linha do tempo** | Linha; posição (ano e quantidade) e cor (ator ou setor) | Linhas em vez de áreas empilhadas, para comparar séries pequenas pela posição. Segmentos retos, porque uma curva suave sugeriria valores que não existem; anos sem lançamento são preenchidos com zero para manter as séries contínuas. O eixo Y começa em zero e o eixo X cobre sempre 1957 a 2026. Linhas tracejadas marcam cinco marcos históricos. |
| **Ranking** | Comprimento da barra (volume) e texto (taxa de sucesso) | Mostra o número exato que o gráfico de linhas não dá. Os atores presentes no recorte aparecem sem exigir uma busca; cada linha também é um controle clicável para selecionar o ator. |
| **Resultados** | Barras em dois painéis, em blocos de 3 anos; cor por resultado | Porcentagem em vez de contagem, porque os volumes variam muito entre períodos; as quantidades ficam no tooltip. Blocos de 3 anos reduzem o ruído. |
| **Mapa** | Posição (base) e área do círculo (volume); cor neutra | Raiz quadrada para a área, e não o raio, ser proporcional. A cor é neutra para não confundir "onde" com "quem". |
| **Detalhe do ator** | Minilinha anual, ano de pico e cinco principais operadores | Escala própria por ator: mostra a forma da curva, não compara atores. Recupera o que os agrupamentos escondem. |

### 3.2 Coordenação e cores

Todas as vistas compartilham um estado: **período** (campos de ano ou brush), **ator**, **setor** e **cor da linha do tempo**. Cada mudança válida refaz as consultas e redesenha as vistas. A resposta visual segue regras fixas:

- **A seleção destaca e o resto esmaece.** A linha do ator selecionado fica grossa e as outras perdem opacidade, mas mantêm a cor.
- **As cores são consistentes por categoria.** Atores e setores mantêm cores próprias nos gráficos correspondentes; resultados usam uma paleta semântica e o mapa permanece neutro. Laranja destaca seleções nos controles, enquanto o brush usa cinza translúcido.
- **O filtro de setor vale para ranking, resultados, mapa e detalhe.** Na linha do tempo com cor por setor ele destaca a categoria; com cor por ator, restringe os atores apresentados.
- **O período é sincronizado entre campos e brush.** Digitar ou ajustar os anos atualiza as vistas automaticamente; mover o brush atualiza os campos. A barra superior também identifica ator e setor ativos, e o status do ator selecionado recebe o mesmo destaque escuro do rótulo do período.
- **A seleção de ator não remove o restante do ranking.** Ela destaca a linha correspondente e filtra resultados, mapa e detalhe. A lista mantém os outros atores como referência para comparação.
- **"Limpar filtros" fica no cabeçalho do painel de filtros** e restaura o período completo, remove ator e setor selecionados. O painel permanece visível durante a rolagem em telas largas.

### 3.3 Trade-offs

- A porcentagem facilita comparar períodos, mas esconde que os blocos antigos têm poucos lançamentos.
- Agrupar atores deixa 7 cores legíveis, mas esconde diferenças entre países.
- A **curva de aprendizado** (lançamentos acumulados contra taxa de sucesso, por ator) estava no plano e foi trocada pelo gráfico de resultados, mais simples para o público leigo. O custo é que P3 fica respondida por períodos, e não pela experiência de cada ator.

### 3.4 Orientação e redução de atrito

- **Instruções no próprio dashboard.** O bloco "Como usar" explica os controles principais; junto ao ranking, uma dica indica que se clica em um ator para filtrar. A descrição do panorama orienta a arrastar a seleção e suas bordas.
- **Filtro de período direto e sincronizado.** Os anos inicial e final são editáveis na barra superior e aplicam o filtro automaticamente, sem botão "Aplicar". O brush continua disponível como alternativa visual e mantém os mesmos valores. Os limites vêm do intervalo da base; anos inválidos e início posterior ao fim são sinalizados sem aplicar o filtro.
- **Filtros agrupados e ação de limpeza próxima.** A seleção de setor e a ordenação ficam junto ao ranking, dentro do painel "Filtros"; "Limpar filtros" está no canto superior direito desse painel. Em desktop, o painel fica fixo à direita durante a rolagem; em telas menores, retorna ao fluxo vertical para preservar espaço.
- **Total contextualizado.** Abaixo do ranking, "Lançamentos totais" mostra a soma dos atores listados. A soma acompanha período e setor, mas não muda ao selecionar um ator, pois o ranking continua exibindo a lista completa.
- **Leitura em foco mais clara.** O detalhe separa "Ator em foco" e "Setor em foco", mostra o período ativo, uma série anual do ator, o ano de pico e os operadores de origem. Mensagens explícitas aparecem quando não há uma seleção.
- **Menos elementos concorrentes.** O painel de comparação entre lançamentos e objetos em órbita foi retirado da interface; o CSV correspondente permanece arquivado, mas não é carregado pelo dashboard.

---

## 4. Implementação

A base é o código da disciplina: **Vite**, **D3.js v7** e **DuckDB-Wasm**. Não há servidor de aplicação: o Vite só entrega os arquivos, e o carregamento, a preparação e as consultas acontecem no navegador. Não usamos bibliotecas de visualização de alto nível; além de D3 e DuckDB, só o `topojson-client`, que converte a geometria do mapa.

```text
src/
├── main.js                     # layout, controles e ciclo de atualização
├── state/store.js              # estado compartilhado (período, ator, setor, cor)
├── data/launchesRepository.js  # tabelas e consultas SQL
├── views/charts.js             # as cinco vistas em D3
└── shared/                     # DuckDB, paleta e estilos
```

| Consulta | O que faz (SQL, resumo) | Vista |
|---|---|---|
| `getSummary` | total, primeiro e último ano, taxa média | Cabeçalho e período inicial |
| `getTimeline` | `count(*)` por ano e por ator ou setor | Linha do tempo |
| `getRanking` | `count(*)` e `avg(success_fraction)` por ator no período e setor | Ranking e total de lançamentos |
| `getOutcomeComposition` | `count(*)` por ano e resultado | Resultados |
| `getSites` | `count(*)` por base, com coordenadas válidas | Mapa |
| `getActorDetail` | `count(*)` por ano do ator | Minilinha do detalhe |
| `getActorOrigins` | cinco operadores que mais lançaram no ator | Lista de operadores |

O total exibido abaixo do ranking é a soma dos lançamentos retornados por `getRanking`; essa consulta considera período e setor, mas não o ator selecionado. Assim, a seleção de ator não altera a contagem nem esconde os demais atores.

Os filtros usam `? IS NULL OR coluna = ?`: com valor nulo o filtro é ignorado, então uma consulta serve com ou sem filtro, e os valores sempre entram como parâmetros. O arquivo OWID permanece arquivado em `public/data/`, mas não é carregado pelo dashboard atual.

**Fluxo.** Um clique, uma alteração válida nos campos do período ou o fim de um brush chama `setState` no store. Os campos são sincronizados quando o brush muda; entradas fora dos limites ou com início posterior ao fim recebem uma mensagem de validação e não atualizam os gráficos. O `main.js` dispara as consultas em paralelo e, quando voltam, redesenha as vistas com D3. Três cuidados: o brush só atualiza ao soltar o mouse, para não refazer as consultas a cada pixel; cada atualização tem um número, e respostas antigas são descartadas se o filtro mudou no meio; e as contagens que voltam como `BigInt` são convertidas para `Number` antes de chegar às escalas.

---

## 5. Exemplos de uso

Os números foram conferidos no sistema e nas mesmas consultas SQL.

### 5.1 Percurso 1: quem puxou cada era? (P1)

**Ação 1:** na linha do tempo, com cor por ator, arrastar o brush de 1957 a 1991.

**Resultado:** ficam 3.557 lançamentos. A URSS/Rússia lidera com 2.392, seguida dos EUA com 1.003; os outros atores somam 162. O pico da URSS/Rússia é em 1982 (108 lançamentos) e o dos EUA, em 1966 (71).

![Brush de 1957 a 1991](img/p1a-1957-1991.png)

**Ação 2:** limpar os filtros e arrastar o brush de 2010 a 2026.

**Resultado:** o ranking se inverte. Dos 2.337 lançamentos, os EUA têm 907, a China 664 e a URSS/Rússia 356. A China, quase ausente antes (34 até 1991), faz 583 só de 2015 em diante.

![Brush de 2010 a 2026](img/p1b-2010-2026.png)

**Resposta:** o protagonismo passou de uma disputa dominada pela URSS para um cenário liderado pelos EUA, com a China em segundo e a Rússia bem menor.

### 5.2 Percurso 2: o aumento recente (P2)

**Ação 1:** limpar os filtros e trocar a cor para "Que setor".

**Resultado:** o Militar domina a primeira metade da história (3.407 lançamentos até 2009, contra 652 comerciais). O Comercial sobe depois dos marcos do Falcon 9 (2015) e da Starlink (2019): de 2015 a 2026, 1.388 dos 1.940 lançamentos (cerca de 72%) são comerciais.

![Linha do tempo por setor](img/p2a-por-setor.png)

**Ação 2:** filtrar o setor Comercial, voltar a cor para "Quem lança" e clicar em EUA.

**Resultado:** os EUA têm 1.217 lançamentos comerciais, de 18 em 2015 a um pico de 177 em 2025. O detalhe lista os operadores: SpaceX com 711 (cerca de 58%), ULA com 149 e Boeing com 61. A China é a segunda no setor, com 407.

![Setor Comercial e ator EUA](img/p2b-comercial-eua.png)

**Resposta:** o aumento recente coincide com a maior participação do setor comercial, sobretudo nos EUA, e com a expansão da SpaceX. A versão atual do dashboard não compara a quantidade de objetos por lançamento.

### 5.3 Percurso 3: confiabilidade e geografia (P3 e P4)

**Ação 1:** arrastar o brush de 1957 a 1970 e olhar resultados e mapa. **Ação 2:** limpar e arrastar de 2010 a 2026.

**Resultado:** o sucesso é de 81,1% dos 1.094 lançamentos de 1957 a 1970 (falhas: 15,7%) e sobe para 95,0% dos 2.337 de 2010 em diante (falhas: 3,8%). No mapa, as bases líderes até 1970 são Vandenberg (310), Baykonur (274), Cabo Canaveral (194) e Plesetsk (161). De 2010 em diante, Canaveral (445) e Vandenberg (274) seguem no topo, mas as bases chinesas Jiuquan (253) e Xichang (182) entram entre as cinco maiores.

![Resultados em 1957–1970 (esquerda) e em 2010–2026 (direita)](img/p3-resultados.png)

**Ação 3:** com o brush em 1957–1970, 1971–1991 e 1992–2026, ler a taxa de sucesso da URSS/Rússia no ranking.

**Resultado:** a taxa é de 83,7%, 96,1% e 96,0%.

**Resposta:** os lançamentos ficaram bem mais confiáveis, e a melhora aparece também dentro de um mesmo ator. A geografia mudou: as bases americanas e soviéticas dominavam o começo, e hoje a China tem duas bases entre as maiores. Em 1957 a 1970 há poucos lançamentos por bloco, então as porcentagens daquele período pedem cuidado.

---

## 6. Discussão final

**Como o sistema atende às tarefas.** As quatro perguntas foram respondidas com poucas ações. O mais útil foi o estado compartilhado: o brush muda ranking, resultados, mapa e detalhe de uma vez. A alternância entre ator e setor mostrou duas leituras da mesma série.

**Limitações**

- P3 só é respondida por períodos, não pela experiência acumulada de cada ator.
- Os agrupamentos de atores e a classificação do GCAT limitam a leitura.
- Porcentagens e blocos de 3 anos escondem o pequeno número de lançamentos nos períodos iniciais.
- 2026 é um ano parcial, e o último ponto das séries parece uma queda que não é real.

**Possíveis melhorias**

- Recuperar a curva de aprendizado (lançamentos acumulados contra taxa de sucesso por ator).
- Permitir clicar numa base do mapa para filtrar as outras vistas.
- Mostrar a contagem de lançamentos dentro de cada bloco do gráfico de resultados.

**Aprendizados.** Um catálogo que parece simples tinha operadores múltiplos, países que mudaram de nome e códigos de resultado compostos, e as decisões de preparação, como juntar URSS e Rússia, mudaram a leitura das séries. Em interação, importou mais a coerência (mesma cor para a mesma categoria, todas as vistas respondendo ao mesmo filtro) do que o número de controles. E as escolhas de agregação, como porcentagem em blocos de 3 anos, pesaram tanto quanto as marcas.

---

## Referências

- GCAT: McDowell, J. *General Catalog of Artificial Space Objects*. https://planet4589.org/space/gcat/
- Our World in Data: *Annual number of objects launched into outer space*. https://ourworldindata.org/grapher/yearly-number-of-objects-launched-into-outer-space
- world-atlas: https://github.com/topojson/world-atlas
- MUNZNER, T. *Visualization Analysis and Design*. CRC Press, 2014.
