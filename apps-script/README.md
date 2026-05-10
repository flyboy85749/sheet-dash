# Apps Script — Detailed Setup & Troubleshooting

This walks through deploying `sheet-dash-webhook.gs` and diagnosing the failure modes that come up. If you've never touched Apps Script before, start here.

For the high-level walkthrough, see [`../SETUP.md`](../SETUP.md). This document is the deeper reference for debugging.

---

## What this script does

It exposes one endpoint, `doPost`, that accepts requests like:

```json
{
  "secret": "your-shared-secret",
  "action": "update",
  "sheetGid": 1112817205,
  "rowIndex": 4,
  "column": "Status",
  "value": "Closed"
}
```

…and writes the value to the right cell of your spreadsheet. It also exposes `doGet` as a diagnostic endpoint so you can verify everything is wired up correctly without having to test through Sheet Dash.

The script never reads any sheet other than the one it's bound to. It can't be used to access other Google services. It's about 130 lines including comments — read it before pasting.

---

## Setup, expanded

### 1. Open the script editor

In your sheet: **Extensions → Apps Script**. A new browser tab opens with a code editor, an empty file called `Code.gs`, and a sidebar.

If you've never used Apps Script before, this is just a JavaScript editor that runs your code inside your Google account. It has access to whatever the script asks for at deploy time.

### 2. Paste the script

Delete everything in `Code.gs`, then paste the entire contents of `sheet-dash-webhook.gs`.

### 3. Edit the secret

Line 1:

```js
const SHARED_SECRET = "change-me";
```

Change `"change-me"` to your own string. Recommendations:

- Use only ASCII letters, numbers, and dashes (no spaces, no special characters that need URL-encoding)
- Make it ≥10 characters so it's not trivially guessable
- Examples: `tucson-plumbers-2026`, `my-domains-key-x9k2`, `bills-sheet-secret`

You'll need this exact string when configuring Sheet Dash.

### 4. Save

`Ctrl+S` (or `Cmd+S`). Wait for the toast that says "Project saved".

### 5. Deploy as a Web App

This is the deceptive step. There are TWO confusable settings.

**Click Deploy → New deployment.**

You'll see a dialog with:

- A **gear icon** at the top labeled "Select type"
- A **Configuration** section below

**Click the gear icon → Web app**

Don't pick "Library" or "API executable". Web app is what you want.

Now in Configuration:

| Field | Value |
|---|---|
| Description | anything, e.g. "Sheet Dash CRUD" |
| Execute as | **Me (your@email.com)** |
| Who has access | **Anyone** ⚠️ |

The "Who has access" dropdown is where 90% of setup failures happen. There are three options:

- **Only myself** — only you, while logged into your Google account, can call this. Will fail when Sheet Dash tries to call it.
- **Anyone with Google account** — any logged-in Google user can call this. Sounds permissive but actually means the caller has to be authenticated. Sheet Dash isn't, so this will fail with "Access Denied".
- **Anyone** — anyone, no authentication required. **This is the option you want.** The shared secret in the script is what protects you.

Click **Deploy**.

### 6. Authorize

Google now asks you to authorize the script to do what it says it'll do. The script asks for permission to read/write the active spreadsheet — that's it.

You'll see a sequence of screens:

- "Authorization required" → click **Authorize access**
- A Google account picker → pick your account
- A scary screen saying **"Google hasn't verified this app"** with **Back to safety** as the prominent button
- Click **Advanced** (small text)
- Click **Go to [your project name] (unsafe)**
- A permissions screen showing what the script will access
- Click **Allow**

The "unsafe" warning is misleading. Apps Script always shows it for personal scripts, because Google's verification process is meant for public-distribution scripts. Your own script is no more or less safe than any other code you've written for yourself. As long as you know what `sheet-dash-webhook.gs` does (and you should — read it), there's nothing unsafe about authorizing it.

### 7. Copy the URL

After authorization, the deployment screen shows a **Web app URL** that looks like:

```
https://script.google.com/macros/s/AKfycbXXXXXXXXXXX/exec
```

Click the **copy icon** next to it. This URL stays the same forever for this deployment, even if you update the script later (as long as you redeploy under the same deployment).

### 8. Verify with the diagnostic URL

Before going to Sheet Dash, open a new browser tab and paste:

```
https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec?secret=YOUR_SHARED_SECRET
```

(Substitute your actual values.)

A healthy response looks like:

```json
{
  "ok": true,
  "spreadsheet": "My Domains",
  "tabs": [
    {
      "name": "Sheet1",
      "gid": 0,
      "headerRow": 1,
      "headers": ["Domain", "Registrar", "Renewal", "Status"],
      "rowCount": 47,
      "colCount": 4
    }
  ]
}
```

If you see this, your deployment is healthy. Go configure Sheet Dash.

If you see anything else, find your case in the troubleshooting section below.

### 9. Configure Sheet Dash

