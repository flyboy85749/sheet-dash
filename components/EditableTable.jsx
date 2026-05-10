'use client';

import { useState, useRef, useEffect, useCallback } from 'react';

/**
 * Editable table widget. When `editing` is enabled and webhook config is
 * present, cells become click-to-edit with type-aware inputs and per-cell
 * save state.
 */
export function EditableTable({
  headers, dataRows, schema, editing, webhookConfig, sheetGid, onSaved,
}) {
  // Map header name → column type (from schema)
  const typeByHeader = {};
  schema?.columns?.forEach(c => { typeByHeader[c.header] = c; });

  // Per-cell state: { 'rowIdx:colIdx': 'idle'|'saving'|'saved'|'error', error?: string }
  const [cellState, setCellState] = useState({});
  const [activeCell, setActiveCell] = useState(null); // { rowIdx, colIdx }

  const setCell = useCallback((rowIdx, colIdx, status, error) => {
    const key = `${rowIdx}:${colIdx}`;
    setCellState(prev => ({ ...prev, [key]: { status, error } }));
    if (status === 'saved') {
      // Auto-clear the saved indicator after a moment
      setTimeout(() => {
        setCellState(prev => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }, 1800);
    }
  }, []);

  const saveCell = useCallback(async (rowIdx, colHeader, newValue) => {
    const colIdx = headers.indexOf(colHeader);
    setCell(rowIdx, colIdx, 'saving');
    try {
      const res = await fetch('/api/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: webhookConfig.webhookUrl,
          secret: webhookConfig.secret,
          sheetGid,
          rowIndex: rowIdx,
          column: colHeader,
          value: newValue,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setCell(rowIdx, colIdx, 'error', json.error || 'Save failed');
        return false;
      }
      setCell(rowIdx, colIdx, 'saved');
      onSaved?.();
      return true;
    } catch (e) {
      setCell(rowIdx, colIdx, 'error', e.message);
      return false;
    }
  }, [headers, webhookConfig, sheetGid, setCell, onSaved]);

  return (
    <div className="overflow-x-auto -mx-2">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-wider text-ink-400 border-b hairline">
            {headers.map((h, i) => (
              <th key={i} className="text-left px-2 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dataRows.map((row, rowIdx) => (
            <tr key={rowIdx} className="border-b hairline last:border-0 hover:bg-ink-50">
              {row.map((cell, colIdx) => {
                const colHeader = headers[colIdx];
                const colInfo = typeByHeader[colHeader];
                const stateKey = `${rowIdx}:${colIdx}`;
                const state = cellState[stateKey];
                const isActive = activeCell &&
                  activeCell.rowIdx === rowIdx && activeCell.colIdx === colIdx;

                return (
                  <td key={colIdx} className="px-2 py-1 text-ink-800 font-mono text-xs whitespace-nowrap relative">
                    {isActive && editing ? (
                      <CellEditor
                        value={cell}
                        column={colInfo}
                        onCommit={async (newVal) => {
                          setActiveCell(null);
                          if (String(newVal) !== String(cell)) {
                            await saveCell(rowIdx, colHeader, newVal);
                          }
                        }}
                        onCancel={() => setActiveCell(null)}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => editing && setActiveCell({ rowIdx, colIdx })}
                        className={`text-left w-full py-1 px-1 -mx-1 rounded ${
                          editing ? 'hover:bg-accent/10 cursor-text' : 'cursor-default'
                        } ${
                          state?.status === 'saving' ? 'bg-amber-50' :
                          state?.status === 'saved'  ? 'bg-emerald-50' :
                          state?.status === 'error'  ? 'bg-red-50' : ''
                        }`}
                        title={state?.error || ''}
                        disabled={!editing}
                      >
                        {String(cell ?? '')}
                        {state?.status === 'saving' && <span className="ml-1.5 text-amber-600">…</span>}
                        {state?.status === 'saved'  && <span className="ml-1.5 text-emerald-600">✓</span>}
                        {state?.status === 'error'  && <span className="ml-1.5 text-red-600">!</span>}
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Type-aware editor. Renders the right input based on the column's inferred type.
 * Commits on Enter / blur, cancels on Escape.
 */
function CellEditor({ value, column, onCommit, onCancel }) {
  const [draft, setDraft] = useState(String(value ?? ''));
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    if (inputRef.current?.select) inputRef.current.select();
  }, []);

  const commit = () => onCommit(draft);
  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
  };

  // Category → dropdown
  if (column?.type === 'category' && column.values) {
    return (
      <select
        ref={inputRef}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={handleKey}
        onBlur={commit}
        className="font-mono text-xs px-1 py-0.5 border border-accent rounded bg-white w-full"
      >
        {!column.values.includes(draft) && <option value={draft}>{draft}</option>}
        {column.values.map(v => <option key={v} value={v}>{v}</option>)}
      </select>
    );
  }

  // Boolean → checkbox
  if (column?.type === 'boolean') {
    const isTrue = ['true', 'yes', 'y', '1', 'on'].includes(draft.toLowerCase());
    return (
      <input
        ref={inputRef}
        type="checkbox"
        checked={isTrue}
        onChange={e => onCommit(e.target.checked ? 'TRUE' : 'FALSE')}
        className="accent-accent"
      />
    );
  }

  // Date → date input
  if (column?.type === 'date') {
    return (
      <input
        ref={inputRef}
        type="date"
        value={normalizeForDateInput(draft)}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={handleKey}
        onBlur={commit}
        className="font-mono text-xs px-1 py-0.5 border border-accent rounded bg-white"
      />
    );
  }

  // Numeric types → number input
  if (column?.type === 'number' || column?.type === 'currency' ||
      column?.type === 'percent' || column?.type === 'identifier') {
    return (
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={handleKey}
        onBlur={commit}
        className="font-mono text-xs px-1 py-0.5 border border-accent rounded bg-white w-full"
      />
    );
  }

  // Text and everything else → text input
  return (
    <input
      ref={inputRef}
      type="text"
      value={draft}
      onChange={e => setDraft(e.target.value)}
      onKeyDown={handleKey}
      onBlur={commit}
      className="font-mono text-xs px-1 py-0.5 border border-accent rounded bg-white w-full"
    />
  );
}

function normalizeForDateInput(v) {
  // <input type="date"> needs YYYY-MM-DD. Try to parse loosely.
  if (!v) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const d = new Date(v);
  if (isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}
