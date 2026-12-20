/** Retention playbook settings (`CustomerSettings.retention_rules`, apps/customers/retention.py) as an editable form.
 * The form speaks in the words a business uses ("top 20% of customers", "60% churn risk"); the API stores fractions. */

export interface RetentionRules {
  high_churn: number;
  medium_churn: number;
  high_value_percentile: number;
  low_value_percentile: number;
  lost_after_days: number;
  offers: Record<string, string>;
}

export interface RetentionAction {
  code: string;
  title: string;
  priority: string;
  owner: string;
  channel: string;
  default_offer: string;
}

export interface RetentionForm {
  high: string; // % churn risk at or above = high
  medium: string; // % at or above = medium
  topShare: string; // top N% of customers by value = top customers
  lowShare: string; // bottom N% = low value
  lostDays: string;
  offers: Record<string, string>; // effective offer text per action
}

const pct = (v: number) => String(Math.round(v * 1000) / 10);

export function rulesToForm(r: RetentionRules, actions: RetentionAction[]): RetentionForm {
  return {
    high: pct(r.high_churn),
    medium: pct(r.medium_churn),
    topShare: pct(1 - r.high_value_percentile),
    lowShare: pct(r.low_value_percentile),
    lostDays: String(r.lost_after_days),
    offers: Object.fromEntries(actions.map((a) => [a.code, r.offers[a.code] ?? a.default_offer])),
  };
}

function num(s: string): number {
  return s.trim() === "" ? Number.NaN : Number(s);
}

/** Validates the form (same rules as the server) -> the PATCH body, or a message. */
export function formToRules(f: RetentionForm): { rules: RetentionRules } | { error: string } {
  const high = num(f.high);
  const medium = num(f.medium);
  const top = num(f.topShare);
  const low = num(f.lowShare);
  const lost = num(f.lostDays);
  if (![high, medium].every((v) => Number.isFinite(v) && v > 0 && v < 100)) return { error: "Risk thresholds must be between 0% and 100%." };
  if (medium >= high) return { error: "Medium risk must start below high risk." };
  if (![top, low].every((v) => Number.isFinite(v) && v > 0 && v < 100)) return { error: "Customer shares must be between 0% and 100%." };
  if (top + low >= 100) return { error: "Top customers and low-value customers overlap: their shares must add up to less than 100%." };
  if (!Number.isInteger(lost) || lost < 30 || lost > 3650) return { error: "\u201cLost after\u201d must be a whole number of days from 30 to 3650." };
  const long = Object.entries(f.offers).find(([, v]) => v.length > 200);
  if (long) return { error: "An offer can be at most 200 characters." };
  const round4 = (v: number) => Math.round(v * 10000) / 10000;
  return {
    rules: {
      high_churn: round4(high / 100),
      medium_churn: round4(medium / 100),
      high_value_percentile: round4(1 - top / 100),
      low_value_percentile: round4(low / 100),
      lost_after_days: lost,
      offers: Object.fromEntries(Object.entries(f.offers).map(([k, v]) => [k, v.trim()])),
    },
  };
}
