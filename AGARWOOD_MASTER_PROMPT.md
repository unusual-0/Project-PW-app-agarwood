# AGARWOOD FIELD OPS — MASTER BUILD PROMPT
**For: Antigravity (Claude Opus 4.6)**
**Project: Offline-first PWA for agarwood plantation field logging**

---

## 1. PROJECT BRIEF

We run an agarwood (oud) tree farming business across 18 plantation sites in Sylhet, Bangladesh. Each site has its own set of numbered/coded trees. Field visits to these sites last 2–12 days with **no electricity and no internet**, so all tree health checks, damage reports, harvest events, and expenses are currently written in a physical notebook and manually copied into Google Sheets later — a slow, error-prone process.

**Goal:** Build a phone-based PWA that:
1. Lets a field worker log tree status (healthy / damaged / cut-harvested) and expenses entirely offline.
2. Stores everything locally (IndexedDB) until a connection is available.
3. Automatically syncs to the correct Google Sheet via a real backend server — no Apps Script.

This is a real production tool for a family business. Data accuracy and not losing/duplicating entries matters more than visual polish (though the design should still be followed closely).

---

## 2. ARCHITECTURE & TECH STACK

**Frontend** — React + Vite + Tailwind (use `frontend/` template provided), built as a PWA (service worker + manifest), IndexedDB via Dexie.js for offline storage and a sync queue.

**Backend** — Express + TypeScript (use `backend/` template provided), using the **Google Sheets API v4 with a service account** (NOT Apps Script). This gives a normal REST API that any AI agent can reason about, with full control over reading/writing specific cells and columns.

**Data store** — Google Sheets (20 spreadsheets total): 1 master list, 1 expense ledger, 18 site sheets. Each spreadsheet has its own Sheet ID, stored in a config map on the backend.

**Hosting (free tier)**
- Backend: Render.com free Web Service (or Railway free tier) — Dockerfile already exists in the express template.
- Frontend: Netlify (already used for other projects).
- Google Sheets API: free, no billing required at this usage volume (quota is 60 read/write requests per minute per user, far more than needed).

---

## 3. PROVIDED REFERENCE FILES

- `frontend-template/` — React Router + Vite + Tailwind starter. Strip out the demo pages; keep the routing/build setup.
- `backend-template/` — Express + TypeScript boilerplate with Zod validation, Swagger, Docker. Strip demo routes; keep structure, linting, env config.
- `design/` — `index.html` + `styles.css`. This is a **static visual prototype only** — no working logic. Use it as the exact visual reference: color tokens, glassmorphism cards, bottom nav, page layouts. Rebuild as proper React components with Tailwind, do not just inject the HTML.
- `csv-reference/` — 19 CSV exports of the current Google Sheets, for understanding real data shapes. **Do not use these as the live data source** — they are read-only references for column names and formats.

---

## 4. DATA MODEL (read this carefully — this is the core of the project)

### 4a. Master List sheet ("List")
One row per site/plot. Columns (in order):

```
Date of Purchase | Location | Number of Trees | Price (BDT) |
Average Cost per Tree | Term Length (years) | End of Term |
Plot Code | Comments | Status (last count summary)
```

- `Plot Code` is the short identifier used everywhere else (A, B, C, D, E, F, G, H, J, K, L, MB, N, P, Q, RS, Hingazia, etc.)
- This sheet is **read-mostly**. The app reads it to populate the site picker and show contract info (term expiry, tree count, etc.) per site.
- `Status` is a periodic manual summary (e.g. "235 alive / 165 dead") — for v1, leave this as manually edited; do not try to auto-write it.

### 4b. Expense ledger sheet ("Agar Wood Exp")
Columns:
```
Date | Description | Debit (-) | Credit (+) | Balance
```
- Append-only ledger. Every new row's `Balance` = previous row's `Balance` − Debit + Credit.
- The app has 3 entry types that all write to this same sheet:
  - **Expense** (site-related cost, e.g. labor, transport) → Debit
  - **Other Expense** (general business cost) → Debit
  - **Transaction / Income** (money received, e.g. investor transfer) → Credit
