import { NextResponse } from 'next/server';
import { toCsvUrl, extractGid, extractSheetId } from '../../../lib/sheetUrl.mjs';
import { inferSchema } from '../../../lib/inferSchema.mjs';
import { proposeLayout } from '../../../lib/proposeLayout.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parseCSV(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') { inQuotes = false; }
      else { cur += ch; }
    } else {
      if (ch === '"') { inQuotes = true; }
      else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (ch === '\r') { /* ignored */ }
      else { cur += ch; }
    }
  }
  if (cur !== '' || row.length > 0) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(c => c !== ''));
}

/**
 * Find the actual header row in messy sheets that have title banners or empty
 * leading rows. Mirrors the Apps Script's detectHeaderRow logic so reads and
 * writes stay aligned. Returns { rows, headerRowIndex } where rows starts at
 * the detected header row, and headerRowIndex is the 0-based index of the
 * header in the ORIGINAL rows array (useful for diagnostics).
 *
 * Heuristic: scan the first 8 rows. The header row is the first row with at
 * least 2 non-empty cells where ≥50% of cells are filled.
 */
function trimToHeaderRow(rows) {
  if (rows.length === 0) return { rows, headerRowIndex: 0, skippedRows: 0 };
  const scanLimit = Math.min(rows.length, 8);
  // Use the widest row in the scan window as the column count baseline —
  // title rows are often only 1 cell wide which would skew a simple length check.
  const colCount = Math.max(1, ...rows.slice(0, scanLimit).map(r => r.length));
  for (let i = 0; i < scanLimit; i++) {
    const row = rows[i];
    const nonEmpty = row.filter(v => String(v).trim() !== '').length;
    if (nonEmpty >= 2 && nonEmpty / colCount >= 0.5) {
      return { rows: rows.slice(i), headerRowIndex: i, skippedRows: i };
    }
  }
  return { rows, headerRowIndex: 0, skippedRows: 0 };
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const sheetParam = searchParams.get('url');
    if (!sheetParam) {
      return NextResponse.json({ error: 'Missing ?url=' }, { status: 400 });
    }

    let csvUrl;
    try {
      csvUrl = toCsvUrl(sheetParam);
    } catch (e) {
      return NextResponse.json({ error: `URL parse failed: ${e.message}`, input: sheetParam }, { status: 400 });
    }

    let csvText;
    try {
      const res = await fetch(csvUrl, { redirect: 'follow' });
      if (!res.ok) {
        return NextResponse.json({
          error: `Sheet fetch failed (${res.status}). Make sure it's shared as "Anyone with the link can view".`,
          csvUrl,
        }, { status: 502 });
      }
      csvText = await res.text();
    } catch (e) {
      return NextResponse.json({ error: `Network error: ${e.message}`, csvUrl }, { status: 502 });
    }

    if (csvText.trim().startsWith('<!DOCTYPE') || csvText.trim().startsWith('<html')) {
      return NextResponse.json({
        error: 'Got HTML instead of CSV — sheet is not publicly accessible. Share with "Anyone with the link can view".',
      }, { status: 403 });
    }

    let rows;
    try {
      rows = parseCSV(csvText);
    } catch (e) {
      return NextResponse.json({ error: `CSV parse failed: ${e.message}` }, { status: 422 });
    }
    if (rows.length === 0) {
      return NextResponse.json({ error: 'Sheet appears to be empty.' }, { status: 422 });
    }

    // Detect and skip leading title rows / empty rows. The dashboard's `rowIndex`
    // for edits is 0-based starting from the first data row AFTER this header,
    // which matches what the Apps Script computes on the write side.
    const trimmed = trimToHeaderRow(rows);
    rows = trimmed.rows;
    if (rows.length === 0) {
      return NextResponse.json({ error: 'No header row detected in the sheet.' }, { status: 422 });
    }

    let schema, layout;
    try {
      schema = inferSchema(rows);
      layout = proposeLayout(schema);
    } catch (e) {
      console.error('Inference/layout error:', e);
      return NextResponse.json({
        error: `Inference failed: ${e.message}`,
        stack: e.stack,
      }, { status: 500 });
    }

    return NextResponse.json({
      rows,
      schema,
      layout,
      sheetId: extractSheetId(sheetParam),
      gid: extractGid(sheetParam),
      skippedRows: trimmed.skippedRows,
      fetchedAt: new Date().toISOString(),
    });
  } catch (e) {
    console.error('Unhandled API error:', e);
    return NextResponse.json({
      error: `Server error: ${e.message}`,
      stack: e.stack,
    }, { status: 500 });
  }
}