# Digital Khata — Data Pipeline & Schema

**Last updated:** Phase 0

---

## Core Data Model

### `transactions`
| Field | Type | Notes |
|---|---|---|
| id | TEXT (UUID) | Client-generated, primary key |
| item_name | TEXT | Free text; normalized to inventory_items |
| quantity | REAL | Decimal supported (e.g. 0.5 kg) |
| unit_price | REAL | Price per unit |
| total | REAL | quantity × unit_price (denormalized for query speed) |
| date | TEXT | ISO 8601 date string (YYYY-MM-DD) |
| type | TEXT | `sale` or `purchase` |
| party_id | TEXT | FK → parties.id (nullable) |
| notes | TEXT | Optional free-text |
| created_at | TEXT | ISO 8601 datetime |
| updated_at | TEXT | Updated on any edit |
| synced_at | TEXT | Null until synced to server |

### `payments`
| Field | Type | Notes |
|---|---|---|
| id | TEXT (UUID) | |
| transaction_id | TEXT | FK → transactions.id |
| mode | TEXT | `cash`, `upi`, or `card` |
| status | TEXT | `paid` or `pending` |
| amount | REAL | Can differ from transaction total (partial payment) |
| created_at | TEXT | |
| updated_at | TEXT | |
| synced_at | TEXT | |

### `parties`
| Field | Type | Notes |
|---|---|---|
| id | TEXT (UUID) | |
| name | TEXT | |
| type | TEXT | `customer` or `supplier` |
| running_balance | REAL | Positive = owes us; Negative = we owe them |
| contact_info | TEXT | Phone / address (JSON-serializable) |
| created_at | TEXT | |
| updated_at | TEXT | |
| synced_at | TEXT | |

### `inventory_items`
| Field | Type | Notes |
|---|---|---|
| id | TEXT (UUID) | |
| item_name | TEXT | Unique — derived from transaction item names |
| current_stock | REAL | Auto-updated on every sale/purchase |
| unit | TEXT | kg, piece, litre, etc. |
| reorder_threshold | REAL | User-defined; 0 = no alert |
| last_updated | TEXT | |
| synced_at | TEXT | |

---

## Data Quality Safeguards

1. **All writes are atomic** — the server wraps transaction + payment + inventory update in a single SQLite transaction. If any part fails, all parts roll back.
2. **UUIDs are client-generated** — eliminates race conditions on sync; no auto-increment dependency.
3. **Soft denormalization** — `total` is stored (not computed at query time) for reporting speed; always recalculated on insert.
4. **Running balance audit trail** — `running_balance` on `parties` is recomputed from payment history on-demand (Phase 3); the stored value is a cache.
5. **Sync queue** — every local write appends to `sync_queue`; successful server sync removes the entry. Provides replay capability.
6. **Timestamps on all records** — `created_at` / `updated_at` / `synced_at` enable time-series analysis and conflict detection.

---

## What the ML Layer Will Need (Phase 4+)

For **inventory reorder prediction (Phase 4)**, we need:
- `transactions.item_name` + `transactions.quantity` + `transactions.date` for each sale
- `inventory_items.current_stock` snapshots over time
- Minimum 2–4 weeks of consistent data per item for meaningful moving averages

For **credit risk scoring (Phase 5)**, we need per-party:
- Payment history: `payments.status`, `payments.created_at` vs transaction date
- Average days-to-pay (delta between transaction date and payment received)
- Order frequency and average ticket size
- Minimum 10–15 transactions per party for any meaningful score

---

## Data Pipeline Notes

- All data captured at item level (not just daily totals) — essential for ML features
- `party_id` on transactions is optional (cash sales without a named customer are valid)
- `date` field is user-specified (can backfill historical entries)
- No PII stored beyond phone number in `users` table
