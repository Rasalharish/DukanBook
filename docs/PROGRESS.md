# Digital Khata — Build Progress Log

---

## Phase 0 — Setup & Architecture
**Target:** Days 1–3 | **Actual Start:** Day 1

### ✅ Completed

#### Project Scaffold
- Initialized `client/` with React + Vite (JavaScript template)
- Installed client dependencies: `react-router-dom`, `dexie`, `vite-plugin-pwa`, `workbox-window`
- Initialized `server/` with Node.js + Express
- Installed server dependencies: `express`, `better-sqlite3`, `jsonwebtoken`, `cors`, `dotenv`, `nodemon`, `uuid`

#### Data Model
- **Server (SQLite):** Created full schema with tables: `parties`, `transactions`, `payments`, `inventory_items`, `users`, `sync_queue`
  - WAL mode enabled for performance
  - Foreign keys enforced
  - Indexed on `date`, `party_id`, `transaction_id`
- **Client (IndexedDB / Dexie.js):** Mirroring schema with compound indexes and a `sync_queue` table

#### Authentication
- Phone-OTP flow implemented (mock OTP `1234` in dev)
- JWT issuance (30-day expiry) and verification middleware
- `AuthContext` + React provider for client-side session management
- Shop name setup step on first login

#### Frontend
- Full design system CSS (`src/styles/index.css`):
  - Deep indigo + saffron accent palette
  - CSS custom properties (tokens) for all colors, spacing, typography
  - Components: cards, buttons, form inputs, payment mode selector, transaction list, bottom nav, FAB, toasts, voice button
  - Animations: spring easing, pulse, slide-up sheet
- PWA configuration (`vite.config.js`): manifest, Workbox offline caching, NetworkFirst for API calls
- Proper `index.html` with SEO meta tags + PWA meta tags
- i18n: English + Hindi locale files with full string coverage
- Pages: Login (3-step: phone → OTP → shop setup), Home (offline stats), placeholder stubs for Phase 1 pages
- Bottom navigation (5 tabs), global FAB

#### Offline Architecture
- All writes go to Dexie.js first (no network dependency)
- `sync.js`: auto-syncs on startup, on `online` event, every 30s
- Server `/api/sync`: batch upsert with last-write-wins conflict resolution

#### Documentation
- `ARCHITECTURE.md` — Complete ✅
- `PROGRESS.md` — This file ✅
- `DATA_PIPELINE.md` — Created ✅
- `ML_MODELS.md` — Created (placeholder) ✅
- `TIMELINE.md` — Created ✅

### 🔑 Decisions Made

| Decision | Choice | Reason |
|---|---|---|
| Mobile strategy | PWA (not React Native) | No build pipeline needed; installable on Android |
| Local storage | Dexie.js / IndexedDB | True offline-first, browser-native |
| Backend DB | SQLite (dev), Postgres-ready schema | Zero-config dev, upgrade path clear |
| Auth | Phone OTP + JWT | India market standard |
| Fonts | Outfit + Noto Sans Devanagari | Modern look + Hindi script support |
| i18n | Custom hook + JSON files | Lightweight, no external dependency |

### 📋 Open Items → Phase 1
- Phase 1 pages (Ledger, Parties, Inventory) are stubs — to be built in Phase 1
- Voice input hook (`useVoice`) scaffolded conceptually, implemented in Phase 1
- PWA icons (192px, 512px) need generating — deferred, app runs without them in dev
- Real SMS OTP integration deferred to deployment

---

## Phase 1 — Core Ledger MVP
**Target:** Days 4–14 | **Actual:** Day 1 (continuous build)

### ✅ Completed

#### Hooks
- `useVoice.js` — Web Speech API hook, supports `hi-IN` + `en-IN`, interim results, error handling
- `useToast.jsx` — Global toast system (success/error/info, auto-dismiss, click to dismiss)

#### DB Operations (`db/operations.js`)
- `addTransaction()` — Atomic write: transaction + payment + inventory update + party balance + sync queue
- `getTransactions()` — Filtered query (type, date range, party, limit)
- `getTodaySummary()` — Today's sales, purchases, by-mode breakdown, all-time pending dues
- `addParty()`, `getParties()`, `getPartyTransactions()` — Full party CRUD

#### AddEntrySheet (Core UI)
- Sale / Purchase toggle (bilingual labels)
- Item name field with voice input button (microphone)
- Qty + Price fields, auto-calculated total display
- Payment mode: Cash / UPI / Card (one-tap)
- Paid / Pending status toggle
- Party selector (existing or inline "+ New" creation)
- Save → IndexedDB + sync queue → toast + close
- Escape key closes sheet; click overlay closes sheet

#### Pages Built
- `LedgerPage` — Date-grouped transaction list, filter tabs (All/Sales/Purchases), running totals header
- `PartiesPage` — Customer/Supplier tabs, running balance per party, add party form, party detail with transaction history
- `HomePage` — Live stats from IndexedDB, quick-add button, recent 5 transactions

#### Wiring
- FAB + Home quick-add button both open AddEntrySheet
- `refreshKey` propagated to all pages — they reload after every save
- `ToastProvider` added to app root

### ✅ Acceptance Criteria Met
- Shopkeeper can log a sale in < 10 seconds: type item → qty → price → tap Save
- Works fully offline (IndexedDB first, sync queue for server)
- Voice input functional (Web Speech API)
- All entries visible in Ledger tab grouped by date
- Party balance tracking works (pending payment adds to running_balance)

