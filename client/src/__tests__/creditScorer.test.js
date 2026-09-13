/**
 * creditScorer.test.js
 * Tests for the rule-based credit risk scorer.
 */
import { describe, it, expect } from "vitest";
import { scoreCreditRisk } from "../utils/creditScorer";

function makeParty(id = "p1") {
  return { id, name: "Test Party", type: "customer", running_balance: 0 };
}

function makeTxn(id, partyId = "p1", total = 100, type = "sale") {
  return { id, party_id: partyId, type, total, date: "2026-09-01", created_at: "2026-09-01T00:00:00Z" };
}

function makePmt(txnId, status = "paid", amount = 100) {
  return { id: txnId + "_p", transaction_id: txnId, status, amount };
}

describe("scoreCreditRisk", () => {
  it("returns unknown for fewer than 3 sale transactions", () => {
    const party = makeParty();
    const txns = [makeTxn("t1"), makeTxn("t2")];
    const pmts = txns.map(t => makePmt(t.id));
    const result = scoreCreditRisk(party, txns, pmts);
    expect(result.risk).toBe("unknown");
    expect(result.score).toBeNull();
    expect(result.confidence).toBe("none");
  });

  it("returns low risk for fully paid customer with 5+ transactions", () => {
    const party = makeParty();
    const txns = Array.from({ length: 6 }, (_, i) => ({
      ...makeTxn(`t${i}`, "p1", 500, "sale"),
      date: `2026-09-0${i + 1}`,
    }));
    const pmts = txns.map(t => makePmt(t.id, "paid", 500));
    const result = scoreCreditRisk(party, txns, pmts);
    expect(result.risk).toBe("low");
    expect(result.score).toBeGreaterThanOrEqual(70);
  });

  it("returns high risk for all-pending customer", () => {
    const party = makeParty();
    const txns = Array.from({ length: 5 }, (_, i) => ({
      ...makeTxn(`t${i}`, "p1", 500, "sale"),
      date: `2026-08-0${i + 1}`,
    }));
    const pmts = txns.map(t => makePmt(t.id, "pending", 500));
    const result = scoreCreditRisk(party, txns, pmts);
    expect(result.risk).toBe("high");
    expect(result.score).toBeLessThan(45);
  });

  it("score is deterministic for identical input", () => {
    const party = makeParty();
    const txns = Array.from({ length: 4 }, (_, i) => ({
      ...makeTxn(`t${i}`, "p1", 300, "sale"),
      date: `2026-09-0${i + 1}`,
    }));
    const pmts = txns.map(t => makePmt(t.id, "paid", 300));
    const r1 = scoreCreditRisk(party, txns, pmts);
    const r2 = scoreCreditRisk(party, txns, pmts);
    expect(r1.score).toBe(r2.score);
  });

  it("score is always 0-100", () => {
    const party = makeParty();
    const txns = Array.from({ length: 10 }, (_, i) => ({
      ...makeTxn(`t${i}`, "p1", 1000, "sale"),
      date: `2026-08-${String(i + 1).padStart(2, "0")}`,
    }));
    const pmts = txns.map((t, i) => makePmt(t.id, i % 2 === 0 ? "paid" : "pending", 1000));
    const result = scoreCreditRisk(party, txns, pmts);
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it("ignores purchase transactions for scoring", () => {
    const party = makeParty();
    const purchases = Array.from({ length: 5 }, (_, i) => makeTxn(`p${i}`, "p1", 500, "purchase"));
    const result = scoreCreditRisk(party, purchases, []);
    expect(result.risk).toBe("unknown"); // Only sale txns count
  });
});
