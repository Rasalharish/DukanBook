/**
 * upiParser.test.js
 * Tests for the UPI SMS regex parser. Run: npx vitest run
 */
import { describe, it, expect } from "vitest";
import { parseUpiSms, formatUpiSummary } from "../utils/upiParser";

describe("parseUpiSms", () => {
  it("returns null for empty string", () => {
    expect(parseUpiSms("")).toBeNull();
  });

  it("returns null for non-UPI SMS", () => {
    expect(parseUpiSms("Your OTP is 1234. Do not share.")).toBeNull();
  });

  it("returns null for null input", () => {
    expect(parseUpiSms(null)).toBeNull();
  });

  it("parses HDFC credit SMS", () => {
    const sms = "Dear Customer, Rs.500.00 credited to your HDFC Bank Account XXXX1234 by UPI Ref No 123456789012 on 12-09-26.";
    const result = parseUpiSms(sms);
    expect(result).not.toBeNull();
    expect(result.amount).toBe(500);
    expect(result.direction).toBe("credit");
    expect(result.upiRef).toBe("123456789012");
  });

  it("parses SBI debit SMS", () => {
    const sms = "Your SBI Account XXXX5678 is debited by Rs.1200 on 13-09-26. UPI Ref No. 987654321098.";
    const result = parseUpiSms(sms);
    expect(result).not.toBeNull();
    expect(result.amount).toBe(1200);
    expect(result.direction).toBe("debit");
    expect(result.upiRef).toBe("987654321098");
  });

  it("handles amount with comma separators", () => {
    const sms = "Rs.1,500.00 credited to your account via UPI. Ref No 111222333444.";
    const result = parseUpiSms(sms);
    expect(result).not.toBeNull();
    expect(result.amount).toBe(1500);
  });

  it("handles rupee symbol", () => {
    const sms = "Rs.750 credited to your account via UPI Ref No 555666777888.";
    const result = parseUpiSms(sms);
    expect(result).not.toBeNull();
    expect(result.amount).toBe(750);
    expect(result.direction).toBe("credit");
  });

  it("handles decimal amounts", () => {
    const sms = "Rs.99.50 debited from your account via UPI Ref 123456789.";
    const result = parseUpiSms(sms);
    expect(result).not.toBeNull();
    expect(result.amount).toBe(99.5);
  });

  it("defaults direction to credit when ambiguous", () => {
    const today = new Date().toISOString().slice(0, 10);
    const sms = "UPI transaction of Rs.500 processed. UPI Ref 999888777.";
    const result = parseUpiSms(sms);
    expect(result).not.toBeNull();
    expect(result.direction).toBe("credit");
  });

  it("falls back to today for missing date", () => {
    const today = new Date().toISOString().slice(0, 10);
    const sms = "Rs.200 credited via UPI Ref 123456789012.";
    const result = parseUpiSms(sms);
    expect(result.date).toBe(today);
  });

  it("always returns string upiRef", () => {
    const sms = "Rs.100 credited via UPI.";
    const result = parseUpiSms(sms);
    expect(typeof result.upiRef).toBe("string");
  });
});

describe("formatUpiSummary", () => {
  it("formats credit correctly", () => {
    const parsed = { direction: "credit", amount: 500, merchantName: "rahul@paytm" };
    expect(formatUpiSummary(parsed)).toBe("Received ₹500 from rahul@paytm via UPI");
  });

  it("formats debit correctly", () => {
    const parsed = { direction: "debit", amount: 250, merchantName: "shop@upi" };
    expect(formatUpiSummary(parsed)).toBe("Paid ₹250 to shop@upi via UPI");
  });

  it("returns empty string for null", () => {
    expect(formatUpiSummary(null)).toBe("");
  });
});