### 🔑 Decisions Made
- Voice parsing: simple regex heuristics (no LLM in Phase 1)
- Party inline-creation in entry sheet (no need to pre-create parties)
- Price field default 0 (forces conscious entry, avoids accidental zero-price saves)

---

## Phase 2 — OCR Import + UPI Auto-Detect
**Target:** Days 15–24 | **Status:** ✅ Complete

### ✅ Completed

#### Utilities
- `utils/upiParser.js` — Pure regex parser for Indian UPI SMS messages
  - Handles HDFC, SBI, ICICI, Axis, GPay, PhonePe, Paytm SMS formats
  - Extracts: amount, direction (credit/debit), merchant VPA, UPI ref, date
  - Falls back gracefully on partial matches
- `utils/receiptParser.js` — Heuristic OCR text parser for receipt images
  - Extracts line items (item name, qty, unit price, total) from OCR text
  - Handles qty × price patterns, grand total detection, deduplication
  - Provides sanity-check warnings (e.g. sum vs grand total mismatch)

#### UI Components
- `UpiImportModal.jsx` — SMS paste/preview modal
  - "Paste from Clipboard" one-tap shortcut
  - Real-time preview card with amount, direction, merchant, UPI ref
  - On import: pre-fills AddEntrySheet with extracted data
- `OcrImportModal.jsx` — Camera/file upload + OCR review modal
  - Three-step flow: Upload → Processing (with scan animation) → Review
  - Tesseract.js in-browser OCR (English, cached after first download ~10MB)
  - Drag-and-drop image upload supported
  - Checkbox review table: select/deselect items before bulk-import
  - Bulk-saves all selected items to IndexedDB + sync queue in one click

#### AddEntrySheet Integration
- Added "Paste UPI SMS" + "Scan Receipt" shortcut buttons at top of sheet
- Sheet accepts `prefill` prop to populate fields from UPI import
- `handleOcrImport`: bulk-saves all checked items atomically

### 🔑 Decisions Made
- OCR runs entirely in browser (no server round-trip) for offline support
- UPI parser uses regex only (no ML) — sufficient for Indian bank SMS patterns
- OCR language: English only in Phase 2; Hindi OCR traineddata deferred to Phase 3
- First OCR run downloads ~10MB Tesseract language data; cached in browser after

---

## Phase 3 — Reporting & Data Foundation
**Target:** Days 25–30 | **Status:** ✅ Complete

### ✅ Completed

#### ReportsPage (`/reports`)
- Date range presets: Today / This Week / This Month / Last Month / All Time
- P&L Summary grid: Sales, Purchases, Net Profit (color-coded green/red)
- Payment mode breakdown: Cash / UPI / Card with animated horizontal bars
- 7-Day Weekly Trend chart: dual bar chart (sales=green, purchases=amber)
- Top 5 Items by Revenue: ranked bar chart
- Outstanding Dues list: parties with positive running_balance
- CSV Export: downloads filtered ledger as `.csv` (opens in Excel/Sheets)

#### InventoryPage (`/inventory`)
- Stock list: all items auto-populated from transaction entries
- Color-coded stock indicators: Green (good) / Amber (medium) / Red (low)
- Low Stock Alert Banner: appears when any item is below reorder threshold
- Search: filter items by name
- Inline Reorder Threshold Editor: tap any item to set alert level + unit
- Refreshes automatically after any new entry is saved

#### New DB Operations
- `getDateRangeSummary(from, to)` — P&L for any date range
- `getTopItems(from, to, limit)` — top items by sales revenue
- `getWeeklyTrend(days)` — daily sales + purchases for last N days
- `getInventoryItems()` — all stock items from IndexedDB
- `updateReorderThreshold(id, threshold, unit)` — set reorder alert

#### Utilities
- `utils/csvExport.js` — browser-native CSV download, no library needed

### 🔑 Decisions Made
- Charts are pure CSS (no chart library) — keeps bundle small, fast
- All report queries run on IndexedDB (offline-first, no server needed)
- CSV export uses Blob + object URL — works in all modern browsers

---

## Phase 4 — Inventory Reorder Prediction (ML)
**Target:** Days 31–40 | **Status:** ✅ Complete

### ✅ Completed
- Pure JS ML Engine (`utils/reorderPredictor.js`) calculating 14-day rolling average of sales velocity.
- Computes `daysUntilEmpty`, restock dates, urgency levels, and confidence.
- ML Toggle on InventoryPage to switch between threshold view and ML insight view.
- Critical Stockout alert banners.
- Restock Alerts card appended to ReportsPage.

---

## Phase 5 — Credit Risk Scoring (ML)
**Target:** Days 41–55 | **Status:** ✅ Complete

### ✅ Completed
- ML engine (`utils/creditScorer.js`) calculating a 0-100 score using weighted features: payment rate, pending ratio, recency, frequency, and ticket size.
- UI: SVG-based arc gauge and factor breakdown inside `PartyDetail`.
- Badges with risk tiers (Low/Medium/High) on `PartyCard` list items.
- Top-level risk summary (e.g. "🔴 2 high risk") on Parties page header.
- Explicit warnings that the tool requires substantial data and is for internal reference only.

---

## Phase 6 — Conversational Interface (LLM)
**Target:** Days 56–70 | **Status:** Not started
