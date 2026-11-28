# Trabalho 2 de Visualização de Dados

**Órbita: uma história em lançamentos, um sistema de visual analytics sobre lançamentos espaciais**

Filype Abreu, Felipe Gomes e Lucas Paixão

---

## 1. Introdução

Desde o Sputnik 1, em 1957, o mundo fez mais de 7 mil lançamentos orbitais. No começo, só duas potências lançavam. Hoje há vários países e empresas privadas, e o ritmo de lançamentos nunca foi tão alto. O sistema deste trabalho, chamado **Órbita**, usa o catálogo GCAT para mostrar essa mudança: quem lança, quanto lança, com que resultado e de onde.

**Público:** estudantes e pessoas curiosas sobre tecnologia e história, sem conhecimento técnico de astronáutica. Os termos do painel são explicados na própria página (janela "Sobre os dados").

**Motivação:** em uma tabela com milhares de linhas, perguntas simples como "quem lançava mais nos anos 1980?" ou "os foguetes ficaram mais confiáveis?" exigem filtrar, agrupar e comparar. Vistas ligadas, em que filtrar uma atualiza as outras, deixam essas perguntas diretas.

**Perguntas de análise:**

- **P1.** Como o protagonismo mudou ao longo das décadas?
- **P2.** O que explica o aumento recente de lançamentos?
- **P3.** Os lançamentos ficaram mais confiáveis com o tempo?
- **P4.** De onde se lança e como isso mudou?

---

## 2. Dados e tarefas

### 2.1 Fonte e características

Os dados principais vêm do **GCAT** (*General Catalog of Artificial Space Objects*), mantido por Jonathan McDowell. O snapshot usado é de 17/10/2026. O mapa usa a geometria do **world-atlas**. A tabela abaixo lista os arquivos que ficam em `public/data/`.

| Arquivo | Fonte | Conteúdo |
|---|---|---|
| `launch.tsv` | GCAT | 76.005 lançamentos de todos os tipos; usamos os 7.196 orbitais |
| `orgs.tsv` | GCAT | operadores, com país e classe (comercial, civil, militar) |
| `sites.tsv` | GCAT | bases de lançamento, com país e coordenadas |
| `world-atlas-50m.json` | world-atlas | geometria dos países para o mapa |
| `owid-space-objects.csv` | Our World in Data | objetos lançados ao espaço por país e ano; usamos a série "World" na vista Lançamentos × objetos em órbita |

É um dado tabular: cada item é um lançamento e cada coluna é um atributo. Os arquivos do GCAT têm duas linhas de cabeçalho e são lidos como texto, com a conversão de tipos feita depois, em SQL.

| Atributo | Tipo | Uso no sistema |
|---|---|---|
| `Launch_Date` (ano) | Temporal, de 1957 a 2026 | Eixo X da linha do tempo, brush e blocos de 3 anos |
| `Agency` → operador → país | Categórico | Ator (EUA, URSS/Rússia, China, Europa, Japão, Índia, Outros) |
| Classe do operador | Categórico, 3 valores | Setor (Comercial, Civil, Militar) |
| `LaunchCode` | Categórico | Resultado (sucesso, parcial, falha, aborto, explosão) e fração de sucesso |
| `Launch_Site` → latitude e longitude | Espacial | Posição das bases no mapa |
| OWID: série "World" (objetos por ano) | Quantitativo | Painel de baixo da vista Lançamentos × objetos em órbita |

Outras colunas, como foguete, massa em órbita e órbita final, não respondem a nenhuma das quatro perguntas e ficaram de fora.

### 2.2 Preparação

Toda a preparação é feita no navegador, em SQL, quando o DuckDB carrega os arquivos (`src/data/launchesRepository.js`):

