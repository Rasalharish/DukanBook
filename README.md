# Bookyzy

An offline-first digital business ledger and multi-store management application for small businesses.

---

## The Story

I was at a local shop picking up milk one evening. The owner, a middle-aged man running his shop alone, had a thick register on his counter. Every time a customer paid, or did not pay, he would flip to the right page and write it down — the name, the amount, the date, all by hand.

It was slow. But more than that, I knew he was doing this every single day, hundreds of entries a month, with no easy way to search, no way to send reminders, no way to know at the end of the day how much he actually made.

That moment stuck with me. Not because it was unusual, but because it is the reality for millions of small shop owners across India who are running real businesses on paper.

So I started looking at what was already out there — Vyapar, OkCredit, Khatabook. They are good products, but they felt heavy. Too many features layered on top of each other, or too locked down to their own ecosystem. Most of them also require an internet connection to do basic things.

I wanted something that felt lighter. Something that worked offline, loaded fast on any phone, and got out of the way.

That is what Bookyzy is.

---

## What Bookyzy Does

At its core, Bookyzy is a digital replacement for that register on the counter. It tracks who owes you money and how much, and shows you your day at a glance — total sales, total purchases, how much came in by cash, UPI, or card.

### Current Features (Phase 0-9)

* **Offline-First Ledger** — Everything is saved locally on your device via Dexie (IndexedDB). The app works fully offline and syncs securely when the network returns.
* **Authentication** — Phone login with OTP validation via Fast2SMS.
* **Multi-Store Architecture** — A single owner account can seamlessly switch between and manage multiple business branches or locations.
* **Staff Management & RBAC** — Add employees with specific roles (Owner, Manager, Cashier). Role-Based Access Control restricts features like reporting or editing entries for lower-tier roles.
* **PIN Lock** — Device-local PIN lock with PBKDF2 hashing, automatic inactivity locking, and brute-force protection to secure the app from prying eyes.
* **Audit Logging** — Immutable tracking of critical actions (creates, updates, deletes, staff changes) scoped to the active store and the acting staff member.
* **Auto SMS Entry** — Integrates with SMS Forwarder apps to read incoming bank texts (e.g., "Rs. 500 credited") and stage them directly into the ledger.
* **Invoice Generator** — Create proper PDF invoices instantly and share them directly with customers.
* **WhatsApp Integration** — Directly open WhatsApp conversations with customers to send reminders or invoices.
* **Bill Scanner (OCR)** — Uses Tesseract.js to read printed purchase receipts and automatically populate the ledger.
* **Voice Entry** — Uses the Web Speech API to convert spoken text into a ledger entry (e.g., "Sold 2 milk for 50").
* **Inventory & Analytics** — Track item stock, view top-selling items, and manage reorder thresholds.
* **Credit Scoring** — Predicts customer repayment likelihood based on historical payment patterns and delays.
* **Tally Export** — Generate and export reports in Tally-oriented CSV format for easy accounting.
* **Multilingual Support** — Available in English, Hindi, Tamil, and Malayalam.

---

## Phase 10 — Future Scope

The following features are designed but deliberately marked as future scope for Phase 10:

* **Bank Statement Import**
* **Smart Reconciliation**
* **Recurring Transaction Detection**
* **Cash-Flow Forecasting**

---

## How It Is Different

Most accounting apps for small businesses fall into one of two traps. Either they are too simple and give you nothing beyond basic entry — or they try to be full Tally replacements and overwhelm a shopkeeper who just wants to know if today was a good day.

Bookyzy sits in the middle, deliberately.

The difference is in the automations. You should not have to manually type every UPI payment. You should not have to sit down and make an invoice from scratch every time. These things should happen on their own, or with one tap.

We also made the conscious choice to not lock you into a subscription to use basic features. The app is a PWA, which means it installs directly on any Android phone from the browser — no Play Store approval needed, no update delays.

---

## Tech Stack

- **Frontend** — React + Vite + Tailwind (PWA setup)
- **Local Database** — Dexie (IndexedDB), works fully offline
- **Backend** — Node.js + Express + SQLite (via better-sqlite3)
- **Auth** — OTP-based phone login (Fast2SMS) with JWT tenant isolation
- **AI Features** — Tesseract.js (OCR), Web Speech API (Voice), local heuristics for ML scoring
- **Security** — Web Crypto API (PBKDF2) for PIN hashing

---

## Running Locally

```bash
# Backend
cd server
npm install
npm run dev

# Frontend
cd client
npm install
npm run dev
```

The backend runs on port 3001. The frontend runs on port 5173.

Copy `server/.env.example` to `server/.env` and fill in your keys before running in production.

---

Built by Rasalharish.
