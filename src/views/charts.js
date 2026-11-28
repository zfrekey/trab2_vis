// Todas as views em D3. Cada função desenha um gráfico com os dados que já vieram
// do DuckDB e com o estado atual. Nenhuma delas faz consulta.
import * as d3 from "d3";
import { feature } from "topojson-client";
import { MILESTONES } from "../data/milestones.js";
import {
  ACTOR_COLORS,
  ACTOR_ORDER,
  COLORS,
  FADED_OPACITY,
  OUTCOME_COLORS,
  OUTCOME_LABELS,
  OUTCOME_ORDER,
  SECTOR_COLORS,
  SECTOR_ORDER,
} from "../shared/styles/palette.js";

// Formatos de número e porcentagem em português.
const fmtInt = new Intl.NumberFormat("pt-BR");
const fmtPct = (value) =>
  value == null ? "—" : `${(Number(value) * 100).toFixed(1).replace(".", ",")}%`;

// A largura do gráfico é a do cartão (mínimo 300). A altura é fixa.
function chartSize(element, height) {
  return { width: Math.max(300, element.clientWidth), height };
}

// Cria o SVG com viewBox, para o gráfico escalar, e com um texto para leitores de tela.
function svgRoot(element, width, height, label) {
  return d3.select(element).html("")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr("aria-label", label);
}

// Tooltip simples que segue o mouse e não sai da tela.
function tooltip(element, event, content) {
  const tip = d3.select(document.body)
    .selectAll(".tooltip").data([null]).join("div")
    .attr("class", "tooltip").style("display", "block")
    .text(content);
  const rect = tip.node().getBoundingClientRect();
  tip.style("left", `${Math.min(event.clientX + 14, innerWidth - rect.width - 8)}px`)
    .style("top", `${Math.min(event.clientY + 14, innerHeight - rect.height - 8)}px`);
}

function hideTooltip(element) {
  d3.select(document.body).selectAll(".tooltip").remove();
}

