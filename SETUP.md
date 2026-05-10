# Sheet Dash — Setup Guide

This guide walks you through using Sheet Dash from start to finish: getting a dashboard, then optionally enabling editing.

If you're a developer looking for repo-level docs, see [`README.md`](./README.md). If you're stuck on the Apps Script step specifically, [`apps-script/README.md`](./apps-script/README.md) goes into more detail.

---

## Part 1 — Get a dashboard from your sheet (1 minute)

### Step 1. Make your sheet readable

Sheet Dash reads your sheet via Google's public CSV export. That means the sheet has to be **shared with anyone-who-has-the-link**, or **published to the web**. There's no way around this in Phase 1 — private sheets need OAuth, which is coming in Phase 2.

In your sheet:

1. Click **Share** (top-right)
2. Under "General access", change **Restricted** to **Anyone with the link**
3. Set the role to **Viewer**
4. Click **Done**

> Don't want to make your sheet public? Make a copy with `File → Make a copy` and share only that copy. Or wait for Phase 2 if private-sheet support is a hard requirement for you.

### Step 2. Copy the URL

From your sheet, copy the URL in your browser's address bar. It looks like:

```
https://docs.google.com/spreadsheets/d/1AbCd.../edit#gid=0
```

If your data is on a different tab, click that tab first so the `gid` in the URL points to the right place.

### Step 3. Paste it into Sheet Dash

Open the Sheet Dash app, paste your URL into the input, and click **Generate**.

You should see a dashboard within a couple seconds — KPIs at the top, charts in the middle, your data in a table at the bottom.

### What if the dashboard looks wrong?

Open the **"Inferred schema"** expander at the bottom of the dashboard. This shows what type Sheet Dash thinks each column is. If something looks off:

- A column you expect to be a number is showing as `text` → check that there isn't a stray non-numeric value somewhere in the column (TBD, N/A, "—", etc.)
- A column showing as `category` should be free text → it has fewer than 12 unique values which Sheet Dash assumes is a category. If you have more variety in your data this will resolve as the data grows.
- ID/ZIP columns showing as `identifier` instead of `number` → that's intentional. Sheet Dash recognizes ID-like columns and doesn't try to sum them in KPIs.

If you have a sheet that's producing surprising results, the schema view is the best way to figure out what's confusing the engine.

---

## Part 2 — Enable inline editing (3 minutes, optional)

This part lets you click cells in Sheet Dash's data table and edit them — changes save directly back to your Google Sheet.

It's set up once per sheet. After that, editing just works.

### How it works (the short version)

You'll paste a small script into your sheet's "Apps Script" panel. That script becomes a tiny web service that runs inside *your* Google account. Sheet Dash sends edits to that service, the service writes to your sheet. The script is yours; we never see your data and never see the secret password you set.

### Step-by-step

**1. In Sheet Dash, click "Enable editing"**

A modal opens with the script and the steps. The script is also reproduced in this repo at `apps-script/sheet-dash-webhook.gs` if you want to read it before pasting.

**2. Click "show" to reveal the script, then "Copy script to clipboard"**

You'll paste this into your sheet in a moment.

**3. Open your sheet → Extensions → Apps Script**

A new tab opens with a code editor.

**4. Delete whatever is there, paste the script**

The default file is named `Code.gs`. Replace its contents entirely.

**5. Edit the SHARED_SECRET line**

Near the top of the script:

```js
const SHARED_SECRET = "change-me";
```

Change `"change-me"` to your own random string. Something like `"plumber-leads-key-9z2k"` is fine — anything you'll remember to type into Sheet Dash. It doesn't need to be cryptographically random; it just stops random people on the internet from writing to your sheet if they happen to find your webhook URL.

**6. Save the script (Ctrl+S, or Cmd+S on Mac)**

Wait for the "Saved" confirmation.

**7. Deploy as a Web App**

This is the step that trips most people up. Read carefully.

- Click **Deploy** (top-right) → **New deployment**
- Click the **gear icon** next to "Select type" → choose **Web app**
- Fill in:
  - **Description:** anything (e.g. "Sheet Dash editing")
  - **Execute as:** **Me (your@email.com)**
  - **Who has access:** **Anyone** ⚠️
- Click **Deploy**

