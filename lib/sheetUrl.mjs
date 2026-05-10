/**
 * Accepts:
 *   - Full Google Sheets edit URL (https://docs.google.com/spreadsheets/d/SHEET_ID/edit#gid=0)
 *   - A "publish to web" CSV URL
 *   - A bare sheet ID
 * Returns a CSV export URL the server can fetch without OAuth, OR throws.
 *
 * NOTE: the source sheet must be either public ("Anyone with the link can view")
 * or "Published to the web". For private sheets we'll need OAuth in Phase 2.
 */
export function toCsvUrl(input) {
  if (!input) throw new Error('Empty sheet URL');
  const s = String(input).trim();

  // Already a CSV/TSV export URL
  if (/output=csv|export\?format=csv/.test(s)) return s;

  // Full Sheets URL → extract ID + gid
  const idMatch = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  const gidMatch = s.match(/[#&?]gid=(\d+)/);
  if (idMatch) {
    const id = idMatch[1];
    const gid = gidMatch ? gidMatch[1] : '0';
    return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`;
  }

  // Bare ID (alphanumeric + dashes/underscores, 30+ chars)
  if (/^[a-zA-Z0-9_-]{30,}$/.test(s)) {
    return `https://docs.google.com/spreadsheets/d/${s}/export?format=csv&gid=0`;
  }

  throw new Error('Could not parse sheet URL or ID');
}

/** Returns the gid (numeric tab id) from a Sheets URL, or 0 if absent. */
export function extractGid(input) {
  if (!input) return 0;
  const m = String(input).match(/[#&?]gid=(\d+)/);
  return m ? Number(m[1]) : 0;
}

/** Returns the spreadsheet ID from a Sheets URL, or null. */
export function extractSheetId(input) {
  if (!input) return null;
  const m = String(input).match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9_-]{30,}$/.test(String(input).trim())) return String(input).trim();
  return null;
}
