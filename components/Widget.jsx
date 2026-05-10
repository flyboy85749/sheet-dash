'use client';

import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';
import {
  shapeKPI, shapeCountKPI, shapeTimeSeries, shapeTimeSeriesCount,
  shapeBar, shapeDonut, shapeTopN, shapeBooleanStat,
  shapeCardGrid, shapeTable,
} from '../lib/shapeData.mjs';
import { EditableTable } from './EditableTable';

const PALETTE = ['#c2410c', '#1c1917', '#a16207', '#0f766e', '#7c3aed', '#be123c'];

function formatValue(v, format, symbol) {
  if (v == null || isNaN(v)) return '—';
  if (format === 'currency') {
    const sym = symbol || '$';
    return sym + v.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
  if (format === 'percent') return v.toFixed(1) + '%';
  return v.toLocaleString();
}

function WidgetFrame({ title, children, span = 1 }) {
  const colSpan = { 1: 'lg:col-span-3', 2: 'lg:col-span-6', 3: 'lg:col-span-9', 4: 'lg:col-span-12' }[span] || 'lg:col-span-3';
  return (
    <div className={`surface p-5 ${colSpan} col-span-12`}>
      <h3 className="text-xs uppercase tracking-[0.14em] text-ink-400 font-medium mb-3">{title}</h3>
      {children}
    </div>
  );
}

function KPIWidget({ rows, proposal }) {
  const { value, count } = shapeKPI(rows, proposal);
  return (
    <WidgetFrame title={proposal.title} span={1}>
      <div className="font-display text-4xl text-ink-900 leading-none">
        {formatValue(value, proposal.format, proposal.symbol)}
      </div>
      <div className="text-xs text-ink-400 mt-2">across {count.toLocaleString()} rows</div>
    </WidgetFrame>
  );
}

function TimeSeriesWidget({ rows, proposal }) {
  const data = shapeTimeSeries(rows, proposal);
  return (
    <WidgetFrame title={proposal.title} span={2}>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid stroke="#f5f4f1" vertical={false} />
            <XAxis dataKey="date" stroke="#a8a29e" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis stroke="#a8a29e" fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e7e5e0', fontSize: 12 }} />
            {proposal.yColumns.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
            {proposal.yColumns.map((col, i) => (
              <Line key={col} type="monotone" dataKey={col} stroke={PALETTE[i % PALETTE.length]} strokeWidth={2} dot={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </WidgetFrame>
  );
}

function BarWidget({ rows, proposal }) {
  const data = shapeBar(rows, proposal).slice(0, 12);
  return (
    <WidgetFrame title={proposal.title} span={2}>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid stroke="#f5f4f1" vertical={false} />
            <XAxis dataKey="name" stroke="#a8a29e" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis stroke="#a8a29e" fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e7e5e0', fontSize: 12 }} />
            <Bar dataKey="value" fill="#c2410c" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </WidgetFrame>
  );
}

function DonutWidget({ rows, proposal }) {
  const data = shapeDonut(rows, proposal);
  return (
    <WidgetFrame title={proposal.title} span={2}>
      <div className="h-64 flex">
        <ResponsiveContainer width="60%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={2}>
              {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
            </Pie>
            <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e7e5e0', fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
        <ul className="flex-1 flex flex-col justify-center gap-1.5 text-sm">
          {data.map((d, i) => (
            <li key={d.name} className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />
              <span className="text-ink-800 truncate">{d.name}</span>
              <span className="ml-auto text-ink-400 font-mono text-xs">{d.value}</span>
            </li>
          ))}
        </ul>
      </div>
    </WidgetFrame>
  );
}

function BooleanStatWidget({ rows, proposal }) {
  const { truthy, falsy, total } = shapeBooleanStat(rows, proposal);
  const pct = total > 0 ? ((truthy / total) * 100).toFixed(0) : '0';
  return (
    <WidgetFrame title={proposal.title} span={1}>
      <div className="font-display text-4xl text-ink-900 leading-none">{pct}%</div>
      <div className="text-xs text-ink-400 mt-2 font-mono">{truthy} of {total}</div>
      <div className="mt-3 h-1.5 bg-ink-100 rounded-full overflow-hidden">
        <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
    </WidgetFrame>
  );
}

function CardGridWidget({ rows, proposal }) {
  const data = shapeCardGrid(rows, proposal, 12).filter(d => d.image && String(d.image).trim());
  if (data.length === 0) {
    return (
      <WidgetFrame title={proposal.title} span={4}>
        <div className="text-sm text-ink-400 py-8 text-center">No images in this column.</div>
      </WidgetFrame>
    );
  }
  return (
    <WidgetFrame title={proposal.title} span={4}>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {data.map((d, i) => (
          <div key={i} className="aspect-square bg-ink-100 rounded-lg overflow-hidden relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={d.image} alt={d.title || ''} className="w-full h-full object-cover" loading="lazy" />
            {d.title && (
              <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent p-2 text-white text-xs truncate">
                {d.title}
              </div>
            )}
          </div>
        ))}
      </div>
    </WidgetFrame>
  );
}

function TableWidget({ rows, proposal, editing, webhookConfig, sheetGid, schema, onSaved }) {
  const { headers, rows: dataRows } = shapeTable(rows, proposal, 100);
  return (
    <WidgetFrame title={proposal.title} span={4}>
      {editing && webhookConfig?.webhookUrl ? (
        <EditableTable
          headers={headers}
          dataRows={dataRows}
          schema={schema}
          editing={editing}
          webhookConfig={webhookConfig}
          sheetGid={sheetGid}
          onSaved={onSaved}
        />
      ) : (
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
              {dataRows.map((row, i) => (
                <tr key={i} className="border-b hairline last:border-0 hover:bg-ink-50">
                  {row.map((cell, j) => (
                    <td key={j} className="px-2 py-2 text-ink-800 font-mono text-xs whitespace-nowrap">{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WidgetFrame>
  );
}

function CountKPIWidget({ rows, proposal }) {
  const { value, label } = shapeCountKPI(rows, proposal);
  return (
    <WidgetFrame title={proposal.title} span={1}>
      <div className="font-display text-4xl text-ink-900 leading-none">
        {value.toLocaleString()}
      </div>
      <div className="text-xs text-ink-400 mt-2">{label}</div>
    </WidgetFrame>
  );
}

function TimeSeriesCountWidget({ rows, proposal }) {
  const data = shapeTimeSeriesCount(rows, proposal);
  return (
    <WidgetFrame title={proposal.title} span={2}>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid stroke="#f5f4f1" vertical={false} />
            <XAxis dataKey="date" stroke="#a8a29e" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis stroke="#a8a29e" fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e7e5e0', fontSize: 12 }} />
            <Line type="monotone" dataKey="count" stroke="#c2410c" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </WidgetFrame>
  );
}

function TopNWidget({ rows, proposal }) {
  const data = shapeTopN(rows, proposal);
  const max = data[0]?.value || 1;
  return (
    <WidgetFrame title={proposal.title} span={2}>
      <ul className="space-y-2">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-3 text-sm">
            <span className="text-ink-400 font-mono text-xs w-5">{i + 1}.</span>
            <span className="flex-1 truncate text-ink-800">{d.name}</span>
            <div className="w-24 h-1.5 bg-ink-100 rounded-full overflow-hidden">
              <div className="h-full bg-accent" style={{ width: `${(d.value / max) * 100}%` }} />
            </div>
            <span className="text-ink-600 font-mono text-xs w-10 text-right">{d.value}</span>
          </li>
        ))}
      </ul>
    </WidgetFrame>
  );
}

export function Widget({ proposal, rows, editing, webhookConfig, sheetGid, schema, onSaved }) {
  switch (proposal.kind) {
    case 'kpi': return <KPIWidget proposal={proposal} rows={rows} />;
    case 'count-kpi': return <CountKPIWidget proposal={proposal} rows={rows} />;
    case 'timeseries': return <TimeSeriesWidget proposal={proposal} rows={rows} />;
    case 'timeseries-count': return <TimeSeriesCountWidget proposal={proposal} rows={rows} />;
    case 'bar': return <BarWidget proposal={proposal} rows={rows} />;
    case 'donut': return <DonutWidget proposal={proposal} rows={rows} />;
    case 'top-n': return <TopNWidget proposal={proposal} rows={rows} />;
    case 'boolean-stat': return <BooleanStatWidget proposal={proposal} rows={rows} />;
    case 'card-grid': return <CardGridWidget proposal={proposal} rows={rows} />;
    case 'table': return (
      <TableWidget
        proposal={proposal} rows={rows}
        editing={editing} webhookConfig={webhookConfig}
        sheetGid={sheetGid} schema={schema} onSaved={onSaved}
      />
    );
    default: return null;
  }
}
