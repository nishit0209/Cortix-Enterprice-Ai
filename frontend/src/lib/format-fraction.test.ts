import { describe, expect, it } from "vitest";
import { formatFraction, formatPercent } from "./utils";

describe("formatFraction", () => {
  it("shows a 0–1 score as a percentage", () => {
    expect(formatFraction(0.83)).toBe("83%");
    expect(formatFraction(0.8)).toBe("80%"); // the match review used to print "1%" here
    expect(formatFraction(1)).toBe("100%");
    expect(formatFraction(0.1234, 1)).toBe("12.3%");
  });
  it("keeps missing values as a dash and leaves formatPercent for 0–100 values", () => {
    expect(formatFraction(null)).toBe("—");
    expect(formatPercent(42)).toBe("42%");
  });
});