- **Só lançamentos orbitais.** O código do lançamento começa com `O`. Ficam 7.196 dos 76.005 registros.
- **Ano.** Vem dos 4 primeiros caracteres da data de lançamento.
- **Operador.** Quando há vários, usamos o primeiro (por exemplo, `SPOG/AVKO` vira `SPOG`).
- **Ator.** É o país do operador. URSS e Rússia formam um só ator, **URSS/Rússia**, porque são o mesmo programa (mesmas bases e foguetes, como a Soyuz); separar criaria uma queda artificial em 1991. França, Alemanha, Itália, Reino Unido, ESA e ELDO viram **Europa**. Irã, Israel, Coreias, Nova Zelândia, Brasil e outros de baixo volume viram **Outros**. Isso limita as cores a 7.
- **Setor.** É a classe do operador no GCAT: B é Comercial, C é Civil e D é Militar.
- **Resultado.** O código vira uma categoria: sucesso (6.640), falha (424), parcial (115), explosão na plataforma (11) e aborto (6).
- **Fração de sucesso.** Sucesso vale 1, falha vale 0 e o parcial vale a fração indicada pelo GCAT (por exemplo, 0,8). Explosão na plataforma e aborto não entram na taxa, porque o foguete nem voou.
- **Junções.** O lançamento é ligado ao operador e à base. Só 1 lançamento fica sem base e 4 ficam sem operador.
- **OWID.** Usamos só a série "World" (total mundial de objetos por ano, de 1957 a 2025), ligada por ano ao total de lançamentos do GCAT. As duas contagens nunca são somadas.
- **Agregações.** As vistas não desenham lançamentos individuais. Elas mostram contagens e médias por ano, ator, setor e base, sempre calculadas por consultas ao DuckDB.

### 2.3 Limitações dos dados

- O GCAT é mantido por uma pessoa e suas classificações podem mudar entre versões.
- "País" pode ser a base, o operador ou o cliente. Kourou fica na Guiana Francesa, mas os lançamentos são europeus. Usamos o operador nos gráficos e mostramos a localização física no mapa.
- Agrupar URSS/Rússia e Europa facilita a comparação, mas esconde diferenças entre países. O painel de detalhe mostra os principais operadores de cada ator para recuperar parte dessa informação.
- A classe comercial, civil ou militar é a do GCAT. Empresas estatais podem aparecer como comerciais.
- "Sucesso" é propulsivo: o foguete chegou à órbita, mesmo que a carga tenha falhado depois.
- O OWID conta **objetos**, e não lançamentos: um lançamento pode colocar dezenas de satélites. A série vai até 2025, então a vista de objetos não tem 2026.
- 2026 é um ano parcial: o snapshot é de outubro (244 lançamentos até lá).

### 2.4 Tarefas

As tarefas abaixo, descritas como ação e alvo, orientaram a escolha das vistas e das interações.

| Tarefa | Pergunta | Como o sistema apoia |
|---|---|---|
| T1. Acompanhar a tendência dos lançamentos no tempo | P1, P2 | Linha do tempo, com marcos históricos |
| T2. Comparar atores e setores | P1, P2 | Linhas por ator ou setor, ranking e botões de cor |
| T3. Selecionar um período | todas | Brush na linha do tempo; todas as vistas respondem |
| T4. Comparar a composição dos resultados entre períodos | P3 | Gráfico de resultados em blocos de 3 anos |
| T5. Localizar e comparar bases | P4 | Mapa, com área proporcional ao volume |
| T6. Consultar um ator ou setor específico e valores exatos | todas | Seleção por clique, painel de detalhe e tooltip |
| T7. Comparar duas séries de escalas diferentes (lançamentos e objetos) | P2 | Dois painéis empilhados com o mesmo eixo de anos |

---

## 3. Interface e decisões de design

A página abre com o título, o número de lançamentos analisados e um bloco "Como usar" com quatro dicas. Logo abaixo, uma barra de estado mostra o período e os filtros ativos. Depois vêm a **linha do tempo**, o **ranking com os filtros** (à direita), o gráfico de **resultados**, o painel de **detalhe** do ator, o **mapa** e, no fim, a vista **Lançamentos × objetos em órbita**. O botão "Sobre os dados" abre o propósito, as perguntas, as fontes e as limitações. A página segue a ordem "visão geral primeiro, filtro e zoom, depois detalhes sob demanda": abre com todos os lançamentos, os filtros são feitos por brush e clique, e os valores exatos aparecem no tooltip.

![Interface inicial do sistema](img/00-inicial.png)

### 3.1 Vistas

