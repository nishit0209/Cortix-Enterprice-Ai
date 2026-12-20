import { describe, expect, it } from "vitest";
import { explainProductMatch, priceGap } from "./match-explain";

const rec = (brand: string, price: number, qty: [number, string] = [1, "pair"]) => ({
  normalized: { brand: brand.toLowerCase(), brand_display: brand, price, quantity: qty },
  attributes: { price },
});

describe("explainProductMatch", () => {
  it("names the price gap when only the price differs (the review-queue case)", () => {
    const e = explainProductMatch({ name: 1, size: 1, brand: 1, price: 0.4559, sku: null, rules: [] }, rec("Sahyadri", 3220.9), rec("Sahyadri", 2338.33));
    expect(e.signals.map((s) => [s.key, s.tone])).toEqual([["name", "same"], ["brand", "same"], ["size", "same"], ["sku", "unknown"], ["price", "different"]]);
    expect(e.signals.find((s) => s.key === "price")?.text).toBe("Price differs 27% (₹3,220.9 vs ₹2,338.33)");
    expect(e.signals.find((s) => s.key === "brand")?.text).toBe("Same brand (Sahyadri)");
    expect(e.hint).toMatch(/except the price/);
    expect(e.priceGap).toBeCloseTo(0.274, 3);
  });

  it("flags a different pack size and brand as strong 'different' signals", () => {
    const e = explainProductMatch({ name: 0.9, size: 0, brand: 0, price: 1, sku: null }, rec("Sunrise", 100, [500, "g"]), rec("Ganga", 100, [1000, "g"]));
    expect(e.signals.find((s) => s.key === "size")?.text).toBe("Different pack size (500 g vs 1000 g)");
    expect(e.signals.find((s) => s.key === "brand")?.tone).toBe("different");
    expect(e.hint).toMatch(/almost always means different products/);
  });

  it("treats a small price gap as agreeing and handles missing data", () => {
    expect(priceGap(100, 95)).toBeCloseTo(0.05);
    expect(priceGap(null, 95)).toBeNull();
    const e = explainProductMatch({ name: 0.97, size: 1, brand: 1, sku: 1 }, rec("Sunrise", 100), rec("Sunrise", 96));
    expect(e.signals.find((s) => s.key === "price")?.text).toBe("Similar price (4% apart)");
    expect(e.hint).toMatch(/likely the same product/);
    const missing = explainProductMatch({}, null, null);
    expect(missing.signals.every((s) => s.tone === "unknown")).toBe(true);
  });
});