// Linha do tempo: uma linha por ator (ou setor) com os lançamentos de cada ano.
// X = ano e Y = quantidade (começa em zero). O brush filtra os anos de todas as
// outras views.
export function drawTimeline(element, rows, state, onBrush, onActor, onSector) {
  const { width, height } = chartSize(element, 270);
  const margin = { top: 34, right: 16, bottom: 38, left: 66 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  // Quais linhas desenhar: setores ou atores. Com filtro de setor, só os atores que aparecem.
  const categories = state.colorBy === "sector"
    ? SECTOR_ORDER
    : state.sector
      ? ACTOR_ORDER.filter((actor) => rows.some((row) => row.category === actor))
      : ACTOR_ORDER;
  const colors = state.colorBy === "sector" ? SECTOR_COLORS : ACTOR_COLORS;
  // Uma linha por ano, com 0 nas categorias sem lançamento.
  const years = d3.range(1957, 2027).map((year) => {
    const row = { year };
    for (const category of categories) row[category] = 0;
    return row;
  });
  for (const row of rows) {
    if (years[row.year - 1957]) years[row.year - 1957][row.category] = Number(row.launches);
  }

  // Escalas. O X sempre cobre o período todo, para o brush não mudar de referência.
  const x = d3.scaleLinear().domain([1957, 2026]).range([0, innerWidth]);
  const maxLaunches = d3.max(years, (row) => d3.max(categories, (category) => row[category])) || 1;
  // Arredonda o máximo do eixo Y para o eixo terminar em um número redondo.
  const yTickStep = Math.max(1, d3.tickStep(0, maxLaunches, 5));
  const yMaximum = Math.max(yTickStep, Math.ceil(maxLaunches / yTickStep) * yTickStep);
  const y = d3.scaleLinear().domain([0, yMaximum]).range([innerHeight, 0]);
  const selectedCategory = state.colorBy === "sector" ? state.sector : state.actor;
  // A linha selecionada vai por último, para ficar por cima das outras.
  const lineCategories = selectedCategory && categories.includes(selectedCategory)
    ? [...categories.filter((category) => category !== selectedCategory), selectedCategory]
    : categories;
  const svg = svgRoot(
    element,
    width,
    height,
    "Séries de linhas mostram lançamentos orbitais anuais por ator ou setor. A seleção destaca a linha correspondente. O eixo vertical começa em zero.",
  );
  const plot = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // Grade e eixos.
  const yTicks = d3.range(0, yMaximum + yTickStep / 2, yTickStep);
  const numberFormat = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
  plot.append("g").attr("class", "grid-axis")
    .call(d3.axisLeft(y).tickValues(yTicks).tickSize(-innerWidth).tickFormat(() => ""));
  plot.append("g").attr("class", "axis")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).ticks(Math.min(8, Math.floor(innerWidth / 75))).tickFormat(d3.format("d")));
  plot.append("g").attr("class", "axis")
    .call(d3.axisLeft(y).tickValues(yTicks).tickFormat(numberFormat.format));
  plot.append("text")
    .attr("class", "axis-title")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerHeight / 2)
    .attr("y", -48)
    .attr("text-anchor", "middle")
    .text("Número de lançamentos");

  // Segmentos retos, de propósito: uma curva suave sugeriria valores entre os anos
  // que não existem nos dados.
  const line = d3.line()
    .x((point) => x(point.year))
    .y((point) => y(point[point.category]));
  // Uma linha por categoria. A selecionada fica grossa e as outras ficam mais claras.
  // Clicar na linha seleciona.
  plot.append("g").selectAll("path")
    .data(lineCategories, (category) => category)
    .join("path")
    .attr("class", "timeline-series")
    .attr("d", (category) => line(years.map((point) => ({ ...point, category }))))
    .attr("fill", "none")
    .attr("stroke", (category) => colors[category])
    .attr("stroke-opacity", (category) =>
      selectedCategory
        ? category === selectedCategory ? 1 : FADED_OPACITY
        : 0.82,
    )
    .attr("stroke-width", (category) => category === selectedCategory ? 3.5 : 2)
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .style("cursor", "pointer")
    .on("click", (_event, category) => {
      if (state.colorBy === "actor") onActor(category);
      else onSector(category);
    });

  // Marcos históricos (Sputnik, Gagarin etc.) em linhas tracejadas, para ligar
  // picos e quedas a fatos reais.
  const annotationRows = [-Infinity, -Infinity];
  const annotations = MILESTONES.map((event) => {
    const xpos = x(event.year);
    plot.append("line")
      .attr("x1", xpos).attr("x2", xpos).attr("y1", 0).attr("y2", innerHeight)
      .attr("stroke", COLORS.muted).attr("stroke-width", 0.7)
      .attr("stroke-dasharray", "2 4").attr("opacity", 0.42);
    const text = `${event.year} · ${event.label}`;
    return { xpos, text, labelWidth: text.length * 4.7 };
  }).sort((a, b) => a.xpos - b.xpos);

  // Distribuímos as notas em duas faixas quando necessário e mantemos cada
  // rótulo dentro do cartão, evitando colisões nos marcos dos anos recentes.
  for (const annotation of annotations) {
    const textX = Math.max(0, Math.min(
      innerWidth - annotation.labelWidth,
      annotation.xpos + 3,
    ));
    const rowIndex = annotationRows.findIndex((end) => textX > end + 5);
    const row = rowIndex === -1 ? 1 : rowIndex;
    annotationRows[row] = textX + annotation.labelWidth;
    plot.append("text").attr("x", textX).attr("y", row === 0 ? -8 : -19)
      .attr("fill", COLORS.muted).attr("font-family", "Georgia, serif")
      .attr("font-size", 9).attr("font-style", "italic")
      .text(annotation.text);
  }

  // Brush: arrastar escolhe o período e, ao soltar, avisa o estado (onBrush).
  // Clicar fora volta ao período todo. O sourceEvent evita reagir ao brush.move
  // que fazemos por código.
  const brush = d3.brushX()
    .extent([[0, 0], [innerWidth, innerHeight]])
    .on("end", (event) => {
      if (!event.sourceEvent) return;
      if (!event.selection) return onBrush([1957, 2026]);
      const selectedYears = event.selection.map((pixel) => Math.round(x.invert(pixel)));
      onBrush([Math.max(1957, selectedYears[0]), Math.min(2026, selectedYears[1])]);
    });
  const brushLayer = plot.append("g").attr("class", "brush").call(brush);
  // Coloca o brush no período atual (por exemplo, depois de "Limpar filtros").
  const selection = state.years.map((year) => x(year));
  brushLayer.call(brush.move, selection);
  brushLayer.selectAll(".selection")
    .attr("fill", COLORS.muted).attr("fill-opacity", 0.14)
    .attr("stroke", COLORS.muted).attr("stroke-opacity", 0.65).attr("stroke-width", 1);
  brushLayer.selectAll(".handle").attr("fill", COLORS.muted).attr("fill-opacity", 0.72);

  // Legenda em botões: clicar seleciona o ator ou setor, igual a clicar na linha.
  const legend = d3.select(element.parentElement).select(".timeline-legend");
  legend.html("");
  legend.selectAll("li").data(categories).join("li").append("button")
    .attr("type", "button")
    .classed("is-selected", (category) =>
      state.colorBy === "actor" ? category === state.actor : category === state.sector,
    )
    .attr("aria-pressed", (category) =>
      state.colorBy === "actor" ? category === state.actor : category === state.sector,
    )
    .on("click", (_event, category) => {
      if (state.colorBy === "actor") onActor(category);
      else onSector(category);
    })
    .each(function (category) {
      d3.select(this).append("span").attr("class", "legend-swatch")
        .style("background", colors[category]);
      d3.select(this).append("span").text(category);
    });
}

