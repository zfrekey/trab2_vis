import { query, registerLocalFile } from "../shared/data/duckdb.js";

// As tabelas são carregadas uma vez; toda agregação usada pelas views fica no
// DuckDB para deixar explícita a transformação dos dados que sustenta cada marca.
const FILES = ["launch.tsv", "sites.tsv", "orgs.tsv", "owid-space-objects.csv"];
// Nomes das colunas dos arquivos do GCAT. Os arquivos têm duas linhas de
// cabeçalho, então passamos os nomes aqui.
const LAUNCH_COLS = [
  "Launch_Tag", "Launch_JD", "Launch_Date", "LV_Type", "Variant", "Fairing",
  "Flight_ID", "Flight", "Mission", "FlightCode", "Platform", "Launch_Site",
  "Launch_Pad", "Ascent_Site", "Ascent_Pad", "Perigee", "Apogee", "Apoflag",
  "Inc", "Azimuth", "Range", "RangeFlag", "Dest", "OrbMass", "OrbPay", "Agency",
  "LaunchCode", "FailCode", "Group", "Category", "LTCite", "Cite", "Notes",
];
const SITE_COLS = [
  "Site", "Code", "UCode", "Type", "StateCode", "TStart", "TStop", "ShortName",
  "Name", "Location", "Longitude", "Latitude", "Error", "Parent", "ShortEName",
  "EName", "Group", "UName",
];
const ORG_COLS = [
  "Code", "UCode", "StateCode", "Type", "Class", "TStart", "TStop", "ShortName",
  "Name", "Location", "Longitude", "Latitude", "Error", "Parent", "ShortEName",
  "EName", "UName",
];
// Lê um arquivo do GCAT com tudo como texto e pula as 2 linhas de cabeçalho.
// Os tipos são convertidos depois, nas consultas.
const readGcat = (file, columns) =>
  `read_csv('${file}', delim='\\t', header=false, skip=2, all_varchar=true,
    quote='', null_padding=true, names=[${columns.map((column) => `'${column}'`).join(", ")}])`;

// Guarda a promessa para criar as tabelas só uma vez.
let initPromise;

