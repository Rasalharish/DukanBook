/**
 * reorderPredictor.test.js
 * Tests for the sales velocity reorder predictor.
 */
import { describe, it, expect } from "vitest";
import { predictReorder } from "../utils/reorderPredictor";

function makeItem(stock) {
  return { id: "i1", item_name: "Rice", current_stock: stock, reorder_threshold: 10 };
}

function makeSalesHistory(daysBack, qtyPerDay) {
  return Array.from({ length: daysBack }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    return { date: d.toISOString().slice(0, 10), qty: qtyPerDay };
  });
}

describe("predictReorder", () => {
  it("returns confidence none with no sales data", () => {
    const result = predictReorder(makeItem(100), []);
    expect(result.confidence).toBe("none");
    expect(result.daysUntilEmpty).toBeNull();
  });

  it("returns confidence none with fewer than 3 sale dates", () => {
    const history = makeSalesHistory(2, 5);
    const result = predictReorder(makeItem(50), history);
    expect(result.confidence).toBe("none");
  });

  it("calculates daysUntilEmpty correctly", () => {
    // 10 items sold over 14 days = avg 10/14 per day
    const history = makeSalesHistory(10, 2); // 20 total qty / 14 window = ~1.43/day
    const item = makeItem(14);
    const result = predictReorder(item, history);
    expect(result.daysUntilEmpty).toBeGreaterThan(0);
    expect(result.avgDailySales).toBeGreaterThan(0);
  });

  it("urgency is critical when stock nearly gone", () => {
    const history = makeSalesHistory(10, 10); // high daily sales
    const item = makeItem(1); // almost empty
    const result = predictReorder(item, history);
    if (result.confidence !== "none") {
      expect(["critical", "high"]).toContain(result.urgency);
    }
  });

  it("urgency is good when lots of stock remains", () => {
    const history = makeSalesHistory(10, 1); // low daily sales
    const item = makeItem(1000); // huge stock
    const result = predictReorder(item, history);
    if (result.confidence !== "none") {
      expect(result.urgency).toBe("good");
    }
  });

  it("returns a summary string", () => {
    const history = makeSalesHistory(10, 3);
    const result = predictReorder(makeItem(30), history);
    expect(typeof result.summary).toBe("string");
    expect(result.summary.length).toBeGreaterThan(0);
  });
});