**Linha do tempo (panorama).** Séries de linhas com o número de lançamentos por ano, uma linha por ator ou por setor. A marca é a linha e os canais são a posição (ano no X, quantidade no Y) e a cor (categoria). Escolhemos linhas, e não áreas empilhadas, para que as séries pequenas não fiquem escondidas atrás das grandes e todas possam ser comparadas pela posição, o canal mais preciso. Os segmentos são retos, de propósito: uma curva suave sugeriria valores entre os anos que não existem nos dados. O eixo Y começa no zero. O eixo X cobre sempre 1957–2026, mesmo com um período selecionado, para o brush não mudar de referência. Os botões "Quem lança" e "Que setor" trocam a cor entre ator e setor, o que conta duas histórias com a mesma vista: a geopolítica e a comercial. Linhas tracejadas marcam cinco marcos (Sputnik 1, Gagarin, fim da URSS, pouso do Falcon 9 e primeiro lote Starlink) para ligar picos e quedas a eventos reais.

**Ranking.** Lista dos atores no período, com o comprimento da barra para o volume e texto para a taxa de sucesso. Pode ser ordenada por volume ou por taxa. Mostra o número exato, o que o gráfico de linhas não faz, e serve também como legenda e controle de seleção.

**Resultados.** Dois painéis em blocos de 3 anos. O de cima mostra a parte de sucesso sobre todos os lançamentos (verde sobre cinza). O de baixo mostra, entre os não sucessos, a proporção de cada categoria (parcial, falha, aborto, explosão) em barras empilhadas. Usamos porcentagem porque os blocos têm volumes muito diferentes, e uma contagem absoluta tornaria as décadas iniciais ilegíveis perto das recentes; as quantidades continuam no tooltip. Os blocos de 3 anos reduzem o ruído de anos com poucos lançamentos.

**Mapa.** Mapa-múndi com um círculo por base. A posição mostra onde fica a base e a área do círculo mostra o volume de lançamentos, com escala de raiz quadrada para que a área, e não o raio, seja proporcional. A cor é neutra de propósito: assim "onde" não se confunde com "quem". O mapa mostra a base, enquanto os outros gráficos mostram o operador, e a diferença é explicada no texto do cartão.

**Lançamentos × objetos em órbita.** Dois painéis empilhados com o mesmo eixo de anos: em cima, os lançamentos orbitais por ano (GCAT); embaixo, os objetos colocados em órbita no mundo (OWID). Cada painel tem a própria escala, e uma faixa cinza nos dois marca o período selecionado na linha do tempo. O tooltip mostra a razão de objetos por lançamento do ano, que é o número que liga os dois painéis. Escolhemos dois painéis, e não um gráfico de dois eixos Y, porque as séries têm ordens de grandeza diferentes e um eixo duplo convida a comparar a inclinação de duas escalas arbitrárias como se fossem a mesma coisa.

**Detalhe do ator.** Mostra o ator e o setor em foco, uma minilinha do ritmo anual, o ano de pico do ator e os cinco principais operadores. A minilinha tem escala própria para cada ator: serve para ver a forma da curva, não para comparar atores (isso é papel da linha do tempo).

### 3.2 Coordenação e cores

Todas as vistas compartilham o mesmo estado: **período** (brush), **ator selecionado**, **setor selecionado** e **cor da linha do tempo**. A cada mudança, o sistema refaz as consultas e redesenha as vistas. A resposta visual segue regras fixas:

- **A seleção destaca e o resto esmaece.** A linha do ator selecionado fica grossa e as outras perdem opacidade, mas mantêm sua cor. Assim a categoria não muda de identidade.
- **A cor significa a mesma coisa em todas as vistas.** Atores, setores e resultados usam uma paleta única, com contraste e daltonismo conferidos. Laranja marca seleções.
- **A vista de objetos em órbita não segue os filtros de ator e setor.** A série "World" do OWID não tem essa granularidade, então a vista mostra um fato mundial; apenas a faixa cinza acompanha o brush.
- **O filtro de setor vale para ranking, resultados, mapa e detalhe.** Na linha do tempo, com a cor por setor, ele não filtra (senão sobraria uma só linha) e apenas destaca a linha.
- **A barra de estado mostra em texto o efeito dos filtros** ("Período selecionado: 1957–2026 · setor Comercial · EUA selecionado"), e "Limpar filtros" volta à visão geral. O tooltip dá os valores exatos (T6).

### 3.3 Alternativas e trade-offs