// Ranking de atores: o comprimento da barra mostra o volume e o texto, a taxa de
// sucesso. Clicar numa linha seleciona o ator.
export function drawRanking(element, rows, state, onActor) {
  // Ordena por volume ou por taxa de sucesso, conforme o seletor.
  const sortBy = element.closest(".card").querySelector("#ranking-sort").value;
  const filtered = [...rows].sort((a, b) => sortBy === "success"
      ? Number(b.success_rate ?? -1) - Number(a.success_rate ?? -1)
      : Number(b.launches) - Number(a.launches));
  const max = d3.max(filtered, (row) => Number(row.launches)) || 1;
  const list = d3.select(element).html("");

  if (!filtered.length) {
    list.append("p").attr("class", "empty-state").text("Nenhum ator para os filtros selecionados.");
    return;
  }
  list.selectAll("button").data(filtered, (row) => row.actor).join("button")
    .attr("type", "button")
    .attr("class", (row) => `ranking-row${row.actor === state.actor ? " is-selected" : ""}`)
    .attr("aria-pressed", (row) => row.actor === state.actor)
    .on("click", (_event, row) => onActor(row.actor))
    .each(function (row, index) {
      const button = d3.select(this);
      const color = ACTOR_COLORS[row.actor] || ACTOR_COLORS.Outros;
      button.append("span").attr("class", "rank-number").text(String(index + 1).padStart(2, "0"));
      const name = button.append("span").attr("class", "rank-name");
      name.append("span").text(row.actor);
      name.append("small").attr("class", "rank-meta")
        .text(`${fmtPct(row.success_rate)} sucesso médio`);
      name.append("span").attr("class", "rank-bar")
        .append("span").style("width", `${100 * Number(row.launches) / max}%`)
        .style("background", color);
      button.append("span").attr("class", "rank-value").text(fmtInt.format(row.launches));
    });
}

