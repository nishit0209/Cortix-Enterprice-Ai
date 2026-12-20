import { describe, expect, it } from "vitest";
import { aliasesToText, settingsError, textToAliases, weightShares } from "./products";

const W = { name: 0.4, sku: 0.2, size: 0.15, price: 0.15, brand: 0.1 };

describe("product matching settings helpers", () => {
  it("accepts the defaults and rejects broken thresholds", () => {
    expect(settingsError(0.9, 0.75, W)).toBeNull();
    expect(settingsError(0.75, 0.9, W)).toMatch(/below the auto-merge/);
    expect(settingsError(1.2, 0.75, W)).toMatch(/at most 100%/);
    expect(settingsError(0.9, 0, W)).not.toBeNull();
    expect(settingsError(Number.NaN, 0.75, W)).toBe("Enter both thresholds.");
  });

  it("rejects out-of-range or all-zero weights", () => {
    expect(settingsError(0.9, 0.75, { ...W, price: 11 })).toMatch(/0 to 10/);
    expect(settingsError(0.9, 0.75, { ...W, price: Number.NaN })).toMatch(/0 to 10/);
    expect(settingsError(0.9, 0.75, { name: 0, sku: 0, size: 0, price: 0, brand: 0 })).toMatch(/above 0/);
  });

  it("shows weights as shares of the score", () => {
    expect(weightShares(W)).toEqual({ name: 40, sku: 20, size: 15, price: 15, brand: 10 });
    expect(weightShares({ a: 2, b: 1, c: 1 })).toEqual({ a: 50, b: 25, c: 25 });
    expect(weightShares({ a: 0, b: 0 })).toEqual({ a: 0, b: 0 });
  });

  it("round-trips brand aliases and reports bad lines", () => {
    const text = aliasesToText({ "Sahyadri Ltd": "Sahyadri", Konark: "Konark Foods" });
    expect(textToAliases(text)).toEqual({ aliases: { "Sahyadri Ltd": "Sahyadri", Konark: "Konark Foods" }, bad: [] });
    expect(textToAliases("A = B\n\nnope\n= x\nC=D")).toEqual({ aliases: { A: "B", C: "D" }, bad: [3, 4] });
  });
});
