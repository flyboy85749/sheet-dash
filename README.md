# Sheet Dash — Phase 1.5

Paste a Google Sheet URL → get a dashboard. Optionally enable inline editing via a small Apps Script in your own sheet.

## Run locally

```bash
npm install
npm run dev   # http://localhost:3000
npm test      # run inference engine tests (28 currently)
```

## Phase 1.5 — what's new

- **Inline cell editing** in the data table, with type-aware inputs (dropdowns for categories, checkboxes for booleans, date pickers for dates, number fields for measurements)
- **Apps Script webhook** for write-back. The user pastes a small script into their own sheet, deploys it as a Web App, and pastes the URL into the dashboard. Their data never leaves their Google account.
- **Per-sheet webhook config** stored in localStorage, keyed by sheet ID
- **Optimistic save UI**: cells flash amber while saving, green on success, red on error. Dashboard re-fetches ~1.5s after each save.

## How editing works

Sheet Dash reads via the public CSV export (no auth) but writes through the user's own Apps Script. This means:

- No OAuth, no Google Cloud project
- No tokens or credentials touch the Sheet Dash server
- Each user controls their own write endpoint
- The shared secret stays in the user's browser + their script

The write proxy at `/api/write` exists only to bypass CORS — Apps Script Web Apps don't return CORS headers, so we forward the request server-side and pass through the response.

## Setup for end users

1. Open the sheet → Extensions → Apps Script
2. Paste `apps-script/sheet-dash-webhook.gs`, edit the `SHARED_SECRET` line
3. Deploy → New deployment → Web app → access "Anyone" → Deploy
4. Authorize when Google prompts (may need "Advanced → unsafe → allow" for personal scripts)
5. Copy the Web app URL, paste into Sheet Dash along with the secret

The "Enable editing" modal in the dashboard includes a copy of the script and the steps inline.

## Architecture

| Concern | Where |
|---|---|
| Sheet URL → CSV export URL | `lib/sheetUrl.mjs` |
| CSV → schema → widget proposals | `lib/inferSchema.mjs`, `lib/proposeLayout.mjs` |
| Row-level data shaping for widgets | `lib/shapeData.mjs` |
| Read endpoint | `app/api/sheet/route.js` |
| Write proxy | `app/api/write/route.js` |
| Apps Script template | `apps-script/sheet-dash-webhook.gs` |
| Webhook config (per-sheet, browser-local) | `lib/useWebhookConfig.mjs` |
| Editable table | `components/EditableTable.jsx` |
| All other widgets | `components/Widget.jsx` |
| Setup modal | `components/WebhookSetupModal.jsx` |

## What Phase 2 adds

- Postgres on Hostinger for saved dashboards
- OAuth for private sheets (read + write)
- Scheduled refresh (n8n webhook trigger)
- Add/delete row support
- Column ordering, hiding, custom titles

## What Phase 3 adds

- Drag-drop builder via `react-grid-layout`
- Widget binding panel (remap columns → widgets)
- Theme picker
- Persisted layouts per user
