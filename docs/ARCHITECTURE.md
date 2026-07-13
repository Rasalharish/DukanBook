# Digital Khata — Architecture

**Last updated:** Phase 0 (Day 1–3)

---

## Overview

Digital Khata is a **Progressive Web App (PWA)** that functions as a complete notebook replacement for Indian shopkeepers. It logs sales, purchases, payments, and stock — offline-first — with an AI layer that activates after real usage data accumulates.

---

## Architecture Diagram

```
┌──────────────────────────────────────────────────────────┐
│                    CLIENT (PWA)                           │
│  React + Vite  ·  Dexie.js (IndexedDB)  ·  CSS           │
│                                                           │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────┐   │
│  │  Auth Layer │  │  Local DB    │  │  Sync Worker   │   │
│  │  (JWT/OTP)  │  │  (Dexie.js)  │  │  (online evt)  │   │
│  └─────────────┘  └──────────────┘  └────────────────┘   │
│           │               │                 │             │
│           └───────────────┴─────────────────┘             │
│                           │                               │
│              Offline-first: all writes                    │
│              go to IndexedDB first                        │
└───────────────────────────┬──────────────────────────────┘
                            │ HTTP (when online)
                  ┌─────────▼──────────────┐
                  │     SERVER (Node.js)    │
                  │   Express + SQLite      │
                  │                        │
                  │  /api/auth             │
                  │  /api/parties          │
                  │  /api/transactions     │
                  │  /api/inventory        │
                  │  /api/sync  ←── batch  │
                  └────────────────────────┘
```

---

## Stack Choices & Rationale

### Frontend: React + Vite (PWA)

**Chosen over React Native / Flutter because:**
- No mobile build pipeline or emulator needed — develops and runs directly in the workspace
- Installable on Android homescreen via PWA, giving native-app feel
- Service Worker (via vite-plugin-pwa + Workbox) enables full offline mode and asset caching
- Single codebase for all platforms (Android, desktop, iOS via PWA)

**React** chosen over Vue/Svelte for ecosystem size and developer familiarity.

### Local Database: Dexie.js (IndexedDB)

**Why Dexie.js:**
- Browser-native IndexedDB with a clean, promise-based API
- Supports complex queries (ranges, compound indexes) needed for transaction filtering
- Schema versioning for zero-downtime migrations as data model evolves
- No server round-trip ever required — app is fully functional offline from day 1

### Backend: Node.js + Express

**Why Node:**
- JavaScript across the full stack — no context switching
- Express is minimal and explicit — easy to reason about
- Fastest iteration speed for a small team

### Database: SQLite (better-sqlite3)

**Dev:** SQLite via `better-sqlite3` — synchronous API, zero-config, single file
**Prod:** Postgres-compatible schema (all SQL is standard, no SQLite-specific extensions used)

**Why not Postgres in dev:**
- No Docker / service dependency — runs anywhere
- `better-sqlite3` is faster than async ORMs for small datasets

### Authentication: Phone OTP (JWT)

- Phone number as identity (standard for India, no email needed)
- Mock OTP in dev (always `1234`), pluggable SMS gateway for prod (MSG91 / Twilio)
- JWT stored in localStorage — 30-day expiry
- Server middleware validates JWT on every protected route

### Offline Sync Strategy

1. **All writes go to IndexedDB first** — no network dependency for any user action
2. **Sync queue** (`sync_queue` table) accumulates pending operations while offline
3. **Auto-sync triggers:** on app startup, on `online` event, every 30 seconds
4. **Conflict resolution:** last-write-wins on `updated_at` timestamp — simple and sufficient for single-user scope (Phase 0)
5. **Batch sync:** all queued ops sent in one POST to `/api/sync` for efficiency

---

## File Structure

```
d:\Documents\Tally_tasker\
├── client/                        ← React + Vite PWA
│   ├── public/
│   │   └── favicon.svg
│   ├── src/
│   │   ├── context/
│   │   │   └── AuthContext.jsx    ← Auth state + API calls
│   │   ├── db/
│   │   │   ├── schema.js          ← Dexie.js schema
│   │   │   └── sync.js            ← Offline sync service
│   │   ├── i18n/
│   │   │   ├── en.json            ← English strings
│   │   │   ├── hi.json            ← Hindi strings
│   │   │   └── I18nContext.jsx    ← i18n provider
│   │   ├── components/
│   │   │   └── BottomNav.jsx      ← Navigation
│   │   ├── pages/
│   │   │   ├── LoginPage.jsx      ← Auth flow
│   │   │   ├── HomePage.jsx       ← Dashboard
│   │   │   └── PlaceholderPages.jsx ← Phase 1+ stubs
│   │   ├── styles/
│   │   │   └── index.css          ← Full design system
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   └── vite.config.js
│
├── server/                        ← Node + Express
│   ├── src/
│   │   ├── db.js                  ← SQLite + schema init
│   │   ├── auth.js                ← OTP + JWT logic
│   │   ├── routes/
│   │   │   ├── auth.js
│   │   │   ├── parties.js
│   │   │   ├── transactions.js
│   │   │   ├── inventory.js
│   │   │   └── sync.js
│   │   └── index.js               ← Express app entry
│   └── package.json
│
└── docs/
    ├── ARCHITECTURE.md   ← This file
    ├── PROGRESS.md
    ├── DATA_PIPELINE.md
    ├── ML_MODELS.md
    └── TIMELINE.md
```

---

## Security Notes

- JWT secret must be rotated before production deployment (`JWT_SECRET` env var)
- OTP system is in-memory (Map) — replace with Redis for multi-instance/prod
- `cors` restricted to `localhost:5173` in dev; update for prod domain
- All routes (except `/api/auth/*`) require valid JWT

---

## Production Upgrade Path

| Component | Dev | Prod |
|---|---|---|
| DB | SQLite | Postgres (schema is compatible) |
| OTP | Mock (1234) | MSG91 / Twilio SMS |
| Hosting | Local | Vercel (client) + Railway/Render (server) |
| Sync | In-process | Same architecture scales to multi-device |
