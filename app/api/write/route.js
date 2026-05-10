import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Why a proxy: Google Apps Script Web Apps don't return CORS headers, so
// the browser can't post to them directly from /api/sheet/write would be
// just as good — we keep the user's secret on the server side, validate
// the payload, and surface clearer errors than Apps Script does.
export async function POST(request) {
  try {
    const body = await request.json();
    const { webhookUrl, secret, sheetGid, rowIndex, column, value } = body;

    if (!webhookUrl || !secret) {
      return NextResponse.json({ ok: false, error: 'Missing webhookUrl or secret' }, { status: 400 });
    }
    if (!Number.isFinite(Number(rowIndex)) || Number(rowIndex) < 0) {
      return NextResponse.json({ ok: false, error: 'Invalid rowIndex' }, { status: 400 });
    }
    if (typeof column !== 'string' || !column) {
      return NextResponse.json({ ok: false, error: 'Missing column' }, { status: 400 });
    }

    // Apps Script web app URLs look like
    // https://script.google.com/macros/s/AKfycb.../exec
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/.test(webhookUrl)) {
      return NextResponse.json({
        ok: false,
        error: 'webhookUrl does not look like an Apps Script web app URL',
      }, { status: 400 });
    }

    const upstream = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret,
        action: 'update',
        sheetGid: Number(sheetGid) || 0,
        rowIndex: Number(rowIndex),
        column,
        value,
      }),
      redirect: 'follow',
    });

    const text = await upstream.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      // Apps Script sometimes returns an HTML error page instead of JSON
      // (e.g. when the deployment URL is wrong, or the script crashed).
      return NextResponse.json({
        ok: false,
        error: 'Webhook returned non-JSON response. Check the deployment URL and that the Apps Script is correctly deployed as a Web app with "Anyone" access.',
        upstream: text.slice(0, 500),
      }, { status: 502 });
    }

    if (!payload.ok) {
      return NextResponse.json(payload, { status: 400 });
    }
    return NextResponse.json(payload);
  } catch (e) {
    return NextResponse.json({ ok: false, error: `Server error: ${e.message}` }, { status: 500 });
  }
}