// Resultados dos lançamentos em blocos de 3 anos, em dois painéis: em cima,
// sucesso x não sucesso; embaixo, como os não sucessos se dividem. Usamos
// porcentagem para comparar períodos com volumes bem diferentes; os números
// absolutos ficam no tooltip.
export function drawOutcomeComposition(element, rows, state) {
  const { width, height } = chartSize(element, 460);
  const margin = { top: 22, right: 12, bottom: 38, left: 54 };
  const innerWidth = width - margin.left - margin.right;
  const [startYear, endYear] = state.years;
  const otherOutcomes = OUTCOME_ORDER.filter((outcome) => outcome !== "sucesso");
  // Blocos de 3 anos dentro do período escolhido.
  const binCount = Math.ceil((endYear - startYear + 1) / 3);
  const bins = Array.from({ length: binCount }, (_, index) => {
    const firstYear = startYear + index * 3;
    const lastYear = Math.min(firstYear + 2, endYear);
    return {
      firstYear,
      lastYear,
      label: firstYear === lastYear ? String(firstYear) : `${firstYear}–${lastYear}`,
      counts: Object.fromEntries(OUTCOME_ORDER.map((outcome) => [outcome, 0])),
    };
  });
  // Soma os lançamentos de cada ano no bloco certo.
  for (const row of rows) {
    const bin = bins[Math.floor((Number(row.year) - startYear) / 3)];
    if (bin && Object.hasOwn(bin.counts, row.outcome)) {
      bin.counts[row.outcome] += Number(row.launches);
    }
  }
  // Totais e proporções de cada bloco. Os não sucessos são proporção dos não
  // sucessos (painel de baixo).
  for (const bin of bins) {
    bin.total = d3.sum(OUTCOME_ORDER, (outcome) => bin.counts[outcome]);
    bin.otherTotal = d3.sum(otherOutcomes, (outcome) => bin.counts[outcome]);
    bin.successShare = bin.total ? bin.counts.sucesso / bin.total : 0;
    for (const outcome of otherOutcomes) {
      bin[outcome] = bin.otherTotal ? bin.counts[outcome] / bin.otherTotal : 0;
    }
  }

  const binLabels = bins.map((bin) => bin.label);
  // Uma coluna por bloco.
  const x = d3.scaleBand().domain(binLabels).range([0, innerWidth]).padding(0.18);
  // Quando há muitos blocos, mostra só alguns rótulos no eixo X.
  const tickStep = Math.max(1, Math.ceil(bins.length / Math.max(2, Math.floor(innerWidth / 62))));
  const xTickValues = bins
    .filter((_bin, index) => index % tickStep === 0 || index === bins.length - 1)
    .map((bin) => bin.label);
  // Legenda dos não sucessos, quebrando em mais linhas se faltar largura.
  const legendItems = otherOutcomes.map((outcome) => ({
    outcome,
    label: OUTCOME_LABELS[outcome],
    width: OUTCOME_LABELS[outcome].length * 5.5 + 25,
  }));
  let legendX = 0;
  let legendRow = 0;
  for (const item of legendItems) {
    if (legendX > 0 && legendX + item.width > innerWidth) {
      legendRow += 1;
      legendX = 0;
    }
    item.x = legendX;
    item.row = legendRow;
    legendX += item.width + 12;
  }
  const lowerLegendSpace = (legendRow + 1) * 16 + 4;
  const panelGap = 22;
  const xAxisSpace = 26;
  const successLegendSpace = 22;
  // Divide a altura entre os dois painéis.
  const panelHeight = (
    height - margin.top - margin.bottom - panelGap - 2 * xAxisSpace
      - successLegendSpace - lowerLegendSpace
  ) / 2;
  const successY = d3.scaleLinear().domain([0, 1]).range([panelHeight, 0]);
  const otherY = d3.scaleLinear().domain([0, 1]).range([panelHeight, 0]);
  const successTicks = [0, 0.25, 0.5, 0.75, 1];
  const otherTicks = d3.range(0, 6).map((tick) => tick / 5);
  // Descrição dos filtros, para leitores de tela.
  const filters = [
    state.actor && `ator ${state.actor}`,
    state.sector && `setor ${state.sector}`,
  ].filter(Boolean);
  const filterDescription = filters.length ? ` para ${filters.join(" e ")}` : "";
  const svg = svgRoot(
    element,
    width,
    height,
    `Resultados dos lançamentos em blocos de três anos${filterDescription}, de ${startYear} a ${endYear}. O painel superior mostra sucessos e não sucessos em relação a todos os lançamentos; o inferior mostra a distribuição relativa das categorias de não sucesso.`,
  );
  const successPanel = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);
  const successAxisY = margin.top + panelHeight;
  const successLegendTop = successAxisY + xAxisSpace;
  const otherTop = successLegendTop + successLegendSpace + panelGap;
  const otherPanel = svg.append("g")
    .attr("transform", `translate(${margin.left},${otherTop})`);
  const addPercentAxes = (panel, scale, ticks) => {
    panel.append("g").attr("class", "grid-axis")
      .call(d3.axisLeft(scale).tickValues(ticks).tickSize(-innerWidth).tickFormat(() => ""));
    panel.append("g").attr("class", "axis")
      .call(d3.axisLeft(scale).tickValues(ticks).tickFormat(d3.format(".0%")));
  };
  addPercentAxes(successPanel, successY, successTicks);
  addPercentAxes(otherPanel, otherY, otherTicks);
  successPanel.append("text").attr("class", "chart-panel-title")
    .attr("x", 0).attr("y", -8)
    .text("Sucesso e não sucesso (% de todos os lançamentos)");
  otherPanel.append("text").attr("class", "chart-panel-title")
    .attr("x", 0).attr("y", -8)
    .text("Composição dos não sucessos (% dos não sucessos)");

  // Painel de cima: coluna cinza (todos os lançamentos) com a parte de sucesso por cima.
  const successMarks = successPanel.selectAll(".success-bin")
    .data(bins.filter((bin) => bin.total > 0))
    .join("g")
    .attr("class", "success-bin")
    .attr("transform", (bin) => `translate(${x(bin.label)},0)`)
    .on("pointermove", (event, bin) => {
      const count = bin.counts.sucesso;
      tooltip(element, event,
        `${bin.label} · Sucesso: ${fmtInt.format(count)} (${fmtPct(bin.successShare)}); não sucesso: ${fmtInt.format(bin.otherTotal)} (${fmtPct(1 - bin.successShare)})`);
    })
    .on("pointerleave", () => hideTooltip(element));
  successMarks.append("rect")
    .attr("width", x.bandwidth())
    .attr("height", panelHeight)
    .attr("fill", "#c8cbd1");
  successMarks.append("rect")
    .attr("y", (bin) => successY(bin.successShare))
    .attr("width", x.bandwidth())
    .attr("height", (bin) => panelHeight - successY(bin.successShare))
    .attr("fill", OUTCOME_COLORS.sucesso);
  successMarks.append("title")
    .text((bin) =>
      `${bin.label} · Sucesso: ${fmtInt.format(bin.counts.sucesso)} (${fmtPct(bin.successShare)}); não sucesso: ${fmtInt.format(bin.otherTotal)} (${fmtPct(1 - bin.successShare)})`,
    );

  successPanel.append("g").attr("class", "axis")
    .attr("transform", `translate(0,${panelHeight})`)
    .call(d3.axisBottom(x).tickValues(xTickValues));

  const successLegend = svg.append("g")
    .attr("class", "success-panel-legend")
    .attr("transform", `translate(${margin.left},${successLegendTop + 12})`);
  const successLegendItems = [
    { label: "Sucesso", color: OUTCOME_COLORS.sucesso, x: 0 },
    { label: "Não sucesso", color: "#c8cbd1", x: 92 },
  ];
  const successLegendEntry = successLegend.selectAll("g")
    .data(successLegendItems)
    .join("g")
    .attr("transform", (item) => `translate(${item.x},0)`);
  successLegendEntry.append("rect")
    .attr("width", 9).attr("height", 9).attr("rx", 1)
    .attr("y", -7)
    .attr("fill", (item) => item.color);
  successLegendEntry.append("text")
    .attr("x", 14).attr("y", 1)
    .text((item) => item.label);

  // Painel de baixo: barras empilhadas com a proporção de cada tipo de não sucesso.
  const stackedOthers = d3.stack().keys(otherOutcomes)(bins);
  otherPanel.selectAll("g.outcome-series")
    .data(stackedOthers, (series) => series.key)
    .join("g")
    .attr("class", "outcome-series")
    .attr("fill", (series) => OUTCOME_COLORS[series.key])
    .selectAll("rect")
    .data((series) => series.map((segment) => ({ segment, outcome: series.key })))
    .join("rect")
    .attr("x", ({ segment }) => x(segment.data.label))
    .attr("y", ({ segment }) => otherY(segment[1]))
    .attr("width", x.bandwidth())
    .attr("height", ({ segment }) => Math.max(
      0,
      otherY(segment[0]) - otherY(segment[1]),
    ))
    .on("pointermove", (event, { segment, outcome }) => {
      const count = segment.data.counts[outcome];
      tooltip(element, event,
        `${segment.data.label} · ${OUTCOME_LABELS[outcome]}: ${fmtInt.format(count)} (${fmtPct(count / segment.data.otherTotal)} dos não sucessos; ${fmtPct(count / segment.data.total)} de todos os lançamentos)`);
    })
    .on("pointerleave", () => hideTooltip(element))
    .append("title")
    .text(({ segment, outcome }) => {
      const count = segment.data.counts[outcome];
      return `${segment.data.label} · ${OUTCOME_LABELS[outcome]}: ${fmtInt.format(count)} (${fmtPct(count / segment.data.otherTotal)} dos não sucessos; ${fmtPct(count / segment.data.total)} de todos os lançamentos)`;
    });

  svg.append("g").attr("class", "axis")
    .attr("transform", `translate(${margin.left},${otherTop + panelHeight})`)
    .call(d3.axisBottom(x).tickValues(xTickValues));

  const outcomeLegend = svg.append("g")
    .attr("class", "outcome-panel-legend")
    .attr("role", "group")
    .attr("aria-label", "Categorias de não sucesso")
    .attr("transform", `translate(${margin.left},${otherTop + panelHeight + xAxisSpace + 12})`);
  const outcomeLegendEntry = outcomeLegend.selectAll("g")
    .data(legendItems)
    .join("g")
    .attr("transform", (item) => `translate(${item.x},${item.row * 16})`);
  outcomeLegendEntry.append("rect")
    .attr("width", 9).attr("height", 9).attr("rx", 1)
    .attr("y", -7)
    .attr("fill", (item) => OUTCOME_COLORS[item.outcome]);
  outcomeLegendEntry.append("text")
    .attr("x", 14).attr("y", 1)
    .text((item) => item.label);

  // Aviso quando os filtros não deixam nenhum lançamento.
  if (!rows.length) {
    svg.append("text")
      .attr("class", "empty-state")
      .attr("x", width / 2)
      .attr("y", height / 2)
      .attr("text-anchor", "middle")
      .text("Sem lançamentos para os filtros atuais.");
  }

}

