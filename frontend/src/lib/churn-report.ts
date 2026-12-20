/**
 * Pure helpers for the Customer 360 churn report (no React): money in Indian units, risk-band metadata, the
 * one-sentence summary, filtering and CSV export of the at-risk customer list.
 */

import type { ChurnReport, ChurnReportCustomer, RiskBand, ValueTier } from "@/lib/queries/customers";

/** ₹ in Indian units: ₹2.8 Cr, ₹27.95 L, ₹45,000. */
export function formatInr(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1e7) return `${sign}₹${trim(abs / 1e7)} Cr`;
  if (abs >= 1e5) return `${sign}₹${trim(abs / 1e5)} L`;
  return `${sign}₹${Math.round(abs).toLocaleString("en-IN")}`;
}

function trim(n: number): string {
  return n.toFixed(2).replace(/\.?0+$/, "");
}

export const BAND_META: Record<RiskBand, { label: string; short: string; tone: "danger" | "warning" | "success"; color: string }> = {
  high: { label: "Likely to churn", short: "High", tone: "danger", color: "var(--danger)" },
  medium: { label: "Watch list", short: "Medium", tone: "warning", color: "var(--warning)" },
  low: { label: "Likely to stay", short: "Low", tone: "success", color: "var(--success)" },
};

/** Band of a probability with the report's thresholds (used to colour histogram buckets by their midpoint). */
export function bandOf(probability: number, thresholds: { high: number; medium: number }): RiskBand {
  if (probability >= thresholds.high) return "high";
  return probability >= thresholds.medium ? "medium" : "low";
}

/** 0..1 as a percent that never rounds a near-certain value to a flat 100% or 0% (0.9992 -> "99.9%"). */
export function formatRiskShare(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const pct = value * 100;
  if (pct > 0 && pct < 1) return `${pct.toFixed(1)}%`;
  if (pct > 99 && pct < 100) return `${Math.min(99.9, Math.floor(pct * 10) / 10).toFixed(1)}%`;
  return `${Math.round(pct)}%`;
}

export function share(part: number, whole: number): number {
  return whole > 0 ? part / whole : 0;
}

/** "About 251 of 730 customers with orders are expected to stop ordering in the next 90 days." */
export function summarySentence(report: ChurnReport): string | null {
  const t = report.totals;
  if (!t || t.with_orders === 0) return null;
  return (
    `About ${t.expected_churners.toLocaleString("en-IN")} of ${t.with_orders.toLocaleString("en-IN")} customers with orders ` +
    `are expected to stop ordering in the next ${report.window_days} days.`
  );
}

export type BandFilter = "at_risk" | RiskBand | "all";
export type SortMode = "risk" | "value";

export const TIER_LABEL: Record<ValueTier, string> = { high: "Top customer", medium: "Mid value", low: "Low value" };

export function filterCustomers(rows: ChurnReportCustomer[], band: BandFilter, search: string, sort: SortMode = "risk"): ChurnReportCustomer[] {
  const q = search.trim().toLowerCase();
  const out = rows.filter((r) => {
    if (band === "at_risk" && r.band !== "high" && r.band !== "medium") return false;
    if (band !== "at_risk" && band !== "all" && r.band !== band) return false;
    if (!q) return true;
    return (r.name ?? "").toLowerCase().includes(q) || (r.email ?? "").toLowerCase().includes(q);
  });
  // "value": the spend most likely to be lost first (probability x past spend)
  return sort === "value" ? [...out].sort((a, b) => b.value_at_risk - a.value_at_risk) : out;
}

/** One CSV cell. Text from imported data that starts like a formula (= + - @, tab, CR) is prefixed with ' so
 * Excel / Sheets show it as text instead of running it (CSV formula injection); numbers are left as numbers. */
export const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV of the visible rows, for a marketing or call-centre list. */
export function customersCsv(rows: ChurnReportCustomer[]): string {
  const head = ["name", "email", "churn_probability", "risk", "value", "reasons", "recommended_action", "owner", "suggested_offer",
    "total_spend_inr", "orders", "days_since_last_order"];
  const lines = rows.map((r) =>
    [r.name, r.email, r.probability, r.band, r.value_tier, r.reasons.map((x) => x.detail).join("; "), r.action, r.action_owner,
      r.action_offer, r.monetary, r.order_count, r.recency_days]
      .map(csvCell)
      .join(","),
  );
  return [head.join(","), ...lines].join("\n");
}
