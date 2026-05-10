'use client';

import { useEffect, useState, useCallback } from 'react';

const STORAGE_PREFIX = 'sheetdash:webhook:';

/**
 * Stores webhook settings keyed by sheetId so each spreadsheet remembers
 * its own webhook config. Anonymous, fully client-side.
 */
export function useWebhookConfig(sheetId) {
  const key = sheetId ? STORAGE_PREFIX + sheetId : null;
  const [config, setConfig] = useState({ webhookUrl: '', secret: '' });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!key) { setLoaded(true); return; }
    try {
      const raw = localStorage.getItem(key);
      if (raw) setConfig(JSON.parse(raw));
    } catch { /* ignore */ }
    setLoaded(true);
  }, [key]);

  const save = useCallback((next) => {
    setConfig(next);
    if (key) {
      try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ }
    }
  }, [key]);

  const clear = useCallback(() => {
    setConfig({ webhookUrl: '', secret: '' });
    if (key) {
      try { localStorage.removeItem(key); } catch { /* ignore */ }
    }
  }, [key]);

  const isConfigured = !!(config.webhookUrl && config.secret);

  return { config, save, clear, isConfigured, loaded };
}