// Mapa das bases: a posição mostra onde fica a base e a área do círculo, quantos
// lançamentos houve. A cor é neutra de propósito, para não confundir "onde" com "quem".
export function drawMap(element, sites, world, state) {
  const { width, height } = chartSize(element, 310);
  const svg = svgRoot(element, width, height,
    "Mapa das bases orbitais com tamanho do círculo proporcional ao número de lançamentos no período.");
  // Projeção Natural Earth, ajustada ao tamanho do cartão.
  const projection = d3.geoNaturalEarth1().fitExtent(
    [[12, 12], [width - 12, height - 12]],
    feature(world, world.objects.countries),
  );
  const path = d3.geoPath(projection);
  svg.append("g").selectAll("path")
    .data(feature(world, world.objects.countries).features)
    .join("path").attr("class", "map-country").attr("d", path);
  // Raiz quadrada, para a área do círculo (e não o raio) ser proporcional ao volume.
  const radius = d3.scaleSqrt()
    .domain([1, d3.max(sites, (site) => Number(site.launches)) || 1])
    .range([2.5, 12]);
  svg.append("g").selectAll("circle").data(sites, (site) => `${site.site_name}-${site.lat}-${site.lon}`)
    .join("circle")
    .attr("class", "site-dot")
    .attr("transform", (site) => {
      const point = projection([Number(site.lon), Number(site.lat)]);
      return point ? `translate(${point})` : null;
    })
    .attr("r", (site) => radius(Number(site.launches)))
    .attr("fill", COLORS.accent)
    .attr("fill-opacity", 0.62)
    .on("pointermove", (event, site) => {
      tooltip(element, event,
        `${site.site_name || "Base não identificada"} (${site.site_state || "?"}) · ${fmtInt.format(site.launches)} lançamentos`);
    })
    .on("pointerleave", () => hideTooltip(element))
    .append("title")
    .text((site) => `${site.site_name || "Base não identificada"}: ${fmtInt.format(site.launches)} lançamentos`);

  const filters = [
    state.actor,
    state.sector && `setor ${state.sector}`,
  ].filter(Boolean);
  const focus = filters.length ? ` de ${filters.join(" · ")}` : "";
  element.closest(".card").querySelector(".map-context").textContent =
    `Bases${focus} entre ${state.years[0]} e ${state.years[1]}; o tamanho representa o volume de lançamentos.`;
}