- **Linhas em vez de áreas empilhadas** na linha do tempo: perdemos a leitura do total, mas ganhamos a comparação de séries pequenas.
- **Porcentagem em vez de contagem** no gráfico de resultados: facilita comparar períodos, mas esconde que os blocos antigos têm poucos lançamentos. O tooltip recupera a contagem.
- **Mapa sem cores por ator:** o mapa fica menos informativo sobre "quem", mas evita confundir base com operador.
- **Agrupar URSS/Rússia, Europa e Outros:** deixa 7 cores legíveis e evita uma queda artificial em 1991, mas esconde diferenças entre países. O detalhe do ator mostra os operadores reais.
- **Dois painéis em vez de eixo duplo** na vista de objetos: perdemos a sobreposição direta das duas curvas, mas evitamos uma comparação enganosa de inclinações. Ganhamos também um padrão que já existia no sistema (os dois painéis do gráfico de resultados).
- **Curva de aprendizado descartada.** O plano inicial previa uma curva de lançamentos acumulados contra taxa de sucesso acumulada, por ator. Ela foi trocada pelo gráfico de resultados, mais simples de ler para o público leigo. O custo é que P3 fica respondida por períodos, e não pela experiência acumulada de cada ator (ver 6.2).

---

## 4. Implementação

A aplicação usa a base dos códigos da disciplina: projeto **Vite** em JavaScript, **D3.js v7** e **DuckDB-Wasm**. Não há servidor de aplicação: o Vite só entrega os arquivos, e o carregamento, a preparação e as consultas acontecem no navegador. Não usamos bibliotecas de visualização de alto nível; a única dependência além de D3 e DuckDB é o `topojson-client`, que converte a geometria do mapa.

```text
src/
├── main.js                     # layout, controles e ciclo de atualização
├── state/store.js              # estado compartilhado (período, ator, setor, cor)
├── data/launchesRepository.js  # tabelas e consultas SQL
├── data/milestones.js          # marcos históricos
├── views/charts.js             # as vistas em D3
└── shared/                     # DuckDB, paleta, estilos
```

### 4.1 Consultas e vistas

| Consulta | O que faz (SQL, resumo) | Vista |
|---|---|---|
| `getSummary` | `count(*)`, `min(year)`, `max(year)`, taxa média | Cabeçalho e período inicial |
| `getTimeline` | `count(*)` por ano e por ator ou setor | Linha do tempo |
| `getRanking` | `count(*)` e `avg(success_fraction)` por ator, no período | Ranking |
| `getFocusSummary` | total e taxa do período com ator e setor | Métricas do detalhe |
| `getOutcomeComposition` | `count(*)` por ano e resultado | Gráfico de resultados |
| `getSites` | `count(*)` por base, com coordenadas válidas | Mapa |
| `getActorDetail` | `count(*)` por ano do ator | Minilinha do detalhe |
| `getActorOrigins` | cinco operadores que mais lançaram no ator | Lista de operadores |
| `getGlobalTrend` | junta, por ano, o total de lançamentos (GCAT) com a série "World" do OWID | Lançamentos × objetos em órbita |

Os filtros usam o padrão `? IS NULL OR coluna = ?`: quando o valor é nulo, o filtro é ignorado. Assim uma única consulta serve com ou sem filtro, e os valores sempre entram como parâmetros. A única exceção é `getGlobalTrend`, que não tem filtros e roda uma vez, na carga inicial.

### 4.2 Fluxo de interação

O fluxo é sempre o mesmo. Um clique ou o fim de um brush chama `setState` no store. O store avisa o `main.js`, que dispara em paralelo as consultas ao DuckDB (`refresh`) e, quando elas voltam, redesenha todas as vistas (`redraw`) com D3. Três cuidados:

- O brush só dispara a atualização no evento `end`, ao soltar o mouse, para não refazer as consultas a cada pixel arrastado.
- Cada atualização tem um número (`refreshId`). Se o usuário muda o filtro enquanto uma consulta antiga ainda roda, a resposta antiga é descartada.
- As contagens voltam do DuckDB como `BigInt`; a função `query` converte para `Number` antes de chegarem às escalas do D3.

Ao redimensionar a janela, só o desenho é refeito, com os dados já em memória.

---

## 5. Exemplos de uso

Os números abaixo foram conferidos no próprio sistema e nas mesmas consultas SQL.

### 5.1 Percurso 1: quem puxou cada era? (P1)

**Ação 1:** na linha do tempo, com a cor em "Quem lança", arrastar o brush de 1957 a 1991.

