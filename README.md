# Sheet Dash

Paste a Google Sheet URL → get a dashboard. Optionally enable inline editing through a small Apps Script the user pastes into their own sheet.

**Status:** Phase 1.5 — auto-generated dashboards with inline cell editing. No user accounts, no OAuth, no persistence yet.

```
┌─────────────────┐     ┌──────────────┐     ┌─────────────────┐
│  Google Sheet   │ ──> │  Sheet Dash  │ ──> │   Dashboard     │
│  (public CSV)   │     │  (this app)  │     │   (auto-built)  │
└─────────────────┘     └──────────────┘     └─────────────────┘
        ▲                                            │
        │                                            │ edits
        │      ┌─────────────────────┐              │
        └──────│  Apps Script in     │ <────────────┘
               │  user's own sheet   │   (via /api/write proxy)
               └─────────────────────┘
```

For end users (how to use the deployed app), see [`SETUP.md`](./SETUP.md).
For the Apps Script setup, see [`apps-script/README.md`](./apps-script/README.md).

---

## Quick start

```bash
git clone <your-repo>
cd sheet-dash
npm install
npm run dev    # http://localhost:3000
npm test       # 28 schema-inference tests
```

That's the whole setup. No env vars, no DB, no third-party services to configure.

## What it does

**Read side (always works, anonymous):**

1. User pastes a Google Sheet URL (must be shared "Anyone with the link" or published to web)
2. Server fetches the sheet's CSV export
3. Inference engine classifies each column: `date`, `currency`, `percent`, `number`, `boolean`, `email`, `url`, `image`, `phone`, `category`, `identifier`, `text`, etc.
4. Layout proposer ranks widget candidates (KPIs, time-series, bars, donuts, top-N lists, table)
5. Top widgets render in a 12-column grid

**Write side (optional, requires one-time per-sheet setup):**

1. User pastes the contents of `apps-script/sheet-dash-webhook.gs` into their sheet's Apps Script
2. They deploy it as a Web App with "Anyone" access
3. They paste the resulting URL + a shared secret into Sheet Dash's settings (browser-local, never sent to our server)
4. Cell edits in the dashboard's data table POST through `/api/write` (a CORS proxy) to the user's webhook, which writes to their sheet

The dashboard never has direct write access to anyone's sheet. Each user's edits flow through their own Apps Script running in their own Google account.

## Architecture

```
sheet-dash/
├── app/
│   ├── api/
│   │   ├── sheet/route.js       # GET: fetch sheet, parse, infer, propose
│   │   └── write/route.js       # POST: proxy edits to user's Apps Script
│   ├── layout.js
│   ├── page.js                  # main UI: input → dashboard
│   └── globals.css
├── components/
│   ├── Widget.jsx               # all renderers: KPI, charts, table, etc.
│   ├── EditableTable.jsx        # type-aware inline editing
│   └── WebhookSetupModal.jsx    # in-app Apps Script setup wizard
├── lib/
│   ├── inferSchema.mjs          # column type detection
│   ├── proposeLayout.mjs        # schema → ranked widget proposals
│   ├── shapeData.mjs            # rows + proposal → widget-ready data
│   ├── sheetUrl.mjs             # parses Sheets URLs (id, gid extraction)
│   ├── useWebhookConfig.mjs     # browser-local webhook config
│   ├── inferSchema.test.mjs     # 28 inference tests
│   ├── e2e.mjs                  # sales-data e2e walkthrough
│   └── e2e-screenshot.mjs       # lookup-table e2e walkthrough
└── apps-script/
    ├── sheet-dash-webhook.gs    # the script users paste into their sheet
    └── README.md                # detailed setup walkthrough
```

### Inference engine highlights

The engine in `lib/inferSchema.mjs` handles real-world messy data:

- **Identifier detection** — columns named `id`, `zip`, `sku`, `account_no` etc. are typed `identifier` and never aggregated. Numeric columns of all-unique large integers are also flagged unless the header looks like a measurement (`qty`, `units`, `price`, etc.).
- **Sparse-number detection** — columns >80% zero values are typed `sparse-number` and excluded from KPIs.
- **Boolean tightening** — pure 0/1 columns are not flagged as boolean unless at least one row has a word-form value (`true`, `false`, `yes`, `no`).
- **Density tracking** — every column carries the fraction of rows it's populated in. Mostly-empty date columns won't propose time-series charts.
- **Header-row detection** (in the API route's `trimToHeaderRow`) — sheets with title banners or blank leading rows are handled transparently. The Apps Script does the same detection on the write side so reads and writes stay aligned.

### Layout proposer highlights

`lib/proposeLayout.mjs`:

- Real numeric columns → KPI cards (sum, with currency formatting)
- Falls back to **count-based KPIs** ("Total records", "Unique Status") when there are no real measurements — this is what makes lookup-table sheets render nicely instead of summing IDs
- Date + numerics → multi-series time-series chart
- Date alone → records-per-day count timeline
- Categories → distribution donuts (skipped when cardinality is 1)
- Text columns → top-N proportional bar lists
- Image URL columns → card grid
- Always includes a data table at the bottom (the only place the editing happens)

## Testing

```bash
npm test                          # the unit test suite
node lib/e2e.mjs                  # walks a sales-data scenario
node lib/e2e-screenshot.mjs       # walks a lookup-table scenario
```

When debugging schema inference on a real sheet, the dashboard's "Inferred schema" expander at the bottom of the page is the fastest diagnostic — it shows the type, density, cardinality, and sample for each column.

## Deploying

Vercel is the path of least resistance:

```bash
vercel --prod
```

No env vars are required for Phase 1.5. The user's webhook URL and secret live in their browser's localStorage; the Sheet Dash server never sees them after they're forwarded to the upstream Apps Script.

For Hostinger/self-hosted Node, build and serve with:

```bash
npm run build
npm start
```

## Etsy template variant

For a downloadable, deploy-your-own version of this same code, see the planned `etsy-template/` branch. The two differences from the SaaS version:

- Sheet URL hardcoded in `config.json` instead of pasted at runtime
- Optional theme tokens in `theme.config.json`

## Roadmap

**Phase 2** — auth, persistence, OAuth for private sheets:
- NextAuth + Postgres (self-hosted on Hostinger)
- Google OAuth scope for `spreadsheets.readonly` (and optionally `spreadsheets` for write)
- Saved dashboards keyed to a user
- Scheduled refresh via n8n webhook trigger
- Add/delete row support in the editor

**Phase 3** — drag-drop builder:
- `react-grid-layout` for canvas
- Widget binding panel (remap any column to any widget)
- Theme picker
- Persisted layouts per dashboard

## License

(your choice — MIT is the standard for permissive open source)