> ⚠️ **The "Who has access" dropdown has THREE options:**
>
> - "Only myself"
> - "Anyone with Google account"
> - **"Anyone"** ← this is the one you want
>
> "Anyone with Google account" *sounds* permissive, but it actually requires the caller to be a logged-in Google user — which Sheet Dash isn't. It will fail with "Access Denied". Make sure you select **plain "Anyone"**.

**8. Authorize the script**

Google will show a permissions dialog. Two things to know:

- It asks for permission to read and write *your* spreadsheets only. The script doesn't do anything else.
- You'll see a scary "Google hasn't verified this app" warning. **This is normal for personal scripts.** Click **Advanced** → **Go to (your project name) (unsafe)** → **Allow**.

Apps Script is just running your own JavaScript inside your own account; the warning is for scripts being distributed at scale, not personal ones you wrote yourself.

**9. Copy the Web app URL**

After deployment, you'll see a screen with a "Web app URL" that looks like:

```
https://script.google.com/macros/s/AKfycb...long-string.../exec
```

Click the copy icon next to it.

**10. Verify it's alive (recommended)**

Open a new browser tab and paste this URL, replacing the parts in caps:

```
https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec?secret=YOUR_SHARED_SECRET
```

You should see clean JSON listing your spreadsheet name, tabs, and headers. If you see anything else, the [`apps-script/README.md`](./apps-script/README.md) troubleshooting section will help.

**11. Back in Sheet Dash, paste the URL and your secret**

In the modal: paste the Web app URL into the "Web app URL" field and your secret into "Shared secret". Click **Save & enable**.

**12. Click "Edit mode"**

The "Enable editing" button has changed to "✎ Edit mode". Click it. An amber banner appears at the top of your dashboard.

Click any cell in the data table at the bottom. Type a new value, press Enter. The cell flashes amber while saving, then green when done. The dashboard re-fetches automatically a couple seconds later.

If a save fails, the cell turns red and hovering shows the error.

---

## Common problems

### "Got HTML instead of CSV"

Your sheet isn't actually shared. Check Step 1 — it needs to be **Anyone with the link**, not just the people in your organization.

### KPIs don't update right after editing

Google's CSV export has a cache that takes 30-60 seconds to refresh. The cell you edited shows the new value immediately, but the KPIs at the top might lag behind for a minute. Click the **↻ Refresh** button manually if you need them current.

This is a Google-side limitation. It goes away in Phase 2 when reads switch to the Sheets API.

### "Column not found"

Open the diagnostic URL (Part 2 step 10). The response will show what column headers your script actually sees. Common causes:

- A leading empty row above your headers — Sheet Dash and the Apps Script both detect and skip these, but only up to 8 leading rows. If you have more than 8, move them.
- A trailing space in the header cell — the tolerant matching handles trim+lowercase, so this is rarely the cause now, but worth checking.
- You're editing a different tab than you think — the diagnostic shows the gid of each tab.

### "Access Denied" on the diagnostic URL

The deployment is set to "Only myself" or "Anyone with Google account". Apps Script editor → Deploy → Manage deployments → pencil icon → change "Who has access" to **Anyone** → Deploy.

### "Unauthorized" on the diagnostic URL

The `?secret=` value in your URL doesn't match the `SHARED_SECRET` in the script. Check both for typos and extra whitespace.

### "ReferenceError" in the script

The script wasn't pasted completely, or wasn't saved before deploying. Re-paste the whole file from `apps-script/sheet-dash-webhook.gs`, save, then redeploy as a **new version** (Deploy → Manage deployments → pencil → Version: New version → Deploy).

### Updates to the script don't take effect

You saved but didn't redeploy. Apps Script web apps run the *deployed* code, not the latest saved code. Always: Deploy → Manage deployments → pencil → Version: **New version** → Deploy.

---

## Privacy & security notes

- Sheet Dash itself stores nothing. Each session is anonymous.
- Your webhook URL and shared secret live in your browser's localStorage, keyed to your sheet's ID. Closing the tab keeps them; clearing browser data removes them.
- The dashboard server proxies write requests to your Apps Script (because of CORS), but doesn't log them or store the secret beyond the duration of each request.
- The Apps Script runs entirely in your Google account. Sheet Dash never gets a token or login for your sheet.
- The shared secret protects your webhook URL from being exploited if someone discovers it (e.g. from your browser history). Keep it private.
