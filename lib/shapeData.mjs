import { parsers } from './inferSchema.mjs';

const { parseNumber, parseCurrency, parsePercent, parseDate } = parsers;

function valueParser(format) {
  if (format === 'currency') return parseCurrency;
  if (format === 'percent') return parsePercent;
  return parseNumber;
}

function rowsAsObjects(rows) {
  const [headers, ...data] = rows;
  return data.map(row => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = row[i]; });
    return obj;
  });
}

export function shapeKPI(rows, proposal) {
  const objs = rowsAsObjects(rows);
  const parse = valueParser(proposal.format);
  const values = objs.map(o => parse(o[proposal.column])).filter(v => v !== null);
  if (values.length === 0) return { value: 0, count: 0 };
  const sum = values.reduce((a, b) => a + b, 0);
  return {
    value: proposal.aggregation === 'mean' ? sum / values.length : sum,
    count: values.length,
  };
}

export function shapeTimeSeries(rows, proposal) {
  const objs = rowsAsObjects(rows);
  // Bucket by day; sort chronologically
  const buckets = new Map();
  for (const o of objs) {
    const d = parseDate(o[proposal.xColumn]);
    if (!d) continue;
    const key = d.toISOString().slice(0, 10);
    if (!buckets.has(key)) buckets.set(key, { date: key });
    const bucket = buckets.get(key);
    for (const y of proposal.yColumns) {
      const v = parseNumber(String(o[y] ?? '').replace(/[\$\€\£\¥\₹,%\s]/g, ''));
      if (v !== null) bucket[y] = (bucket[y] || 0) + v;
    }
  }
  return [...buckets.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function shapeBar(rows, proposal) {
  const objs = rowsAsObjects(rows);
  const parse = valueParser(proposal.format);
  const groups = new Map();
  for (const o of objs) {
    const key = String(o[proposal.groupBy] ?? '').trim();
    if (!key) continue;
    const v = parse(o[proposal.valueColumn]);
    if (v === null) continue;
    groups.set(key, (groups.get(key) || 0) + v);
  }
  return [...groups.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

export function shapeDonut(rows, proposal) {
  const objs = rowsAsObjects(rows);
  const counts = new Map();
  for (const o of objs) {
    const key = String(o[proposal.column] ?? '').trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()].map(([name, value]) => ({ name, value }));
}

export function shapeBooleanStat(rows, proposal) {
  const objs = rowsAsObjects(rows);
  let truthy = 0, falsy = 0;
  for (const o of objs) {
    const v = String(o[proposal.column] ?? '').trim().toLowerCase();
    if (['true', 'yes', 'y', '1', 'on'].includes(v)) truthy++;
    else if (['false', 'no', 'n', '0', 'off'].includes(v)) falsy++;
  }
  return { truthy, falsy, total: truthy + falsy };
}

export function shapeCardGrid(rows, proposal, limit = 24) {
  const objs = rowsAsObjects(rows);
  return objs.slice(0, limit).map(o => ({
    image: o[proposal.imageColumn],
    title: proposal.titleColumn ? o[proposal.titleColumn] : '',
  }));
}

export function shapeTable(rows, _proposal, limit = 100) {
  const [headers, ...data] = rows;
  return {
    headers,
    rows: data.slice(0, limit),
  };
}

export function shapeCountKPI(rows, proposal) {
  const objs = rowsAsObjects(rows);
  if (proposal.subkind === 'total') {
    return { value: objs.length, label: 'records' };
  }
  if (proposal.subkind === 'unique') {
    const uniq = new Set(
      objs.map(o => String(o[proposal.column] ?? '').trim()).filter(Boolean)
    );
    return { value: uniq.size, label: `unique ${proposal.column}` };
  }
  return { value: 0, label: '' };
}

export function shapeTimeSeriesCount(rows, proposal) {
  const objs = rowsAsObjects(rows);
  const buckets = new Map();
  for (const o of objs) {
    const d = parseDate(o[proposal.xColumn]);
    if (!d) continue;
    const key = d.toISOString().slice(0, 10);
    buckets.set(key, (buckets.get(key) || 0) + 1);
  }
  return [...buckets.entries()]
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function shapeTopN(rows, proposal) {
  const objs = rowsAsObjects(rows);
  const counts = new Map();
  for (const o of objs) {
    const key = String(o[proposal.column] ?? '').trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, proposal.limit || 10);
}

export function shapeForProposal(rows, proposal) {
  switch (proposal.kind) {
    case 'kpi': return shapeKPI(rows, proposal);
    case 'count-kpi': return shapeCountKPI(rows, proposal);
    case 'timeseries': return shapeTimeSeries(rows, proposal);
    case 'timeseries-count': return shapeTimeSeriesCount(rows, proposal);
    case 'bar': return shapeBar(rows, proposal);
    case 'donut': return shapeDonut(rows, proposal);
    case 'top-n': return shapeTopN(rows, proposal);
    case 'boolean-stat': return shapeBooleanStat(rows, proposal);
    case 'card-grid': return shapeCardGrid(rows, proposal);
    case 'table': return shapeTable(rows, proposal);
    default: return null;
  }
}