- All three share the same row format; only Description text and which of Debit/Credit is filled differs.

### 4c. Site sheets (18 sheets — ONE PER PLOT)

**⚠️ Current problem:** the 18 existing sheets have THREE different, inconsistent header layouts (some have visit dates in row 1, some in row 2, some have a 2-row split header with a redundant trailing "ID Marker" column). This inconsistency is what has been breaking previous AI attempts.

**Required fix — do this FIRST, before any code:** Antigravity must normalize all 18 site sheets to ONE identical structure (a one-time migration script the backend can run, or Minhaz does it manually in Sheets — Antigravity should write the migration script either way):

```
Column A: Plot Location
Column B: ID Marker          (e.g. MB1, MB2, A1, H1...)
Column C: Tree Circumference (inch)
Column D: Inoculant Type
Column E: Date of 1st Inoculation
Column F: Date of 2nd Inoculation
Column G: Baseline Status (April 2025)
Column H onward: ONE COLUMN PER FIELD VISIT, header = visit date (DD/MM/YYYY)
```

- Remove the redundant trailing "ID Marker" column from sheets that have it.
- Row 1 = single header row only (no split 2-row headers).
- One row per tree (matched by `ID Marker`).
- Each visit-date column's cell value = that tree's status on that date (free text: "ok", "Dead", "gone", "Tree harvested...", etc.)

### 4d. The core sync operation: "log a visit"

When a field visit is logged for site `MB` on date `2026-01-15`:

1. Backend opens the spreadsheet for `MB`.
2. Checks row 1 (header row) for a column whose value equals `15/01/2026`.
3. **If the column exists** (e.g. re-syncing after a failed attempt) → update the existing column's cells for the trees included in this visit.
4. **If the column does NOT exist** (this is the normal case — e.g. last visit was Aug 2025, gap with no entries until now) → append a brand new column at the end of the sheet with header `15/01/2026`, then write each tree's status into that column on its matching `ID Marker` row.
5. Trees not mentioned in this visit's payload are left blank in the new column (not visited / not checked this trip).
6. If the payload includes a tree `ID Marker` that doesn't exist as a row yet (new tree discovered), append a new row for it with that ID Marker and fill in only the new column.

This single function (`upsertVisitColumn(siteCode, visitDate, entries[])`) is the most important piece of backend logic in the whole project — get this right and the rest is straightforward CRUD.

---

## 5. CORE APP WORKFLOWS

