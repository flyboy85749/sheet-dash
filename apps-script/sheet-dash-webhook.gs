/**
 * Sheet Dash — Webhook for inline cell edits
 * ──────────────────────────────────────────────────────────────────────────
 * See apps-script/README.md (alongside this file in the repo) for full
 * setup instructions with diagnostics. Quick version:
 *
 *   1. Open your sheet → Extensions → Apps Script
 *   2. Paste this entire file (replacing the default code)
 *   3. Edit the SHARED_SECRET below to your own random string
 *   4. Save (Ctrl/Cmd+S)
 *   5. Deploy → New deployment → type "Web app"
 *      Execute as: Me · Who has access: Anyone (NOT "Anyone with Google account")
 *   6. Authorize when Google prompts (Advanced → Go to (unsafe) → Allow)
 *   7. Copy the Web app URL → paste into Sheet Dash with the SHARED_SECRET
 *
 * To verify: visit YOUR_WEB_APP_URL?secret=YOUR_SECRET in a browser.
 * You should see JSON listing your tabs and their headers.
 *
 * To update: edit, save, then Deploy → Manage deployments → pencil icon →
 *            Version: New version → Deploy.
 *
 * ──────────────────────────────────────────────────────────────────────────
 */

const SHARED_SECRET = "change-me";

function json(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Find the actual header row in a sheet, skipping leading empty rows or
 * single-cell title banners. Returns { headerRow, headers, lastCol } where
 * headerRow is 1-indexed (matches Sheets row numbering).
 */
function detectHeaderRow(sheet) {
  const lastCol = sheet.getLastColumn();
  const lastRow = sheet.getLastRow();
  if (lastCol < 1 || lastRow < 1) {
    return { headerRow: 0, headers: [], lastCol: 0 };
  }
  // Scan the first 8 rows. Header = first row with ≥2 non-empty cells AND
  // ≥50% of columns filled.
  const scanLimit = Math.min(lastRow, 8);
  for (var r = 1; r <= scanLimit; r++) {
    const row = sheet.getRange(r, 1, 1, lastCol).getValues()[0];
    const nonEmpty = row.filter(function (v) {
      return String(v).trim() !== "";
    }).length;
    if (nonEmpty >= 2 && nonEmpty / lastCol >= 0.5) {
      return { headerRow: r, headers: row, lastCol: lastCol };
    }
  }
  return {
    headerRow: 0,
    headers: sheet.getRange(1, 1, 1, lastCol).getValues()[0],
    lastCol: lastCol,
  };
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return json({ ok: false, error: "No POST body received" });
    }
    const body = JSON.parse(e.postData.contents);

    if (body.secret !== SHARED_SECRET) {
      return json({ ok: false, error: "Unauthorized" });
    }
    if (body.action !== "update") {
      return json({ ok: false, error: "Unsupported action: " + body.action });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheets().find(function (s) {
      return s.getSheetId() === Number(body.sheetGid);
    });
    if (!sheet) {
      return json({ ok: false, error: "Sheet not found for gid=" + body.sheetGid });
    }

    const detected = detectHeaderRow(sheet);
    if (detected.headerRow === 0) {
      return json({
        ok: false,
        error: "Could not detect a header row in the first 8 rows.",
        sampleRows: sheet.getRange(1, 1, Math.min(5, sheet.getLastRow()), detected.lastCol).getValues(),
      });
    }
    const headers = detected.headers;
    const headerRow = detected.headerRow;

    // Tolerant column match: trim + lowercase
    const want = String(body.column || "").trim().toLowerCase();
    const colIndex = headers.findIndex(function (h) {
      return String(h).trim().toLowerCase() === want;
    });
    if (colIndex === -1) {
      return json({
        ok: false,
        error: "Column not found: " + body.column,
        availableHeaders: headers.map(function (h) { return String(h); }),
        headerRow: headerRow,
      });
    }

    // body.rowIndex is 0-based, counting from the FIRST DATA ROW.
    // Real sheet row = headerRow + 1 + rowIndex.
    const sheetRow = headerRow + 1 + Number(body.rowIndex);
    if (!isFinite(sheetRow) || sheetRow <= headerRow) {
      return json({ ok: false, error: "Invalid rowIndex" });
    }
    if (sheetRow > sheet.getLastRow()) {
      return json({ ok: false, error: "Row out of range (last row is " + sheet.getLastRow() + ")" });
    }

    sheet.getRange(sheetRow, colIndex + 1).setValue(body.value);
    return json({
      ok: true,
      written: {
        row: sheetRow,
        column: headers[colIndex],
        value: body.value,
      },
      headerRow: headerRow,
    });
  } catch (err) {
    return json({
      ok: false,
      error: "Script error: " + (err && err.message ? err.message : String(err)),
    });
  }
}

/**
 * Diagnostic ping. Visit YOUR_WEB_APP_URL?secret=YOUR_SECRET in a browser
 * to verify the deployment is alive and see each tab's headers.
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    if (params.secret !== SHARED_SECRET) {
      return json({ ok: false, error: "Unauthorized" });
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const tabs = ss.getSheets().map(function (s) {
      const detected = detectHeaderRow(s);
      return {
        name: s.getName(),
        gid: s.getSheetId(),
        headerRow: detected.headerRow,
        headers: detected.headers.map(function (h) { return String(h); }),
        rowCount: s.getLastRow(),
        colCount: s.getLastColumn(),
      };
    });
    return json({ ok: true, spreadsheet: ss.getName(), tabs: tabs });
  } catch (err) {
    return json({
      ok: false,
      error: "doGet error: " + (err && err.message ? err.message : String(err)),
    });
  }
}
