/**
 * Layout proposer.
 * Given a schema (output of inferSchema), produces a ranked list of widget
 * proposals. Each proposal has a confidence score; the dashboard picks the
 * top N to render. Proposals are JSON-serializable so they can be persisted
 * and edited later in the Phase 3 builder.
 */

const MEASUREMENT_TYPES = new Set(['number', 'currency', 'percent']);

function findColumns(schema, predicate) {
  return schema.columns.filter(predicate);
}

function dateColumns(schema) {
  return findColumns(schema, c => c.type === 'date' && c.density >= 0.5);
}

function measurementColumns(schema) {
  return findColumns(schema, c => MEASUREMENT_TYPES.has(c.type));
}

function categoryColumns(schema) {
  return findColumns(schema, c => c.type === 'category');
}

function imageColumns(schema) {
  return findColumns(schema, c => c.type === 'image');
}

function booleanColumns(schema) {
  return findColumns(schema, c => c.type === 'boolean');
}

function textColumns(schema) {
  return findColumns(schema, c =>
    c.type === 'text' && c.density >= 0.5 &&
    c.cardinality > 1 && c.cardinality < (c.sampleCount * 0.95)
  );
}

function proposeMeasurementKPIs(schema) {
  const proposals = [];
  for (const col of measurementColumns(schema)) {
    let score = 0.6;
    if (col.type === 'currency') score += 0.2;
    if (col.hint === 'currency' || col.hint === 'number') score += 0.1;
    if (/total|revenue|sales|amount/i.test(col.header)) score += 0.15;
    if (/avg|average|mean/i.test(col.header)) score += 0.05;
    proposals.push({
      kind: 'kpi',
      title: col.header,
      column: col.header,
      aggregation: 'sum',
      format: col.type,
      symbol: col.symbol,
      score: Math.min(score, 1),
    });
  }
  return proposals;
}

function proposeCountKPIs(schema) {
  const proposals = [];
  proposals.push({
    kind: 'count-kpi',
    title: 'Total records',
    subkind: 'total',
    score: 0.7,
  });
  // Unique counts: skip identifiers (their unique count == row count) and
  // single-value columns (uninteresting)
  const uniqueCandidates = schema.columns.filter(c =>
    (c.type === 'category' ||
     (c.type === 'text' && c.cardinality > 1 && c.cardinality < 1000))
    && c.density >= 0.5
    && c.cardinality >= 2
  );
  for (const col of uniqueCandidates.slice(0, 4)) {
    proposals.push({
      kind: 'count-kpi',
      title: `Unique ${col.header}`,
      subkind: 'unique',
      column: col.header,
      score: 0.55 + (col.type === 'category' ? 0.05 : 0),
    });
  }
  return proposals;
}

function proposeTimeSeries(schema) {
  const dates = dateColumns(schema);
  const nums = measurementColumns(schema);
  if (dates.length === 0) return [];
  const dateCol = dates[0];

  if (nums.length > 0) {
    const series = nums.slice(0, 4).map(c => c.header);
    return [{
      kind: 'timeseries',
      title: `${series.join(', ')} over time`,
      xColumn: dateCol.header,
      yColumns: series,
      score: 0.85,
    }];
  }
  return [{
    kind: 'timeseries-count',
    title: `Records over time`,
    xColumn: dateCol.header,
    score: 0.7,
  }];
}

function proposeCategoryBars(schema) {
  const cats = categoryColumns(schema);
  const nums = measurementColumns(schema);
  const proposals = [];
  for (const cat of cats) {
    for (const num of nums.slice(0, 2)) {
      proposals.push({
        kind: 'bar',
        title: `${num.header} by ${cat.header}`,
        groupBy: cat.header,
        valueColumn: num.header,
        aggregation: 'sum',
        format: num.type,
        symbol: num.symbol,
        score: 0.75,
      });
    }
  }
  return proposals;
}

function proposeCategoryDistribution(schema) {
  const cats = categoryColumns(schema).filter(c => c.cardinality >= 2);
  return cats.map(cat => ({
    kind: 'donut',
    title: `${cat.header} distribution`,
    column: cat.header,
    score: 0.55 + (cat.cardinality <= 5 ? 0.1 : 0),
  }));
}

function proposeTopN(schema) {
  const texts = textColumns(schema);
  return texts.slice(0, 3).map(col => ({
    kind: 'top-n',
    title: `Top ${col.header}`,
    column: col.header,
    limit: 10,
    score: 0.5,
  }));
}

function proposeBooleanCounters(schema) {
  const bools = booleanColumns(schema);
  return bools.map(b => ({
    kind: 'boolean-stat',
    title: b.header,
    column: b.header,
    score: 0.5,
  }));
}

function proposeCardGrid(schema) {
  const imgs = imageColumns(schema);
  if (imgs.length === 0) return [];
  const title = schema.columns.find(c => c.type === 'text' || c.type === 'category');
  return [{
    kind: 'card-grid',
    title: 'Items',
    imageColumn: imgs[0].header,
    titleColumn: title?.header,
    score: 0.7,
  }];
}

function proposeTable(schema) {
  return [{
    kind: 'table',
    title: 'All data',
    columns: schema.columns.map(c => c.header),
    score: 0.4,
  }];
}

export function proposeLayout(schema, opts = {}) {
  const { maxWidgets = 14 } = opts;

  const measurementKPIs = proposeMeasurementKPIs(schema);
  const countKPIs = proposeCountKPIs(schema);
  const timeseries = proposeTimeSeries(schema);
  const bars = proposeCategoryBars(schema);
  const donuts = proposeCategoryDistribution(schema);
  const topN = proposeTopN(schema);
  const bools = proposeBooleanCounters(schema);
  const cardGrid = proposeCardGrid(schema);
  const table = proposeTable(schema);

  // KPI strategy
  let kpis;
  if (measurementKPIs.length >= 2) {
    kpis = [...measurementKPIs.slice(0, 3), countKPIs[0]].slice(0, 4);
  } else if (measurementKPIs.length === 1) {
    kpis = [measurementKPIs[0], ...countKPIs.slice(0, 3)].slice(0, 4);
  } else {
    kpis = countKPIs.slice(0, 4);
  }

  const charts = [
    ...timeseries, ...bars, ...donuts, ...cardGrid, ...topN,
  ].sort((a, b) => b.score - a.score);

  const tail = [...bools, ...table].sort((a, b) => b.score - a.score);

  const ordered = [
    ...kpis,
    ...charts.slice(0, 6),
    ...tail.slice(0, 3),
  ].slice(0, maxWidgets);

  const allProposals = [
    ...measurementKPIs, ...countKPIs, ...timeseries, ...bars,
    ...donuts, ...topN, ...bools, ...cardGrid, ...table,
  ].sort((a, b) => b.score - a.score);

  return { proposals: ordered, allProposals };
}