### 5a. Visit Logging (offline-capable)
1. User selects a **Site** (from master list, cached locally).
2. User selects/confirms the **Visit Date** (defaults to today, but editable — visits are often logged days after they happen).
3. App shows the cached list of `ID Marker` trees for that site.
4. For each tree, user assigns one of three log types (matches the design's existing form structure):
   - **Healthy** — status note (e.g. "ok", "ok, MSG")
   - **Damage** — status + damage description
   - **Cut / Harvested** — status + harvest details (e.g. wood weight)
   - (default: skip / not checked this visit)
5. On submit → saved to IndexedDB with `syncStatus: pending`, queued for sync.
6. When online → POST to `/api/visits`, backend runs `upsertVisitColumn`.

### 5b. Expense Logging (offline-capable)
1. User picks entry type: Expense / Other Expense / Transaction (income).
2. Enters date, description, amount.
3. Saved to IndexedDB as pending → synced via `/api/expenses`, backend appends a row and recalculates `Balance`.

### 5c. Offline Sync Queue
- All writes go to IndexedDB first, always — app never blocks on network.
- A sync indicator (matching the design's pill/dot in the header) shows pending count.
- On regaining connectivity (or manual "Sync Now"), queue is flushed in order, oldest first.
- Each queue item tracks `syncStatus`: `pending | synced | failed`, with retry on failure.
- Successful sync removes/archives the local queue item but keeps it in a local "activity log" for history view.

---

## 6. BACKEND API CONTRACT

```
GET  /api/sites
  → Returns master list (all plot codes, names, contract info)

GET  /api/sites/:plotCode/trees
  → Returns current ID Marker list + last known status for that site
     (used to populate the offline cache)

POST /api/visits
  body: {
    plotCode: "MB",
    visitDate: "2026-01-15",
    entries: [
      { idMarker: "MB1", logType: "healthy", note: "ok" },
      { idMarker: "MB5", logType: "damage", note: "broken, 80% leaf loss" },
      { idMarker: "MB9", logType: "cut", note: "harvested, 12kg" }
    ]
  }
  → runs upsertVisitColumn(); returns { success, columnCreated: bool }

POST /api/expenses
  body: {
    date: "2026-01-15",
    description: "Worker payment - MB site",
    type: "expense" | "other_expense" | "transaction",
    amount: 5000
  }
  → appends row, recalculates Balance, returns new balance

GET  /api/health
  → simple ping for the sync UI to check connectivity
```

All endpoints protected by a single shared API key (header `x-api-key`) — this is a small family-business app, not multi-tenant, so simple auth is fine.

---

## 7. FRONTEND DESIGN REQUIREMENTS

Follow `design/index.html` and `styles.css` exactly for visual language:
- Dark forest palette (`--bg-primary: #0a0f0a`, `--bg-card: #141c14`)
- Gold/amber accents (`--gold: #c4953a`)
- Glassmorphism cards, soft borders (`rgba(255,255,255,0.06)`)
- Bottom pill-style navigation: **Home / Trees / Expenses / Sync / Settings**
- Sync status pill with pulsing dot when pending, solid green when synced
- No neon glows, no bright gradients — muted and minimal

Rebuild every screen from the prototype as real React components with working state, forms, and data — not static mockups.

---

## 8. PRE-BUILD CHECKLIST (Minhaz — do these before giving this prompt to Antigravity)

1. **Create a Google Cloud service account**: console.cloud.google.com → new project → enable "Google Sheets API" → create Service Account → generate JSON key.
2. **Share all 20 spreadsheets** (master list, expense ledger, 18 site sheets) with the service account's email address (Editor access).
3. **Collect all 20 Spreadsheet IDs** (the long string in each sheet's URL between `/d/` and `/edit`) — these go into a config file the backend reads.
4. **Confirm which 18 plot codes have a dedicated sheet** — your master list mentions plots M, R, S, T but the CSVs you exported only cover A, B, C, D, E, F, G, H, J, K, L, MB, N, P, Q, RS, Hingazia (17). Create empty sheets for any missing plot codes using the normalized 4c structure before starting.
5. Run the normalization step (4c) on all 18 site sheets — either manually or by asking Antigravity to write a one-time migration script that reads each sheet's current messy layout and rewrites it into the standard format.

---

## 9. BUILD ORDER FOR ANTIGRAVITY

1. Backend: set up Google Sheets API auth + config map of 20 sheet IDs.
2. Backend: implement `upsertVisitColumn` and `/api/visits` — test against ONE normalized site sheet first (e.g. MB) before wiring all 18.
3. Backend: implement `/api/expenses` with balance calculation.
4. Backend: implement `/api/sites` and `/api/sites/:plotCode/trees` (read endpoints).
5. Frontend: set up IndexedDB schema (sites cache, trees cache, pending visits queue, pending expenses queue, activity log).
6. Frontend: rebuild Home, Trees (visit log form), Expenses, Sync, Settings screens per design.
7. Frontend: wire offline queue + sync logic to backend endpoints.
8. PWA: service worker + manifest for installability and offline asset caching.
9. End-to-end test: log a visit for a site that has a date gap (e.g. last entry Aug 2025, new entry Jan 2026) and confirm a new column is correctly appended, not overwriting old data.

---

## 10. OUT OF SCOPE FOR V1 (do not build unless asked)
- Auto-updating the Master List's "Status" summary column
- Multi-user accounts / roles
- Photo/receipt uploads to cloud storage (local-only for now)
- Analytics/reporting dashboards

---

## 11. SERVICE ACCOUNT & SHEET ID MAP (provided)

- Service account credentials file: `backend/service-account.json` (place the provided JSON key file here — DO NOT commit this to a public GitHub repo, add it to `.gitignore`)
- Service account email (already shared as Editor on all 20 sheets below): `agarwood-backend@agarwood-app.iam.gserviceaccount.com`

Sheet ID map (use as the config object for the backend):

```
List (master):  1fVvvpxQSILog67shLPJr2zFR1kHQPEb8pTokk_yj2j0
Expenses:       1CO1IfX_VbPyYCQky-MsdJUQE3mDNA6RWn7biGtIBQis
A:              1BoUS_1WZKdrsqa7-fnQKmr7f842I4cHt2LL3JzMp9LI
B:              1oc3Bl29X3QJvZpgkom58mrJSO5IR-_hsE9vkXaOdtzk
C:              176zyi8FMpxQvNEt5EgfARTQPSe15n2DIiAUMuoZiJZE
D:              1H1XGDrVMcftQUraVb1-j2Q06Vt4rDsc4rXtw_Sahlmc
E:              1OwzaxL7pBz8EABe2PT34na-a0k5HO0ri7PyelstGnvQ
F:              1d3uOXSOaBFxeuhs99VoBhyGUX34aijqiaH6XaMIajsw
G:              1b5EwiXTLeRHIN9ys9V26XoZaaBZbwkc5Bu2-hiKKIcU
H:              1cOeDEf1tzJyfSErsYaw46NVX1k1Ib1UZF9RJTAC-qIk
J:              1e1AHRnd5ugDcWwYU1DoOZ9eCXjhhFN1cTjghF3ZbBf4
K:              1xTchnUdLAfc8P85LMyNVAm5W86ZIEJPX4Q7LZe7vbNA
L:              1SM6V1NG8AnQCSzFCZeyBLbJ3o_cLnFsqBEJVs_me5ns
M:              1FK-l73LZFcX8qdNyveHyzVmbbRCbMLGTY-84AJOgJSg
N:              1of768PJRnuzkzQN8Ss1svDhHYETthp7hymx-W8vGYTA
P:              1vNA_CD_MUK2ccyya-zWnns7aIVsy4Th34nAsVQigFs0
Q:              1CDUFEUmoJVExFEmpawzPPPPGUyG9CLy3XJjEKKBbrEc
MB:             14j9XDZecC-822FiAqquKBKp5NUkgK91wENvww4_0DFs
RS:             1pcYF0Q1kNOoth8e2soXZw66ykXLG25UmvTgSHWJ1uKI
Hingazia:       1Ije8MSkdw7vvMvZcGwMc0JZCob5rFprK8DMP0hal1vE
```

All 18 site sheets + master list + expense ledger are confirmed present and shared with the service account as Editor.

---

## 12. PHASE 2 — PHOTO ATTACHMENTS (not in v1, for later)

When a tree is logged as damaged, the field worker can attach a photo:
1. Photo captured/picked on phone → compressed client-side (resize to ~1280px, JPEG quality ~70%) before storing.
2. Stored in IndexedDB alongside the visit entry while offline.
3. On sync, photo is uploaded to a dedicated Google Drive folder (via Drive API, same service account — requires enabling the Drive API and sharing/creating a Drive folder with the service account).
4. Backend writes the resulting shareable Drive link into a "Photo" note alongside that tree's status cell for that visit date (e.g. appended to the status text, or a parallel "Photo Links" sheet keyed by plot code + ID Marker + date).
5. Clicking the link in the sheet opens the photo.

Do not build this in v1 — note it in the prompt so Antigravity doesn't design the data model in a way that makes adding this later harder (e.g. leave room for an optional photo-link field per log entry in the IndexedDB schema).