**Resultado:** ficam 3.557 lançamentos. A URSS/Rússia lidera com 2.392, seguida dos EUA com 1.003; todos os outros atores somam 162. A URSS/Rússia tem o pico de sua série em 1982 (108 lançamentos), e os EUA têm o pico da própria série em 1966 (71 lançamentos).

![Brush de 1957 a 1991](img/p1a-1957-1991.png)

**Ação 2:** limpar os filtros e arrastar o brush de 2010 a 2026.

**Resultado:** o ranking se inverte. Ficam 2.337 lançamentos, com os EUA em primeiro (907), a China em segundo (664) e a URSS/Rússia em terceiro (356). A China, quase ausente antes (34 lançamentos até 1991), faz 583 lançamentos só de 2015 em diante.

![Brush de 2010 a 2026](img/p1b-2010-2026.png)

**Resposta:** o protagonismo passou de uma disputa dominada pela URSS (com os EUA em segundo) para um cenário liderado pelos EUA, com a China como segunda força e a Rússia bem menor. A queda da URSS/Rússia depois de 1991 aparece junto ao marco "Fim da URSS".

### 5.2 Percurso 2: a era comercial (P2)

**Ação 1:** limpar os filtros e trocar a cor para "Que setor".

**Resultado:** o Militar domina a primeira metade da história (3.407 lançamentos até 2009, contra 652 comerciais). A linha Comercial sobe depois dos marcos do Falcon 9 (2015) e da Starlink (2019). De 2015 a 2026, 1.388 dos 1.940 lançamentos (cerca de 72%) são comerciais.

![Linha do tempo por setor](img/p2a-por-setor.png)

**Ação 2:** filtrar o setor "Comercial", voltar a cor para "Quem lança" e clicar em EUA no ranking.

**Resultado:** os EUA têm 1.217 lançamentos comerciais, e o ritmo anual passa de 18 em 2015 para um pico de 177 em 2025. O painel de detalhe lista os operadores: SpaceX com 711, ULA com 149 e Boeing com 61. A SpaceX sozinha responde por cerca de 58% dos lançamentos comerciais dos EUA, e a China é a segunda no setor, com 407.

![Setor Comercial e ator EUA](img/p2b-comercial-eua.png)

**Ação 3:** limpar os filtros e olhar o último cartão, Lançamentos × objetos em órbita, passando o mouse sobre os pontos.

**Resultado:** os lançamentos sobem de forma visível, de 102 em 2019 para 325 em 2025, mas os objetos sobem muito mais: de 586 para 4.510. A razão de objetos por lançamento, que era de 0,7 em 1957 e de 1,4 em 1990, passa de 5,7 em 2019 para 11,7 em 2020 e chega a 13,9 em 2025.

![Lançamentos × objetos em órbita](img/p2c-objetos.png)

**Resposta:** o aumento recente vem de dois efeitos juntos. O primeiro é o número de lançamentos, puxado por lançamentos comerciais dos EUA e por um operador (a SpaceX), com a China crescendo em segundo lugar. O segundo é que cada lançamento coloca muito mais objetos em órbita, o efeito das megaconstelações a partir de 2019. Os marcos históricos ajudam a situar quando a curva muda de inclinação.

### 5.3 Percurso 3: os lançamentos ficaram mais confiáveis? (P3 e P4)

**Ação 1:** arrastar o brush de 1957 a 1970 e olhar o gráfico de resultados e o mapa.

**Resultado:** no painel de cima, a coluna de sucesso é mais baixa nos primeiros blocos. O sucesso é de 81,1% dos 1.094 lançamentos (falhas: 15,7%), e a taxa média dos EUA é de 82,8%. No mapa, as bases com mais lançamentos são Vandenberg (310), Baykonur (274), Cabo Canaveral (194) e Plesetsk (161).

![Brush de 1957 a 1970](img/p3a-1957-1970.png)

**Ação 2:** limpar e arrastar o brush de 2010 a 2026.

**Resultado:** o sucesso sobe para 95,0% dos 2.337 lançamentos (falhas: 3,8%). No mapa, aparecem as bases chinesas: Canaveral (445) e Vandenberg (274) continuam no topo, e Jiuquan (253) e Xichang (182) vêm logo em seguida, com Baykonur (232) entre elas.

