'use client';

import { useState } from 'react';

export function WebhookSetupModal({ open, onClose, config, onSave, onClear }) {
  const [url, setUrl] = useState(config.webhookUrl || '');
  const [secret, setSecret] = useState(config.secret || '');
  const [showScript, setShowScript] = useState(false);

  if (!open) return null;

  const handleSave = (e) => {
    e.preventDefault();
    onSave({ webhookUrl: url.trim(), secret: secret.trim() });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/40 backdrop-blur-sm">
      <div className="surface max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-2xl">Enable editing</h2>
          <button
            onClick={onClose}
            className="text-ink-400 hover:text-ink-900 text-xl leading-none"
          >×</button>
        </div>

        <p className="text-sm text-ink-600 mb-5 leading-relaxed">
          To save edits back to your sheet, we use a small Apps Script that runs inside <em>your</em> Google account.
          Your data never leaves your control. ~3 minutes one-time setup per sheet.
        </p>

        <ol className="text-sm text-ink-800 space-y-2 mb-5 list-decimal list-inside leading-relaxed">
          <li>In your sheet: <span className="font-mono text-xs bg-ink-100 px-1.5 py-0.5 rounded">Extensions → Apps Script</span></li>
          <li>Delete the default code, paste the script (<button onClick={() => setShowScript(s => !s)} className="text-accent underline underline-offset-2">{showScript ? 'hide' : 'show'}</button>)</li>
          <li>Edit the <code className="font-mono text-xs bg-ink-100 px-1 py-0.5 rounded">SHARED_SECRET</code> line with your own random string</li>
          <li><span className="font-mono text-xs bg-ink-100 px-1.5 py-0.5 rounded">Deploy → New deployment</span> → type "Web app" → access "Anyone" → Deploy</li>
          <li>Copy the Web app URL and paste it below, along with your secret</li>
        </ol>

        {showScript && (
          <div className="mb-5">
            <button
              onClick={() => navigator.clipboard.writeText(SCRIPT_TEXT)}
              className="text-xs text-ink-600 hover:text-accent border hairline px-2 py-1 rounded mb-2"
            >Copy script to clipboard</button>
            <pre className="bg-ink-900 text-ink-50 p-4 rounded-lg text-xs overflow-x-auto max-h-64 font-mono leading-relaxed">
{SCRIPT_TEXT}
            </pre>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs uppercase tracking-[0.14em] text-ink-400 font-medium mb-1.5">
              Web app URL
            </label>
            <input
              type="url"
              value={url}
              onChange={e => setUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              className="w-full font-mono text-xs px-3 py-2 border hairline rounded-md bg-ink-50 focus:outline-none focus:border-accent"
              required
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-[0.14em] text-ink-400 font-medium mb-1.5">
              Shared secret
            </label>
            <input
              type="text"
              value={secret}
              onChange={e => setSecret(e.target.value)}
              placeholder="The string you set as SHARED_SECRET in the script"
              className="w-full font-mono text-xs px-3 py-2 border hairline rounded-md bg-ink-50 focus:outline-none focus:border-accent"
              required
            />
            <p className="text-xs text-ink-400 mt-1.5">Stored only in this browser. Never sent anywhere except your own webhook.</p>
          </div>
          <div className="flex items-center justify-between pt-2">
            {config.webhookUrl ? (
              <button
                type="button"
                onClick={() => { onClear(); onClose(); }}
                className="text-xs text-ink-600 hover:text-red-700"
              >Disconnect</button>
            ) : <div />}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="text-sm text-ink-600 hover:text-ink-900 px-4 py-2">Cancel</button>
              <button type="submit" className="bg-ink-900 hover:bg-accent transition-colors text-white text-sm px-4 py-2 rounded-md font-medium">Save & enable</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

const SCRIPT_TEXT = `const SHARED_SECRET = "change-me";

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.secret !== SHARED_SECRET) return json({ ok: false, error: "Unauthorized" });
    if (body.action !== "update") return json({ ok: false, error: "Unsupported action: " + body.action });

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheets().find(s => s.getSheetId() === Number(body.sheetGid));
    if (!sheet) return json({ ok: false, error: "Sheet not found for gid=" + body.sheetGid });

    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    const colIndex = headers.indexOf(body.column);
    if (colIndex === -1) return json({ ok: false, error: "Column not found: " + body.column });

    const sheetRow = Number(body.rowIndex) + 2;
    if (!Number.isFinite(sheetRow) || sheetRow < 2) return json({ ok: false, error: "Invalid rowIndex" });
    if (sheetRow > sheet.getLastRow()) return json({ ok: false, error: "Row out of range" });

    sheet.getRange(sheetRow, colIndex + 1).setValue(body.value);
    return json({ ok: true, written: { row: sheetRow, column: body.column, value: body.value } });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet(e) {
  if (!e.parameter || e.parameter.secret !== SHARED_SECRET) return json({ ok: false, error: "Unauthorized" });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return json({ ok: true, spreadsheet: ss.getName(), tabs: ss.getSheets().map(s => ({ name: s.getName(), gid: s.getSheetId() })) });
}

function json(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}`;