export function drawObjectsVsLaunches(element, rows, years) {
  const data = rows.filter((row) => row.objects != null);
  if (!data.length) {
    element.innerHTML = '<p class="empty-state">Sem dados do OWID para este período.</p>';
    return;
  }
  const { width, height } = chartSize(element, 230);
  const margin = { top: 24, right: 16, bottom: 24, left: 56 };
  const innerWidth = width - margin.left - margin.right;
  const panelGap = 20;
  const xAxisSpace = 20;
  const panelHeight = (height - margin.top - margin.bottom - panelGap - xAxisSpace) / 2;

  // Eixo de anos fixo (1957-2026), igual à linha do tempo: esta vista não
  // segue os filtros de ator e setor, porque compara o total mundial de
  // lançamentos (GCAT) com a série "World" do OWID, que não tem essa
  // granularidade. A faixa cinza abaixo mostra o período em destaque, para
  // ancorar a vista ao resto do painel coordenado sem refazer a consulta.
  const x = d3.scaleLinear().domain([1957, 2026]).range([0, innerWidth]);
  const launchesMax = d3.max(data, (row) => Number(row.launches)) || 1;
  const objectsMax = d3.max(data, (row) => Number(row.objects)) || 1;
  const launchesY = d3.scaleLinear().domain([0, launchesMax]).nice().range([panelHeight, 0]);
  const objectsY = d3.scaleLinear().domain([0, objectsMax]).nice().range([panelHeight, 0]);

  const svg = svgRoot(
    element,
    width,
    height,
    "Dois painéis empilhados comparam, ano a ano, o número de lançamentos orbitais do GCAT e o número de objetos colocados em órbita no mundo segundo a Our World in Data. A área sombreada marca o período selecionado na linha do tempo.",
  );
  const launchesPanel = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  const objectsTop = margin.top + panelHeight + xAxisSpace + panelGap;
  const objectsPanel = svg.append("g").attr("transform", `translate(${margin.left},${objectsTop})`);

  const [selStart, selEnd] = years;
  const bandX = Math.max(0, x(selStart));
  const bandWidth = Math.max(0, x(Math.min(2026, selEnd)) - bandX);
  for (const panel of [launchesPanel, objectsPanel]) {
    panel.append("rect")
      .attr("x", bandX).attr("width", bandWidth)
      .attr("y", 0).attr("height", panelHeight)
      .attr("fill", COLORS.muted).attr("fill-opacity", 0.08);
  }

  const addAxis = (panel, scale) => {
    panel.append("g").attr("class", "grid-axis")
      .call(d3.axisLeft(scale).ticks(3).tickSize(-innerWidth).tickFormat(() => ""));
    panel.append("g").attr("class", "axis")
      .call(d3.axisLeft(scale).ticks(3).tickFormat(d3.format("~s")));
  };
  addAxis(launchesPanel, launchesY);
  addAxis(objectsPanel, objectsY);
  launchesPanel.append("text").attr("class", "chart-panel-title").attr("x", 0).attr("y", -9)
    .text("Lançamentos orbitais por ano (GCAT, todos os atores)");
  objectsPanel.append("text").attr("class", "chart-panel-title").attr("x", 0).attr("y", -9)
    .text("Objetos lançados em órbita por ano, no mundo (OWID)");

  const xAxis = d3.axisBottom(x).ticks(Math.min(8, Math.floor(innerWidth / 75))).tickFormat(d3.format("d"));
  launchesPanel.append("g").attr("class", "axis").attr("transform", `translate(0,${panelHeight})`).call(xAxis);
  objectsPanel.append("g").attr("class", "axis").attr("transform", `translate(0,${panelHeight})`).call(xAxis);

  const lineFor = (yScale, key) => d3.line()
    .x((row) => x(Number(row.year)))
    .y((row) => yScale(Number(row[key])));
  launchesPanel.append("path").datum(data).attr("fill", "none")
    .attr("stroke", COLORS.accent).attr("stroke-width", 2)
    .attr("d", lineFor(launchesY, "launches"));
  objectsPanel.append("path").datum(data).attr("fill", "none")
    .attr("stroke", COLORS.highlight).attr("stroke-width", 2)
    .attr("d", lineFor(objectsY, "objects"));

  // O hover informa a razão objetos/lançamento: é o número que explica a
  // comparação entre os dois painéis (rideshare e megaconstelações elevam a
  // razão sem precisar de um eixo duplo, que distorceria a leitura das escalas).
  const tooltipText = (row) => {
    const ratio = Number(row.launches) ? Number(row.objects) / Number(row.launches) : 0;
    return `${row.year} · ${fmtInt.format(row.launches)} lançamentos · ${fmtInt.format(row.objects)} objetos · ${ratio.toFixed(1)} objetos por lançamento`;
  };
  const addDots = (panel, yScale, key) => {
    panel.append("g").selectAll("circle").data(data).join("circle")
      .attr("cx", (row) => x(Number(row.year)))
      .attr("cy", (row) => yScale(Number(row[key])))
      .attr("r", 2.4)
      .attr("fill", key === "launches" ? COLORS.accent : COLORS.highlight)
      .on("pointermove", (event, row) => tooltip(element, event, tooltipText(row)))
      .on("pointerleave", () => hideTooltip(element))
      .append("title").text((row) => tooltipText(row));
  };
  addDots(launchesPanel, launchesY, "launches");
  addDots(objectsPanel, objectsY, "objects");
}