// Registra os arquivos no DuckDB e cria as tabelas usadas pelas views.
export function initLaunchData() {
  if (!initPromise) {
    initPromise = (async () => {
      const base = `${import.meta.env.BASE_URL}data/`;
      await Promise.all(FILES.map((file) => registerLocalFile(file, base + file)));

      // Bases de lançamento, com país e coordenadas.
      await query(`
        CREATE TABLE IF NOT EXISTS sites AS
        SELECT trim(Site) AS site, trim(ShortName) AS site_name,
               trim(StateCode) AS site_state,
               TRY_CAST(trim(Latitude) AS DOUBLE) AS lat,
               TRY_CAST(trim(Longitude) AS DOUBLE) AS lon
        FROM ${readGcat("sites.tsv", SITE_COLS)};
      `);
      // Operadores, com país e classe (comercial, civil ou militar).
      await query(`
        CREATE TABLE IF NOT EXISTS orgs AS
        SELECT trim(Code) AS org, trim(ShortName) AS org_name,
               trim(StateCode) AS org_state, trim(Class) AS org_class
        FROM ${readGcat("orgs.tsv", ORG_COLS)};
      `);

      // O país representa quem opera o lançamento; base e operador respondem
      // perguntas diferentes e permanecem disponíveis em views separadas.
      // URSS e Rússia são agrupadas como uma linhagem para evitar uma quebra
      // artificial em 1991; sucesso parcial entra como fração e não como 0/1.
      await query(`
        CREATE TABLE IF NOT EXISTS launches AS
        WITH raw AS (
          SELECT trim(Launch_Tag) AS tag,
                 CAST(substr(trim(Launch_Date), 1, 4) AS INTEGER) AS year,
                 TRY_CAST(trim(Launch_JD) AS DOUBLE) AS jd,
                 trim(LV_Type) AS vehicle,
                 trim(Launch_Site) AS site,
                 -- Se houver vários operadores, fica o primeiro.
                 split_part(trim(Agency), '/', 1) AS org,
                 trim(LaunchCode) AS launch_code,
                 substr(trim(LaunchCode), 2, 1) AS result_letter,
                 TRY_CAST(substr(trim(LaunchCode), 3) AS INTEGER) AS result_pct
          FROM ${readGcat("launch.tsv", LAUNCH_COLS)}
          -- Só lançamentos orbitais (o código começa com O).
          WHERE trim(LaunchCode) LIKE 'O%'
        )
        SELECT r.tag, r.year, r.jd, r.vehicle, r.launch_code,
               r.org, o.org_name, o.org_state,
               -- Ator: agrupa o país do operador em poucas categorias.
               CASE
                 WHEN o.org_state = 'US' THEN 'EUA'
                 WHEN o.org_state IN ('SU', 'RU') THEN 'URSS/Rússia'
                 WHEN o.org_state = 'CN' THEN 'China'
                 WHEN o.org_state IN ('F', 'D', 'I', 'UK', 'I-ESA', 'I-ELDO') THEN 'Europa'
                 WHEN o.org_state = 'J' THEN 'Japão'
                 WHEN o.org_state = 'IN' THEN 'Índia'
                 ELSE 'Outros'
               END AS actor,
               -- Setor: vem da classe do operador no GCAT.
               CASE o.org_class
                 WHEN 'B' THEN 'Comercial'
                 WHEN 'C' THEN 'Civil'
                 WHEN 'D' THEN 'Militar'
                 ELSE 'Indefinido'
               END AS sector,
               r.site, s.site_name, s.site_state, s.lat, s.lon,
               -- Resultado em categorias. No sucesso parcial, o código traz uma porcentagem.
               CASE
                 WHEN r.result_letter = 'E' THEN 'explosao_solo'
                 WHEN r.result_letter = 'A' THEN 'aborto'
                 WHEN r.result_letter = 'U' THEN 'incerto'
                 WHEN r.result_pct IS NOT NULL THEN 'parcial'
                 WHEN r.result_letter = 'S' THEN 'sucesso'
                 ELSE 'falha'
               END AS outcome,
               -- Fração de sucesso: 1 no sucesso, 0 na falha e a fração do GCAT no parcial.
               -- -- Explosão na plataforma, aborto e incerto ficam fora (NULL).
               CASE
                 WHEN r.result_letter NOT IN ('S', 'F') THEN NULL
                 WHEN r.result_pct IS NOT NULL THEN r.result_pct / 100.0
                 WHEN r.result_letter = 'S' THEN 1.0
                 ELSE 0.0
               END AS success_fraction
        FROM raw r
        -- Liga cada lançamento ao seu operador e à sua base.
        LEFT JOIN orgs o ON o.org = r.org
        LEFT JOIN sites s ON s.site = r.site;
      `);
      // Série do OWID (objetos em órbita por ano). Ainda não é usada nas views.
      await query(`
        CREATE TABLE IF NOT EXISTS owid_objects AS
        SELECT Entity AS entity, Code AS iso3, Year AS year,
               "Annual number of objects launched into outer space" AS objects
        FROM read_csv_auto('owid-space-objects.csv');
      `);
    })();
  }
  return initPromise;
}
// Números gerais: total de lançamentos, primeiro e último ano e taxa média de sucesso.
export async function getSummary() {
  await initLaunchData();
  const [summary] = await query(`
    SELECT count(*) AS total, min(year) AS first_year, max(year) AS last_year,
           avg(success_fraction) AS success_rate
    FROM launches;
  `);
  return summary;
}

// Lançamentos por ano, para a linha do tempo. A categoria é ator ou setor,
// conforme o botão de cor.
export async function getTimeline(colorBy, sector) {
  await initLaunchData();
  const dimension = colorBy === "sector" ? "sector" : "actor";
  return query(`
    SELECT year, ${dimension} AS category, count(*) AS launches
    FROM launches
    -- Com cor por setor, o filtro de setor não vale (senão sobraria uma só linha).
    WHERE (? IS NULL OR ? = 'sector' OR sector = ?)
    GROUP BY year, ${dimension}
    ORDER BY year, ${dimension};
  `, [sector, dimension, sector]);
}

