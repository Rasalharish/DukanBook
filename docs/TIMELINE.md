# Digital Khata — Build Timeline

| Phase | Description                         | Target Days  | Status       |
|---|---|---|---|
| **0**   | Setup & Architecture                | Days 1–3     | ✅ Complete  |
| **1**   | Core Ledger MVP                     | Days 4–14    | ✅ Complete  |
| **2**   | OCR + UPI Auto-Detect               | Days 15–24   | ✅ Complete  |
| **3**   | Reporting & Data Foundation         | Days 25–30   | ✅ Complete  |
| **4**   | Inventory Reorder ML                | Days 31–40   | ✅ Complete  |
| **5**   | Credit Risk Scoring (ML)            | Days 41–55   | ✅ Complete  |
| **5.5** | UX Polish + SMS Auto-Entry          | Continuous   | ✅ Complete  |
| **6**   | Conversational AI Assistant         | Days 56–70   | 🔜 Next      |
| **7**   | WhatsApp Integration                | Days 71–80   | 📋 Planned   |
| **8**   | Invoice Generator & GST Reports     | Days 81–90   | 📋 Planned   |
| **9**   | Multi-Store & Staff Access          | Days 91–105  | 📋 Planned   |
| **10**  | Bank Statement Import & Reconcile   | Days 106–120 | 📋 Planned   |

**Total target:** ~120 days from Day 1

---

## Phase 5.5 — What We Built (UX Sprint)

| Feature | Files |
|---|---|
| Responsive layout (3-tier) | `index.css` |
| Web Share Target (SMS → App) | `vite.config.js`, `ShareTargetPage.jsx`, `App.jsx` |
| SMS Webhook Forwarder | `smsIngest.js`, `db.js`, `auth.js`, `SmsIngestSetupModal.jsx`, `SidebarNav.jsx` |

---

## Phase Deviation Log

| Phase | Target | Actual | Reason |
|---|---|---|---|
| 5.5 | — | Built alongside Phase 5 | Opportunistic sprint: responsive design + SMS ingestion added ahead of schedule |

---

## What Makes Each Future Phase a Standout

### Phase 6 — Conversational AI
> "Aaj kitna bika?" in Hindi → instant answer. No competitor does this.

### Phase 7 — WhatsApp Integration
> 500M+ Indian WhatsApp users. Send khata balance, payment reminders, daily P&L — all via a platform they already live on.

### Phase 8 — Invoice Generator
> One-tap professional invoice from any ledger entry. Share via WhatsApp. GST-ready. Eliminates need for a separate app.

### Phase 9 — Multi-Store & Staff Access
> Owner gives cashier a PIN. Cashier can only add entries, not see profits. Real-world shopkeeper workflow.

### Phase 10 — Bank Reconciliation
> Upload SBI statement → it matches with your ledger and highlights what's missing. Month-end is now 10x faster.