// Mini gráfico de linha do painel de detalhe. Cada ator usa a própria escala em Y,
// então serve para ver a forma da curva, não para comparar atores.
function drawTrendChart(element, rows, label, color, selectedYears) {
  if (!rows.length) {
    element.textContent = "Nenhum lançamento neste intervalo.";
    element.classList.add("detail-empty");
    return;
  }
  element.classList.remove("detail-empty");
  const { width, height } = chartSize(element, 100);
  const margin = { top: 8, right: 22, bottom: 19, left: 22 };
  const [startYear, endYear] = selectedYears;
  const yearCount = endYear - startYear + 1;
  const tickCount = Math.min(yearCount, yearCount <= 6 ? yearCount : 4);
  const tickValues = Array.from({ length: tickCount }, (_, index) =>
    Math.round(startYear + index * (yearCount - 1) / Math.max(1, tickCount - 1)),
  );
  const x = d3.scaleLinear()
    .domain(selectedYears)
    .range([margin.left, width - margin.right]);
  const max = d3.max(rows, (row) => Number(row.launches)) || 1;
  const y = d3.scaleLinear().domain([0, max]).nice()
    .range([height - margin.bottom, margin.top]);
  const svg = svgRoot(element, width, height, `Lançamentos anuais de ${label}.`);
  svg.append("path").datum(rows)
    .attr("fill", "none").attr("stroke", color)
    .attr("stroke-width", 2)
    .attr("d", d3.line()
      .x((row) => x(Number(row.year)))
      .y((row) => y(Number(row.launches))));
  svg.append("g").selectAll("circle").data(rows).join("circle")
    .attr("cx", (row) => x(Number(row.year)))
    .attr("cy", (row) => y(Number(row.launches)))
    .attr("r", 2.5).attr("fill", color)
    .append("title").text((row) => `${row.year}: ${fmtInt.format(row.launches)} lançamentos`);
  svg.append("g").attr("class", "axis")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).tickValues(tickValues).tickFormat(d3.format("d")));
}