![Brush de 2010 a 2026](img/p3b-2010-2026.png)

**Ação 3:** limpar e clicar em URSS/Rússia no ranking.

**Resultado:** o ator melhora muito entre os primeiros anos e o resto: a taxa de sucesso é de 83,7% de 1957 a 1970, de 96,1% de 1971 a 1991 e de 96,0% de 1992 em diante.

![Ator URSS/Rússia](img/p3c-urss.png)

**Resposta:** os lançamentos ficaram bem mais confiáveis: de 81% de sucesso nos primeiros 14 anos para 95% desde 2010, e a melhora aparece também dentro de um mesmo ator. Quanto à geografia (P4), as bases americanas e soviéticas dominavam até 1970; de 2010 em diante Canaveral e Vandenberg continuam no topo, mas a China tem duas bases entre as cinco maiores (Jiuquan em terceiro e Xichang em quinto). Em 1957–1970 há poucos lançamentos por bloco, e as porcentagens daquele período devem ser lidas com cuidado.

---

## 6. Discussão final

### 6.1 Como o sistema atende às tarefas

As quatro perguntas puderam ser respondidas com poucas ações, como mostram os percursos. A parte mais útil foi o **estado compartilhado**: o brush na linha do tempo muda o ranking, os resultados, o mapa e o detalhe de uma vez, e a barra de estado diz em texto o que está filtrado. A alternância entre ator e setor mostrou duas leituras da mesma série (geopolítica e comercial) sem precisar de outra vista. O mapa mostrou algo que a linha do tempo não mostra: a mudança de onde se lança (as bases chinesas) vem junto com a mudança de quem lança. A vista de objetos em órbita mostrou que contar lançamentos subestima o crescimento: em 2025 há 13,9 objetos por lançamento, contra 0,7 em 1957.

### 6.2 Limitações

- **P3 só é respondida por períodos.** O gráfico de resultados compara épocas, mas não mostra se cada ator "aprende" com a experiência. Isso pediria a curva de lançamentos acumulados contra taxa de sucesso, que foi cortada.
- A vista de objetos usa só o total mundial. Ela não separa o efeito por ator ou por operador, então não mostra quanto da razão de 13,9 objetos por lançamento vem da Starlink e quanto de outros operadores.
- Os agrupamentos de atores (URSS/Rússia, Europa, Outros) escondem diferenças entre países.
- A classificação comercial, civil e militar é a do GCAT, e empresas estatais podem aparecer como comerciais.
- Os blocos de 3 anos e as porcentagens escondem o pequeno número de lançamentos nos períodos iniciais e para atores pequenos.
- 2026 é um ano parcial, e o último ponto das séries parece uma queda que não é real.
- As consultas de ator e setor mostram o operador, não o cliente nem o país da carga.

### 6.3 Possíveis melhorias

- Recuperar a **curva de aprendizado** (lançamentos acumulados × taxa de sucesso, uma linha por ator) para responder P3 melhor.
- Separar a vista de objetos por operador, para isolar o efeito da Starlink (o OWID por país já permitiria uma versão por ator).
- Permitir clicar numa base do mapa para filtrar os outros gráficos.
- Mostrar a contagem de lançamentos dentro de cada bloco do gráfico de resultados, para deixar visível quando uma porcentagem vem de poucos casos.
- Filtrar por foguete (Falcon 9, Soyuz, Longa Marcha).

### 6.4 Aprendizados

Um catálogo que parece simples tinha operadores múltiplos, países que mudaram de nome (a URSS virou Rússia) e códigos de resultado compostos, e as decisões de preparação, como juntar URSS e Rússia, mudaram a leitura das séries. Em interação, o que mais importou foi a coerência (a mesma cor para a mesma categoria e todas as vistas respondendo ao mesmo filtro), e não o número de controles. Por fim, escolhas de agregação, como porcentagem em blocos de 3 anos, foram tão importantes quanto a escolha das marcas.

---

## Referências

- GCAT: McDowell, J. *General Catalog of Artificial Space Objects*. https://planet4589.org/space/gcat/
- Our World in Data: *Annual number of objects launched into outer space*. https://ourworldindata.org/grapher/yearly-number-of-objects-launched-into-outer-space
- world-atlas: https://github.com/topojson/world-atlas
- MUNZNER, T. *Visualization Analysis and Design*. CRC Press, 2014.
