/**
 * invoiceGenerator.test.js
 * Tests for GST calculation and invoice number generation.
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach } from "vitest";
import { calcGst, peekInvoiceNumber, nextInvoiceNumber } from "../utils/invoiceGenerator";

describe("calcGst", () => {
  it("correctly calculates 18% GST (9% CGST + 9% SGST)", () => {
    const result = calcGst(1000, 18);
    expect(result.cgst).toBe(90);
    expect(result.sgst).toBe(90);
    expect(result.total).toBe(1180);
  });

  it("correctly calculates 5% GST", () => {
    const result = calcGst(1000, 5);
    expect(result.cgst).toBe(25);
    expect(result.sgst).toBe(25);
    expect(result.total).toBe(1050);
  });

  it("correctly calculates 28% GST", () => {
    const result = calcGst(1000, 28);
    expect(result.cgst).toBe(140);
    expect(result.sgst).toBe(140);
    expect(result.total).toBe(1280);
  });

  it("GST on zero subtotal is zero", () => {
    const result = calcGst(0, 18);
    expect(result.cgst).toBe(0);
    expect(result.sgst).toBe(0);
    expect(result.total).toBe(0);
  });

  it("CGST + SGST equals total GST amount", () => {
    const result = calcGst(1234.56, 12);
    expect(result.cgst + result.sgst).toBeCloseTo(1234.56 * 0.12, 1);
  });

  it("grand total equals subtotal + CGST + SGST", () => {
    const subtotal = 750;
    const result = calcGst(subtotal, 18);
    expect(result.total).toBe(subtotal + result.cgst + result.sgst);
  });
});

describe("invoice number", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("peekInvoiceNumber does not increment counter", () => {
    const first = peekInvoiceNumber();
    const second = peekInvoiceNumber();
    expect(first).toBe(second);
  });

  it("nextInvoiceNumber increments on each call", () => {
    const before = peekInvoiceNumber();
    nextInvoiceNumber();
    const after = peekInvoiceNumber();
    const seqBefore = parseInt(before.split("-")[2]);
    const seqAfter = parseInt(after.split("-")[2]);
    expect(seqAfter).toBe(seqBefore + 1);
  });

  it("invoice number matches format INV-YYMMDD-NNN", () => {
    const num = peekInvoiceNumber();
    expect(num).toMatch(/^INV-\d{6}-\d{3}$/);
  });
});
