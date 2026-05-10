'use client';

import { useState, useCallback, useEffect } from 'react';
import { Widget } from '../components/Widget';
import { WebhookSetupModal } from '../components/WebhookSetupModal';
import { useWebhookConfig } from '../lib/useWebhookConfig.mjs';

const DEMO_URL = 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0';

export default function Home() {
  const [url, setUrl] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [showSetup, setShowSetup] = useState(false);

  const sheetId = data?.sheetId || null;
  const { config, save: saveConfig, clear: clearConfig, isConfigured } = useWebhookConfig(sheetId);

  const fetchSheet = useCallback(async (sheetUrl) => {
    setLoading(true);
    setError(null);
    try {
      const normalized = sheetUrl.replace(/#gid=(\d+)/, (_, gid) =>
        sheetUrl.includes('?') ? `&gid=${gid}` : `?gid=${gid}`
      );
      const res = await fetch(`/api/sheet?url=${encodeURIComponent(normalized)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load sheet');
      setData(json);
    } catch (e) {
      setError(e.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const onSaved = useCallback(() => {
    setTimeout(() => { if (url) fetchSheet(url); }, 1500);
  }, [url, fetchSheet]);

  useEffect(() => { if (!data) setEditing(false); }, [data]);

  return (
    <main className="min-h-screen">
      <header className="border-b hairline bg-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 bg-ink-900 rounded-md flex items-center justify-center">
              <span className="text-accent-soft font-display text-sm leading-none">·</span>
            </div>
            <span className="font-display text-lg">Sheet Dash</span>
            <span className="text-xs text-ink-400 font-mono uppercase tracking-wider hidden sm:inline">
              {editing ? 'editing' : 'phase 1.5'}
            </span>
          </div>
          <a
            className="text-xs text-ink-600 hover:text-accent transition-colors"
            href="https://github.com/billhall/sheet-dash"
            target="_blank" rel="noopener noreferrer"
          >github →</a>
        </div>
      </header>

      {!data && (
        <section className="grid-bg border-b hairline">
          <div className="max-w-3xl mx-auto px-6 py-20 text-center">
            <h1 className="font-display text-5xl sm:text-6xl text-ink-900 leading-[0.95] mb-5">
              Paste a sheet,<br />
              <span className="italic text-accent">get a dashboard.</span>
            </h1>
            <p className="text-ink-600 max-w-lg mx-auto mb-10 text-balance">
              Schema is inferred. Charts are proposed. The page renders. No setup, no config, no clicking through a builder.
            </p>

            <form
              onSubmit={(e) => { e.preventDefault(); fetchSheet(url); }}
              className="surface flex items-center gap-2 p-2 max-w-xl mx-auto"
            >
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="flex-1 bg-transparent px-3 py-2 text-sm font-mono text-ink-900 placeholder:text-ink-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !url}
                className="bg-ink-900 hover:bg-accent disabled:opacity-50 transition-colors text-white text-sm px-4 py-2 rounded-md font-medium"
              >
                {loading ? 'Reading…' : 'Generate'}
              </button>
            </form>

            <button
              onClick={() => { setUrl(DEMO_URL); fetchSheet(DEMO_URL); }}
              className="mt-4 text-xs text-ink-400 hover:text-accent transition-colors underline underline-offset-4 decoration-ink-200"
            >or try the Google sample sheet</button>

            {error && (
              <div className="mt-6 max-w-xl mx-auto surface border-red-200 bg-red-50 p-3 text-sm text-red-800 text-left">
                {error}
              </div>
            )}

            <div className="mt-16 grid grid-cols-3 gap-6 text-left max-w-2xl mx-auto">
              {[
                ['01', 'Public sheet', 'Anyone-with-the-link or published-to-web. No OAuth needed.'],
                ['02', 'Inferred', 'Types detected per column. Stats computed. Layout proposed.'],
                ['03', 'Editable', 'Optional inline editing via a one-time Apps Script setup.'],
              ].map(([n, h, b]) => (
                <div key={n}>
                  <div className="font-mono text-xs text-accent mb-1">{n}</div>
                  <div className="font-display text-base mb-1">{h}</div>
                  <div className="text-xs text-ink-600 leading-relaxed">{b}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {data && (
        <section className="max-w-7xl mx-auto px-6 py-10">
          <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
            <div>
              <h2 className="font-display text-2xl text-ink-900">Your dashboard</h2>
              <div className="text-xs text-ink-400 font-mono mt-1">
                {data.schema.rowCount.toLocaleString()} rows · {data.schema.columns.length} columns ·
                {' '}{data.layout.proposals.length} widgets · fetched {new Date(data.fetchedAt).toLocaleTimeString()}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {isConfigured ? (
                <button
                  onClick={() => setEditing(e => !e)}
                  className={`text-xs border hairline px-3 py-1.5 rounded-md transition-colors ${
                    editing
                      ? 'bg-accent text-white border-accent hover:bg-accent/90'
                      : 'text-ink-600 hover:text-accent'
                  }`}
                >{editing ? '✓ Editing' : '✎ Edit mode'}</button>
              ) : (
                <button
                  onClick={() => setShowSetup(true)}
                  className="text-xs text-ink-600 hover:text-accent border hairline px-3 py-1.5 rounded-md transition-colors"
                >✎ Enable editing</button>
              )}
              {isConfigured && (
                <button
                  onClick={() => setShowSetup(true)}
                  className="text-xs text-ink-400 hover:text-ink-900 px-2 py-1.5"
                  title="Webhook settings"
                >⚙</button>
              )}
              <button
                onClick={() => fetchSheet(url)}
                className="text-xs text-ink-600 hover:text-accent border hairline px-3 py-1.5 rounded-md transition-colors"
              >↻ Refresh</button>
              <button
                onClick={() => { setData(null); setUrl(''); }}
                className="text-xs text-ink-600 hover:text-accent border hairline px-3 py-1.5 rounded-md transition-colors"
              >← New sheet</button>
            </div>
          </div>

          {editing && (
            <div className="mb-4 surface bg-amber-50 border-amber-200 px-4 py-2.5 text-xs text-amber-900">
              <strong>Editing on.</strong> Click any cell in the data table to edit. Changes save to your sheet immediately.
            </div>
          )}

          <div className="grid grid-cols-12 gap-4">
            {data.layout.proposals.map((p, i) => (
              <Widget
                key={i}
                proposal={p}
                rows={data.rows}
                schema={data.schema}
                editing={editing}
                webhookConfig={config}
                sheetGid={data.gid}
                onSaved={onSaved}
              />
            ))}
          </div>

          <details className="mt-10 surface p-5">
            <summary className="cursor-pointer text-xs uppercase tracking-[0.14em] text-ink-400 font-medium">
              Inferred schema
            </summary>
            <table className="w-full mt-4 text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-ink-400 border-b hairline">
                  <th className="text-left py-2 font-medium">Column</th>
                  <th className="text-left py-2 font-medium">Type</th>
                  <th className="text-left py-2 font-medium">Non-null</th>
                  <th className="text-left py-2 font-medium">Cardinality</th>
                  <th className="text-left py-2 font-medium">Sample</th>
                </tr>
              </thead>
              <tbody>
                {data.schema.columns.map((c) => (
                  <tr key={c.header} className="border-b hairline last:border-0">
                    <td className="py-2 font-mono text-xs">{c.header}</td>
                    <td className="py-2"><span className="bg-ink-100 px-2 py-0.5 rounded-full text-xs font-mono">{c.type}</span></td>
                    <td className="py-2 font-mono text-xs text-ink-600">{c.sampleCount}</td>
                    <td className="py-2 font-mono text-xs text-ink-600">{c.cardinality ?? '—'}</td>
                    <td className="py-2 font-mono text-xs text-ink-400 truncate max-w-[200px]">
                      {c.values ? c.values.slice(0, 3).join(', ') :
                       c.min !== undefined ? `${c.min} – ${c.max}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>
      )}

      <footer className="border-t hairline mt-20">
        <div className="max-w-7xl mx-auto px-6 py-8 text-xs text-ink-400 font-mono flex justify-between">
          <span>sheet-dash · phase 1.5</span>
          <span>faith · code · purpose</span>
        </div>
      </footer>

      <WebhookSetupModal
        open={showSetup}
        onClose={() => setShowSetup(false)}
        config={config}
        onSave={saveConfig}
        onClear={clearConfig}
      />
    </main>
  );
}