// Mostra o ator ou setor selecionado, ou uma mensagem quando não há seleção.
export function drawFocusSummary(element, label, value, emptyMessage) {
  element.innerHTML = `
    <p class="eyebrow"></p>
    ${value ? '<h3 class="focus-name"></h3>' : ""}
    ${value ? "" : '<p class="focus-message"></p>'}
  `;
  element.querySelector(".eyebrow").textContent = label;
  if (value) element.querySelector(".focus-name").textContent = value;
  else element.querySelector(".focus-message").textContent = emptyMessage;
}

// Métrica do painel de detalhe: ano de pico do ator selecionado.
export function drawFocusMetrics(element, actor, detailRows) {
  element.replaceChildren();
  if (!actor) return;

  const peakYear = detailRows.reduce((peak, row) =>
    !peak || Number(row.launches) > Number(peak.launches) ? row : peak, null);
  const value = peakYear
    ? `${peakYear.year} · ${fmtInt.format(peakYear.launches)} lançamentos`
    : "— · sem lançamentos";
  const highlight = document.createElement("p");
  highlight.className = "focus-highlight";
  const strong = document.createElement("strong");
  strong.textContent = "Ano de pico:";
  const highlightedValue = document.createElement("span");
  highlightedValue.className = "focus-highlight-value";
  highlightedValue.textContent = ` ${value}`;
  highlight.append(strong, highlightedValue);
  element.append(highlight);
}

// Painel de detalhe: ritmo anual do ator selecionado e seus principais operadores.
export function drawDetailChart(element, noteElement, originsElement, rows, actor, origins, years) {
  noteElement.hidden = !actor;
  originsElement.hidden = !actor;
  originsElement.innerHTML = "";
  if (!actor) {
    element.innerHTML = '<div class="detail-empty">Selecione um ator para ver o ritmo anual.</div>';
    return;
  }
  drawTrendChart(element, rows, actor, ACTOR_COLORS[actor] || ACTOR_COLORS.Outros, years);
  originsElement.innerHTML = '<p class="eyebrow">Operadores e países no grupo</p><ul></ul>';
  const originList = originsElement.querySelector("ul");
  if (!origins.length) {
    const item = document.createElement("li");
    item.textContent = "País de origem não informado pelo GCAT.";
    originList.append(item);
    return;
  }
  for (const origin of origins) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = `${origin.org_name || "Operador não identificado"} · ${origin.org_state}`;
    const count = document.createElement("strong");
    count.textContent = fmtInt.format(origin.launches);
    item.append(name, count);
    originList.append(item);
  }
}
