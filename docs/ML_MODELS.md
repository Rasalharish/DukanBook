# Digital Khata — ML Models

**Last updated:** Phase 0 (no models built yet)

> This document will be updated as each ML feature is built. Current state: data collection only.

---

## Ground Rules for All Models

1. **No custom training from scratch** until Phases 4–5. All language features use existing APIs (prompting only).
2. **Interpretable first** — logistic regression / moving averages before neural nets.
3. **Document limitations honestly** — a model trained on 50 transactions is not production-ready. This file will say so.
4. **Year 1 goal: collect clean, labeled data.** ML quality is bounded by data quality.

---

## Model 1 — Inventory Reorder Prediction (Phase 4, Days 31–40)

**Status:** ✅ Complete

**What it predicts:** When a given inventory item will run low, based on transaction velocity.

**Actual implementation:**
- 14-day rolling average of sales velocity (`avgDailySales = totalQtySold / 14`)
- `daysUntilEmpty = currentStock / avgDailySales`
- Urgency: Critical (≤1 day), High (≤3), Medium (≤7), Good (>7), None (no data)
- Confidence: High (10+ distinct sale dates), Medium (5+), Low (3+), None (<3)
- Restocked by date = stockout date − 2 day buffer
- `predictAllItems()` runs bulk predictions in O(n) over all inventory items

**Limitations documented (as planned):**
- Requires ≥ 3 distinct sale dates per item for any prediction
- Does not account for seasonality (deferred)
- Moving average will over-react to one-off bulk sales (noted, not yet smoothed)
- Model accuracy disclaimer shown in UI: "Accuracy improves with more data"


**Input features:**
- Historical daily sales quantity per item
- Current stock level
- Reorder threshold (user-defined)

**Approach (planned):**
- Start with a **7-day rolling average** of sales velocity
- Predict `days_until_stockout = current_stock / avg_daily_sales`
- Alert when `days_until_stockout < 3`
- If data is sufficient (30+ data points per item), upgrade to Facebook Prophet or simple linear regression

**Known limitations:**
- Requires at least 7 days of transaction history per item to produce meaningful predictions
- Does not account for seasonality in Phase 4 — to be added if data supports it
- Moving average will over-react to one-off bulk sales; add outlier smoothing before v2

---

## Model 2 — Credit / Default Risk Scoring (Phase 5, Days 41–55)

**Status:** ✅ Complete

**What it predicts:** Credit risk tier (Low, Medium, High) and score (0-100) for customers.

**Actual Implementation:**
- Pure JS logic computing weighted features (Logistic-regression style)
- Weights: Payment Rate (35), Pending Ratio (-25), Recency (15), Frequency (15), Avg Ticket (10)
- Explanations: Outputs top 2-3 factors for why the score is what it is
- UI: Arc gauge in party detail view, risk tier pill in list, risk summary header
- Includes explicit "internal reference only" disclaimers on UI.
- Confidence: None (<3 txns), Low (3+), Medium (7+), High (15+)

**What it predicts:** Probability that a customer will pay late or not pay on a given transaction.

**Input features (planned):**
- `avg_days_to_pay`: average delta between transaction date and payment date
- `payment_rate`: fraction of transactions fully paid (vs pending)
- `order_frequency`: transactions per month
- `avg_ticket_size`: average transaction total
- `recency`: days since last transaction
- `credit_age`: days since first transaction

**Approach (planned):**
- Start with **Logistic Regression** (interpretable, low data requirement)
- Graduate to **XGBoost** when party-level data exceeds ~50 transactions
- Binary output: `low_risk` / `high_risk` with probability score
- Internal dashboard only (Phase 5) — not surfaced to users until validated

**Known limitations:**

> ⚠️ **Critical caveat:** This model requires substantial real usage data before it is meaningful. A model trained on < 100 parties or < 500 transactions should not be trusted for any financial decision. In Phase 5, scores will be shown in an internal admin view only, with explicit data-quality warnings. The model is not safe for production lending decisions without independent validation.

- Cold-start problem: new customers with < 3 transactions will receive a neutral score
- Selection bias: only customers who were given credit appear in the dataset
- Model output feeds future lending product (BNPL) — must be audited for demographic fairness before any lending use

---

## Model 3 — Conversational Entry Parser (Phase 6, Days 56–70)

**Status:** Not started

**What it does:** Parses natural language input like _"sold 2kg sugar to Ramesh, paid cash"_ into a structured transaction record.

**Approach:**
- Few-shot prompting of an existing LLM (Gemini API)
- No fine-tuning — prompt engineering only
- Output is always shown for user confirmation before saving (never auto-committed)

**Prompt strategy:**
- Provide 5–10 examples of input → structured JSON pairs
- Force JSON output format with item_name, quantity, type, party_name, payment_mode
- Validate JSON output client-side before showing confirmation step

---

## Deferred / Future Models

| Model | Phase | Notes |
|---|---|---|
| Cash-flow forecasting | Post-Phase 6 | Time-series on aggregated sales; feeds lending pitch |
| Anomaly detection | Post-Phase 6 | Flag unusual entry patterns (data-entry errors or fraud signals) |
| Price intelligence | Post-Phase 6 | Compare unit prices across time; alert on margin compression |
