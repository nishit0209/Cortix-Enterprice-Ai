import { describe, expect, it } from "vitest";
import { bandOf, customersCsv, filterCustomers, formatInr, formatRiskShare, summarySentence } from "./churn-report";
import type { ChurnReport, ChurnReportCustomer } from "@/lib/queries/customers";

const row = (over: Partial<ChurnReportCustomer>): ChurnReportCustomer => ({
  profile_id: "p", name: "Aarav Patel", email: "aarav@example.com", probability: 0.9, band: "high", value_tier: "medium",
  reasons: [{ label: "Stopped ordering", detail: "No order for 300 days" }], action: "Win-back campaign",
  action_owner: "CRM / marketing", action_offer: "10% off, valid 14 days", monetary: 1000, order_count: 2, recency_days: 300,
  value_at_risk: 900, ...over,
});

describe("churn report helpers", () => {
  it("formats rupees in Indian units", () => {
    expect(formatInr(27012317.07)).toBe("₹2.7 Cr");
    expect(formatInr(2795875.44)).toBe("₹27.96 L");
    expect(formatInr(45000)).toBe("₹45,000");
    expect(formatInr(null)).toBe("—");
  });

  it("never shows a near-certain risk as a flat 100% or 0%", () => {
    expect(formatRiskShare(0.9992)).toBe("99.9%");
    expect(formatRiskShare(0.004)).toBe("0.4%");
    expect(formatRiskShare(0.54)).toBe("54%");
    expect(formatRiskShare(1)).toBe("100%");
  });

  it("bands probabilities with the report thresholds", () => {
    const t = { high: 0.6, medium: 0.35 };
    expect(bandOf(0.65, t)).toBe("high");
    expect(bandOf(0.35, t)).toBe("medium");
    expect(bandOf(0.05, t)).toBe("low");
  });

  it("writes the summary sentence only when there are customers with orders", () => {
    const base = { window_days: 90, totals: { expected_churners: 251, with_orders: 730 } } as unknown as ChurnReport;
    expect(summarySentence(base)).toBe("About 251 of 730 customers with orders are expected to stop ordering in the next 90 days.");
    expect(summarySentence({ ...base, totals: null })).toBeNull();
  });

  it("filters by band and search", () => {
    const rows = [row({ profile_id: "a" }), row({ profile_id: "b", band: "medium", name: "Meera" }), row({ profile_id: "c", band: "low" })];
    expect(filterCustomers(rows, "at_risk", "").map((r) => r.profile_id)).toEqual(["a", "b"]);
    expect(filterCustomers(rows, "low", "").map((r) => r.profile_id)).toEqual(["c"]);
    expect(filterCustomers(rows, "all", "meera").map((r) => r.profile_id)).toEqual(["b"]);
  });

  it("sorts by the spend most likely to be lost", () => {
    const rows = [row({ profile_id: "a", value_at_risk: 100 }), row({ profile_id: "b", value_at_risk: 5000 })];
    expect(filterCustomers(rows, "all", "", "value").map((r) => r.profile_id)).toEqual(["b", "a"]);
    expect(filterCustomers(rows, "all", "", "risk").map((r) => r.profile_id)).toEqual(["a", "b"]);
  });

  it("exports a CSV with quoted cells", () => {
    const csv = customersCsv([row({ name: 'Patel, "A"', reasons: [{ label: "Buys rarely", detail: "2 orders" }, { label: "Low spend", detail: "₹900 spent" }] })]);
    const [head, line] = csv.split("\n");
    expect(head.startsWith("name,email,churn_probability,risk,value")).toBe(true);
    expect(line).toBe('"Patel, ""A""",aarav@example.com,0.9,high,medium,2 orders; ₹900 spent,Win-back campaign,CRM / marketing,"10% off, valid 14 days",1000,2,300');
  });
});

describe("csvCell", () => {
  it("neutralises formulas from imported text but keeps numbers", async () => {
    const { csvCell } = await import("./churn-report");
    expect(csvCell("=HYPERLINK(\"http://x\",\"a\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\",\"\"a\"\")\"");
    expect(csvCell("+91 98765")).toBe("'+91 98765");
    expect(csvCell("@sum(A1)")).toBe("'@sum(A1)");
    expect(csvCell("-2+3")).toBe("'-2+3");
    expect(csvCell(-12.5)).toBe("-12.5");
    expect(csvCell("Asha, Patel")).toBe("\"Asha, Patel\"");
    expect(csvCell(null)).toBe("");
  });
});