// Ranking de atores no período do brush, com a taxa média de sucesso.
// Nos filtros, "? IS NULL OR ..." significa: se o valor é null, o filtro é ignorado.
export async function getRanking([start, end], sector) {
  await initLaunchData();
  return query(`
    SELECT actor, count(*) AS launches,
           avg(success_fraction) AS success_rate
    FROM launches
    WHERE year BETWEEN ? AND ? AND (? IS NULL OR sector = ?)
    GROUP BY actor
    ORDER BY launches DESC;
  `, [start, end, sector, sector]);
}

// Total de lançamentos e taxa de sucesso do período, respeitando o ator e o
// setor selecionados. Alimenta os cartões de métricas.
export async function getFocusSummary([start, end], actor, sector) {
  await initLaunchData();
  const [summary] = await query(`
    SELECT count(*) AS launches, avg(success_fraction) AS success_rate
    FROM launches
    WHERE year BETWEEN ? AND ?
      AND (? IS NULL OR actor = ?)
      AND (? IS NULL OR sector = ?);
  `, [start, end, actor, actor, sector, sector]);
  return summary;
}

// Quantos lançamentos tiveram cada resultado, por ano. O agrupamento em blocos
// de 3 anos é feito no gráfico (charts.js).
export async function getOutcomeComposition([start, end], actor, sector) {
  await initLaunchData();
  return query(`
    SELECT year, outcome, count(*) AS launches
    FROM launches
    WHERE year BETWEEN ? AND ?
      AND (? IS NULL OR actor = ?)
      AND (? IS NULL OR sector = ?)
    GROUP BY year, outcome
    ORDER BY year, outcome;
  `, [start, end, actor, actor, sector, sector]);
}

// Bases com mais lançamentos no período. Coordenadas inválidas ficam de fora.
export async function getSites([start, end], actor, sector) {
  await initLaunchData();
  return query(`
    SELECT site_name, site_state, lat, lon, count(*) AS launches
    FROM launches
    WHERE year BETWEEN ? AND ? AND lat BETWEEN -90 AND 90
      AND lon BETWEEN -180 AND 180
      AND (? IS NULL OR actor = ?)
      AND (? IS NULL OR sector = ?)
    GROUP BY site_name, site_state, lat, lon
    ORDER BY launches DESC;
  `, [start, end, actor, actor, sector, sector]);
}

// Lançamentos por ano do ator selecionado (mini gráfico do painel de detalhe).
export async function getActorDetail([start, end], actor, sector) {
  await initLaunchData();
  if (!actor) return [];
  return query(`
    SELECT year, count(*) AS launches, avg(success_fraction) AS success_rate
    FROM launches
    WHERE year BETWEEN ? AND ? AND actor = ?
      AND (? IS NULL OR sector = ?)
    GROUP BY year
    ORDER BY year;
  `, [start, end, actor, sector, sector]);
}

// Cruza o total mundial de lançamentos (GCAT) com o total de objetos postos
// em órbita por ano (OWID). É a única consulta que ignora ator e setor: a
// série "World" do OWID não tem essa granularidade, e o objetivo é mostrar um
// fato estrutural (quantos objetos saem por lançamento), não recortar por
// quem lança. Resolve o item "Desejável" do plano que ficava pendente: os
// dados do OWID eram carregados, mas nenhuma vista os usava.
export async function getGlobalTrend() {
  await initLaunchData();
  return query(`
    SELECT l.year, l.launches, w.objects
    FROM (SELECT year, count(*) AS launches FROM launches GROUP BY year) l
    LEFT JOIN (SELECT year, objects FROM owid_objects WHERE entity = 'World') w
      ON w.year = l.year
    ORDER BY l.year;
  `);
}

// Os 5 operadores que mais lançaram dentro do ator selecionado. Mostra o que os
// agrupamentos (Europa, Outros) escondem.
export async function getActorOrigins([start, end], actor, sector) {
  await initLaunchData();
  if (!actor) return [];
  return query(`
    SELECT org_state, org_name, count(*) AS launches
    FROM launches
    WHERE year BETWEEN ? AND ? AND actor = ? AND org_state IS NOT NULL
      AND (? IS NULL OR sector = ?)
    GROUP BY org_state, org_name
    ORDER BY launches DESC
    LIMIT 5;
  `, [start, end, actor, sector, sector]);
}
