# Bookyzy

A digital khata book for small shop owners in India.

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

At its core, Bookyzy is a digital replacement for that register on the counter.

You open the app, tap once, and record a sale or a purchase. It tracks who owes you money and how much. It shows you your day at a glance — total sales, total purchases, how much came in by cash, UPI, or card.

But it goes further than a notebook ever could:

**Auto SMS Entry** — When a customer pays you via UPI and your bank sends you that "Rs. 500 credited" text, Bookyzy reads it automatically and adds it to your ledger. No typing needed.

**Invoice Generator** — Create a proper PDF invoice in seconds and share it directly on WhatsApp. Your customer gets a clean bill, you have a record.

**Bill Scanner** — Point your camera at a purchase receipt and the app reads it. The items and amounts are pulled into your ledger automatically.

**Voice Entry** — Hands full? Just say what happened and it records it.

**GST Reports** — Generate clean reports for any date range, export them for your accountant, or file them yourself.

**Works Offline** — Everything is saved locally on your device first. The app works with zero internet connection. It syncs to the server when you are back online.

**Available in 4 Languages** — English, Hindi, Tamil, and Malayalam.

---

## How It Is Different

Most accounting apps for small businesses fall into one of two traps. Either they are too simple and give you nothing beyond basic entry — or they try to be full Tally replacements and overwhelm a shopkeeper who just wants to know if today was a good day.

Bookyzy sits in the middle, deliberately.

The difference is in the automations. You should not have to manually type every UPI payment. You should not have to sit down and make an invoice from scratch every time. These things should happen on their own, or with one tap.

We also made the conscious choice to not lock you into a subscription to use basic features. The app is a PWA, which means it installs directly on any Android phone from the browser — no Play Store approval needed, no update delays.

It is also being packaged as a native Android app via Capacitor, which gives it full offline capability and a proper home screen experience.

---

## Tech Stack

- **Frontend** — React + Vite (PWA + Capacitor for Android)
- **Local Database** — Dexie (IndexedDB), works fully offline
- **Backend** — Node.js + Express + SQLite (via better-sqlite3)
- **Auth** — OTP-based phone login via Fast2SMS
- **AI Features** — Tesseract.js for OCR bill scanning, Web Speech API for voice
- **SMS Webhook** — Per-user token endpoint for SMS Forwarder integration

---

## Status

The app is currently in active development. Core ledger, parties, inventory, reports, invoice generation, and SMS auto-entry are all functional.

WhatsApp Business API integration is the next milestone, followed by the Play Store release.

---

## Running Locally

```bash
# Backend
cd server
npm install
npm start

# Frontend
cd client
npm install
npm run dev
```

The backend runs on port 3001. The frontend runs on port 5173.

Copy `server/.env.example` to `server/.env` and fill in your keys before running in production.

---

Built by Rasalharish.
