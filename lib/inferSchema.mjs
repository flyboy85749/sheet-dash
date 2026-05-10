/**
 * Schema inference engine.
 * Given a 2D array of cells (header row + data rows), produces a JSON-serializable
 * schema describing each column. The output is intentionally portable so it can be
 * persisted to a Postgres jsonb column later without transformation.
 */

// ──────────────────────────── primitive detectors ──────────────────────────

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const US_DATE_RE = /^(?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])[/-]\d{2,4}$/;
const EU_DATE_RE = /^(?:0?[1-9]|[12]\d|3[01])[/-](?:0?[1-9]|1[0-2])[/-]\d{2,4}$/;
const CURRENCY_RE = /^[\$\€\£\¥\₹]\s?-?\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?$|^-?\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?\s?[\$\€\£\¥\₹]$/;
const PERCENT_RE = /^-?\d+(?:\.\d+)?\s?%$/;
const NUMERIC_RE = /^-?\d{1,3}(?:,\d{3})*(?:\.\d+)?$|^-?\d+(?:\.\d+)?$/;
const URL_RE = /^https?:\/\/[^\s]+$/i;
const IMAGE_EXT_RE = /\.(jpg|jpeg|png|gif|webp|svg|avif)(?:\?|$)/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[\+\(]?[\d\s\-\(\)\.]{7,}$/;
const BOOL_TRUE = new Set(['true', 'yes', 'y', '1', 'on']);
const BOOL_FALSE = new Set(['false', 'no', 'n', '0', 'off']);

const isEmpty = v => v == null || String(v).trim() === '';
const norm = v => String(v).trim();

const isISODate = v => ISO_DATE_RE.test(norm(v)) && !isNaN(Date.parse(norm(v)));
const isUSDate = v => US_DATE_RE.test(norm(v));
const isEUDate = v => EU_DATE_RE.test(norm(v));
const isAnyDate = v => isISODate(v) || isUSDate(v) || isEUDate(v);

const isCurrency = v => CURRENCY_RE.test(norm(v));
const isPercent = v => PERCENT_RE.test(norm(v));
const isNumeric = v => NUMERIC_RE.test(norm(v));
const isUrl = v => URL_RE.test(norm(v));
const isImageUrl = v => isUrl(v) && IMAGE_EXT_RE.test(norm(v));
const isEmail = v => EMAIL_RE.test(norm(v));
const isPhone = v => PHONE_RE.test(norm(v)) && /\d{7,}/.test(norm(v).replace(/\D/g, ''));
const isBool = v => {
  const s = norm(v).toLowerCase();
  return BOOL_TRUE.has(s) || BOOL_FALSE.has(s);
};

// Stricter version for column-level classification: a column of only 0s and 1s
// is much more likely a numeric flag than a boolean — we only treat it as boolean
// when we see actual word-form values (true/false/yes/no/y/n/on/off) somewhere.
const hasWordBool = vals => vals.some(v => {
  const s = norm(v).toLowerCase();
  return s === 'true' || s === 'false' || s === 'yes' || s === 'no' ||
         s === 'y' || s === 'n' || s === 'on' || s === 'off';
});

// ──────────────────────────── parsers (for stats) ──────────────────────────

function parseNumber(v) {
  const s = norm(v).replace(/,/g, '');
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

function parseCurrency(v) {
  const s = norm(v).replace(/[\$\€\£\¥\₹,\s]/g, '');
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

function parsePercent(v) {
  const s = norm(v).replace(/[%\s]/g, '');
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

function parseDate(v) {
  const s = norm(v);
  // ISO is unambiguous
  if (isISODate(s)) return new Date(s);
  // US/EU: heuristic — if month > 12 anywhere, can't be US
  const parts = s.split(/[/-]/);
  if (parts.length === 3) {
    let [a, b, c] = parts.map(p => parseInt(p, 10));
    if (c < 100) c += 2000;
    // Default to US (MM/DD/YYYY) since CSV exports from US Sheets are most common
    if (a <= 12) return new Date(c, a - 1, b);
    return new Date(c, b - 1, a);
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function detectCurrencySymbol(samples) {
  const m = norm(samples[0]).match(/[\$\€\£\¥\₹]/);
  return m ? m[0] : '$';
}

// ──────────────────────────── header hints ─────────────────────────────────

function headerHint(header) {
  const h = String(header).toLowerCase();
  if (/\b(email|e-mail)\b/.test(h)) return 'email';
  if (/\b(phone|tel|mobile|cell|fax)\b/.test(h)) return 'phone';
  if (/\b(url|link|website|site)\b/.test(h)) return 'url';
  if (/\b(image|photo|picture|thumbnail|avatar|img)\b/.test(h)) return 'image';
  if (/\b(status|stage|state|category|type|tier|plan|priority)\b/.test(h)) return 'category';
  if (/\b(date|created|updated|modified|timestamp|time|day)\b/.test(h)) return 'date';
  if (/\b(price|cost|amount|revenue|total|sales|spend|budget|salary)\b/.test(h)) return 'currency';
  if (/\b(rate|percent|percentage|ratio|margin|conversion)\b/.test(h)) return 'percent';
  if (/\b(count|qty|quantity|number|num|#)\b/.test(h)) return 'number';
  if (/\b(active|enabled|done|completed|paid|verified)\b/.test(h)) return 'boolean';
  return null;
}

// Headers that strongly indicate a column is an identifier — never aggregate these
function isIdentifierHeader(header) {
  const h = String(header).toLowerCase().trim();
  // Exact matches and word-boundary matches
  if (/^(id|uuid|guid|key|pk|fk)$/.test(h)) return true;
  if (/\b(id|uuid|zip|zipcode|postal|postcode|sku|upc|ean|isbn|barcode|account|order|invoice|ref|reference)\b/.test(h)) return true;
  if (/_id$|_uuid$|_key$|_no$|_num$|_number$/.test(h)) return true;
  return false;
}

// ──────────────────────────── column inference ─────────────────────────────

const ALL_PASS = (vals, fn) => vals.length > 0 && vals.every(fn);
const RATIO_PASS = (vals, fn, threshold = 0.9) =>
  vals.length > 0 && vals.filter(fn).length / vals.length >= threshold;

export function inferColumn(header, rawSamples, opts = {}) {
  const { maxCategoryUnique = 12, categoryRatioMax = 0.5 } = opts;
  const samples = rawSamples.filter(v => !isEmpty(v));
  const hint = headerHint(header);

  if (samples.length === 0) {
    return { header, type: 'empty', hint, nullCount: rawSamples.length, sampleCount: 0 };
  }

  // Check most specific types first. Use ratio matching to tolerate a few
  // dirty rows (a real-world sheet always has some).
  let type = 'text';
  let extra = {};

  if (RATIO_PASS(samples, isISODate) || RATIO_PASS(samples, isAnyDate)) {
    type = 'date';
  } else if (RATIO_PASS(samples, isCurrency)) {
    type = 'currency';
    extra.symbol = detectCurrencySymbol(samples);
  } else if (RATIO_PASS(samples, isPercent)) {
    type = 'percent';
  } else if (RATIO_PASS(samples, isImageUrl)) {
    type = 'image';
  } else if (RATIO_PASS(samples, isUrl)) {
    type = 'url';
  } else if (RATIO_PASS(samples, isEmail)) {
    type = 'email';
  } else if (RATIO_PASS(samples, isBool) && hasWordBool(samples)) {
    type = 'boolean';
  } else if (RATIO_PASS(samples, isNumeric)) {
    // Numeric — but is it a measurement or an identifier?
    type = 'number';
    const measurementHeader = /\b(qty|quantity|count|units|amount|total|price|cost|revenue|sales|spend|budget|salary|score|rating|age|weight|height|distance|duration|hours|minutes|seconds|days|temperature|pressure|speed)\b/i.test(header);
    if (isIdentifierHeader(header) && !measurementHeader) {
      type = 'identifier';
    } else if (!measurementHeader) {
      // Data-shape check: only flag as identifier with strong signals.
      // Need larger sample (≥15) AND all unique integers AND values look like
      // sequential IDs (large numbers, often >1000, not concentrated in low range)
      const nums = samples.map(parseNumber).filter(n => n !== null);
      const allIntegers = nums.every(n => Number.isInteger(n) && n >= 0);
      const unique = new Set(samples.map(norm)).size;
      const uniqueRatio = unique / samples.length;
      const max = nums.length > 0 ? Math.max(...nums) : 0;
      const looksLikeIDs = allIntegers && uniqueRatio >= 0.95 &&
                          samples.length >= 15 && max > 100;
      if (looksLikeIDs) {
        type = 'identifier';
      } else if (nums.length > 0 && nums.filter(n => n === 0).length / nums.length > 0.8) {
        type = 'sparse-number';
      }
    }
  } else if (hint === 'phone' && RATIO_PASS(samples, isPhone, 0.7)) {
    type = 'phone';
  } else {
    const unique = new Set(samples.map(norm)).size;
    const ratio = unique / samples.length;
    // Small samples need a different rule: if we have few rows, the ratio test
    // is unreliable. Treat it as category when cardinality is genuinely low,
    // even if the per-row ratio looks high.
    const isSmallSample = samples.length < 8;
    const categoryByRatio = unique <= maxCategoryUnique && ratio < categoryRatioMax;
    const categoryBySize = isSmallSample && unique <= Math.max(4, Math.floor(samples.length * 0.75));
    if (categoryByRatio || categoryBySize) {
      type = 'category';
      extra.values = [...new Set(samples.map(norm))].sort();
      extra.cardinality = unique;
    } else {
      // Fall back to header hint if data was inconclusive
      if (hint && ['category', 'currency', 'number', 'percent'].indexOf(hint) === -1) {
        type = hint;
      }
    }
  }

  // Compute stats relevant to type
  const stats = computeStats(type, samples, extra);

  return {
    header,
    type,
    hint,
    nullCount: rawSamples.length - samples.length,
    sampleCount: samples.length,
    density: rawSamples.length > 0 ? samples.length / rawSamples.length : 0,
    cardinality: new Set(samples.map(norm)).size,
    ...extra,
    ...stats,
  };
}

function computeStats(type, samples, extra) {
  if (type === 'number' || type === 'currency' || type === 'percent') {
    const parser = type === 'currency' ? parseCurrency : type === 'percent' ? parsePercent : parseNumber;
    const nums = samples.map(parser).filter(n => n !== null);
    if (nums.length === 0) return {};
    const sum = nums.reduce((a, b) => a + b, 0);
    return {
      min: Math.min(...nums),
      max: Math.max(...nums),
      sum,
      mean: sum / nums.length,
    };
  }
  if (type === 'date') {
    const dates = samples.map(parseDate).filter(d => d && !isNaN(d.getTime()));
    if (dates.length === 0) return {};
    const times = dates.map(d => d.getTime());
    return {
      min: new Date(Math.min(...times)).toISOString(),
      max: new Date(Math.max(...times)).toISOString(),
    };
  }
  return {};
}

// ──────────────────────────── full schema ──────────────────────────────────

export function inferSchema(rows, opts = {}) {
  if (!rows || rows.length === 0) return { columns: [], rowCount: 0 };
  const headers = rows[0];
  const dataRows = rows.slice(1);
  const sampleSize = Math.min(opts.sampleSize ?? 200, dataRows.length);
  const sample = dataRows.slice(0, sampleSize);

  const columns = headers.map((header, idx) => {
    const colSamples = sample.map(r => r[idx]);
    return inferColumn(header || `Column ${idx + 1}`, colSamples, opts);
  });

  return {
    columns,
    rowCount: dataRows.length,
    sampledRows: sample.length,
  };
}

// Re-export parsers so widgets can render values consistently
export const parsers = { parseNumber, parseCurrency, parsePercent, parseDate };