In Sheet Dash, click "Enable editing" (or the gear icon ⚙ if you've already started). Paste:

- **Web app URL:** the URL from step 7
- **Shared secret:** the string from step 3 (exact match including case)

Click **Save & enable**, then click **Edit mode** at the top of the dashboard.

---

## Diagnostic flowchart

When something goes wrong, **always start with the diagnostic URL** (step 8). The shape of its response narrows down the problem instantly:

```
What does the diagnostic URL return?
│
├── Clean JSON with "ok": true
│   └── Deployment is healthy. Issue is in the dashboard side or
│       in the specific data being written. Skip to "Edit-time errors".
│
├── {"ok": false, "error": "Unauthorized"}
│   └── Secret mismatch. Check that the SHARED_SECRET in the
│       script and the ?secret= in the URL match exactly.
│       (Case-sensitive, no leading/trailing whitespace.)
│
├── HTML page saying "Access Denied"
│   └── Deployment access is wrong. See "Access Denied" below.
│
├── HTML page saying "Authorization is required"
│   └── First-run authorization wasn't completed. Open the URL
│       in a browser, click through the consent screens.
│
├── HTML page saying "Error" (with the Apps Script logo)
│   └── Script threw an exception. See "Script error pages" below.
│
└── Something else
    └── Paste the response into a debugging session and we'll
        figure it out.
```

---

## Common errors

### "Access Denied" on the diagnostic URL

The deployment's "Who has access" is set to "Only myself" or "Anyone with Google account". Both reject anonymous calls.

**Fix:**
1. Apps Script editor → **Deploy → Manage deployments**
2. Click the **pencil icon** ✏️ next to your deployment
3. Change "Who has access" to **Anyone** (not "Anyone with Google account")
4. Click **Deploy**

The URL doesn't change.

### "Unauthorized" on the diagnostic URL

The script is alive, but `?secret=...` doesn't equal `SHARED_SECRET`.

**Fix:** Open `Code.gs`, look at line 1, copy the string between the quotes, paste it after `?secret=` in your test URL. Watch for hidden whitespace if you copied through a chat window.

### "Authorization is required to perform that action"

The first-time consent flow wasn't completed.

**Fix:** Open the diagnostic URL in a fresh browser tab while signed in to the Google account that owns the sheet. Click through whatever consent screens appear. Then retry.

### "ReferenceError: json is not defined"

The script as pasted is missing the `json()` helper, or the editor is running stale code.

**Fix:** Paste the entire `sheet-dash-webhook.gs` again, making sure ALL functions are present (`json`, `detectHeaderRow`, `doPost`, `doGet`). Save. Then **redeploy as a new version**: Deploy → Manage deployments → pencil → Version: **New version** → Deploy.

### Script error pages (HTML "Error" page with Apps Script logo)

Something inside the script threw. Apps Script logs every execution.

**Fix:**
1. Apps Script editor → left sidebar → **Executions** (clock icon)
2. Click the most recent failed execution
3. Read the error message and stack trace

Common causes:
- Hand-edited the script and broke a brace/paren — re-paste from `sheet-dash-webhook.gs`
- Trying to access a tab that doesn't exist on this spreadsheet
- The sheet is genuinely empty (no rows at all)

### "Column not found: Foo"

The script can't match `Foo` against any column in the header row. The error response includes `availableHeaders` showing what the script actually sees.

Possible causes:

1. **The header row has stray whitespace.** The script does case-insensitive trim matching, so this should be rare, but if a header has invisible characters (zero-width spaces, non-breaking spaces) they won't trim normally.
2. **There's a title banner above the headers.** The script auto-detects header rows up to 8 rows deep. If you have more leading junk than that, fix it in the sheet.
3. **You're hitting the wrong tab.** Look at the `gid` in the diagnostic response and compare to the `gid` in your sheet's URL when that tab is selected.

### Edits succeed in Sheet Dash but the sheet doesn't reflect them

Almost always a different sheet/tab issue. The Sheet Dash dashboard reads from the public CSV (with whatever gid was in the URL you pasted) and writes through Apps Script with that same gid. If your `?gid=` doesn't match the tab that has your data, you'll be reading from one tab and writing to a totally different one.

**Fix:** in your sheet, click the correct tab. The URL bar updates to include the right `gid=` value. Copy that URL and re-paste into Sheet Dash.

### "Row out of range"

The dashboard sent a `rowIndex` that's beyond the last row of your sheet. Usually means stale data — the dashboard's view of the sheet is older than the sheet itself.

**Fix:** Click the **↻ Refresh** button in Sheet Dash to re-fetch.

---

## Updating the script

If you change the script and want the live web app to reflect the change:

1. Edit, save (`Ctrl+S`)
2. **Deploy → Manage deployments**
3. Pencil icon ✏️ next to your deployment
4. Version dropdown: **New version** ← required
5. Click **Deploy**

The URL stays the same. The version number on the deployment screen will increment.

If you skip the "New version" step, the live web app keeps running the OLD code. This is the single most common gotcha after the access-mode dropdown.

---

## Removing the script

If you want to revoke Sheet Dash's ability to write to your sheet:

- **Quickest:** in Sheet Dash, open the webhook settings (gear icon ⚙) and click **Disconnect**. The dashboard will forget the URL and secret.
- **More thorough:** Apps Script editor → Deploy → Manage deployments → trash icon. The web app URL stops working.
- **Most thorough:** also delete `Code.gs` from the script editor. Your sheet returns to having no Apps Script attached.

You can also revoke the permission grant at https://myaccount.google.com/permissions if you want to be extra clean about it.

---

## What the script CAN and CAN'T do

**It can:**
- Read the headers of any tab in the spreadsheet it's attached to
- Write a single value to a single cell, given the gid + row + column
- Return the spreadsheet name, tab names, gids, headers, row/column counts (via `doGet`)

**It cannot:**
- Read your other spreadsheets
- Read your Drive, Gmail, or any other Google service
- Make outbound network calls
- Read the value of cells that aren't the header row

**Anyone who knows the deployed URL AND your shared secret can:**
- Edit any cell in your sheet (one at a time)
- See the structure of every tab via the diagnostic endpoint

That's why the secret matters: keep it out of public repos, screenshots, and shared documents. If you accidentally leak it, change `SHARED_SECRET` in the script and redeploy as a new version — that immediately invalidates the old secret.
