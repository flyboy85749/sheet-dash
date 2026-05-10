/**
 * Sheet Dash — Webhook for inline cell edits
 * ─────────────────────────────────────────────────────────────────────────
 *
 * INSTALL (one-time, ~3 minutes):
 *   1. Open your Google Sheet.
 *   2. Extensions → Apps Script. A new tab opens.
 *   3. Delete whatever is in the editor and paste this entire file.
 *   4. Edit the SHARED_SECRET line below — change "change-me" to a random
 *      string. This is your password between the dashboard and your sheet.
 *      (You'll paste the same string into the dashboard.)
 *   5. Click the disk icon to save (Ctrl/Cmd+S).
 *   6. Click "Deploy" → "New deployment".
 *   7. Click the gear next to "Select type" → choose "Web app".
 *   8. Description: "Sheet Dash CRUD" (or anything).
 *      Execute as: "Me"
 *      Who has access: "Anyone"   ← this is fine; the SHARED_SECRET protects it
 *   9. Click "Deploy". Authorize when prompted (Google will warn that the
 *      script isn't verified — that's expected for personal scripts; click
 *      "Advanced" → "Go to (unsafe)" → "Allow").
 *  10. Copy the "Web app URL". Paste it into Sheet Dash along with your
 *      SHARED_SECRET.
 *
 *  Done. The dashboard can now save edits back to your sheet.
 *
 *  To update this script later: edit it, then Deploy → Manage deployments →
 *  pencil icon → Version: New version → Deploy.
 *
 * ─────────────────────────────────────────────────────────────────────────
 */

const SHARED_SECRET = "change-me";

/**
 * Handle POST requests from the dashboard.
 * Expected payload: { secret, action, sheetGid, rowIndex, column, value }
 *   - sheetGid:  numeric tab id (e.g. 0). Find in your sheet URL: gid=NNN.
 *   - rowIndex:  zero-based data row index (the dashboard sends this; row 0
 *                = first row of data, AFTER the header row).
 *   - column:    column header name as it appears in row 1.
 *   - value:     new cell value (string).
 */
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);

    if (body.secret !== SHARED_SECRET) {
      return json({ ok: false, error: "Unauthorized" }, 401);
    }

    if (body.action !== "update") {
      return json({ ok: false, error: "Unsupported action: " + body.action }, 400);
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = sheetByGid(ss, body.sheetGid);
    if (!sheet) {
      return json({ ok: false, error: "Sheet/tab not found for gid=" + body.sheetGid }, 404);
    }

    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    const colIndex = headers.indexOf(body.column);
    if (colIndex === -1) {
      return json({ ok: false, error: "Column not found: " + body.column }, 404);
    }

    // rowIndex is zero-based data row; +2 because Sheets is 1-indexed and
    // row 1 is the header.
    const sheetRow = Number(body.rowIndex) + 2;
    if (!Number.isFinite(sheetRow) || sheetRow < 2) {
      return json({ ok: false, error: "Invalid rowIndex" }, 400);
    }

    const lastRow = sheet.getLastRow();
    if (sheetRow > lastRow) {
      return json({ ok: false, error: "Row out of range" }, 400);
    }

    sheet.getRange(sheetRow, colIndex + 1).setValue(body.value);

    return json({
      ok: true,
      written: { row: sheetRow, column: body.column, value: body.value },
    });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) }, 500);
  }
}

/**
 * GET ping — useful for checking the webhook is alive without writing.
 * Browse to the web app URL with ?secret=YOUR_SECRET to get a status.
 */
function doGet(e) {
  if (!e.parameter || e.parameter.secret !== SHARED_SECRET) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return json({
    ok: true,
    spreadsheet: ss.getName(),
    tabs: ss.getSheets().map(s => ({ name: s.getName(), gid: s.getSheetId() })),
  });
}

function sheetByGid(ss, gid) {
  const wanted = Number(gid);
  return ss.getSheets().find(s => s.getSheetId() === wanted) || null;
}

function json(payload, status) {
  // Apps Script Web Apps can't actually set HTTP status codes on the response,
  // so we mirror the status into the body. The dashboard checks payload.ok.
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
