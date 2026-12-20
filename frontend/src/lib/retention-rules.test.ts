import { describe, expect, it } from "vitest";
import { formToRules, rulesToForm, type RetentionAction, type RetentionRules } from "./retention-rules";

const DEFAULTS: RetentionRules = { high_churn: 0.6, medium_churn: 0.35, high_value_percentile: 0.8, low_value_percentile: 0.4, lost_after_days: 365, offers: {} };
const ACTIONS: RetentionAction[] = [
  { code: "win_back_campaign", title: "Win-back campaign", priority: "high", owner: "CRM", channel: "Email", default_offer: "10% off, valid 14 days" },
  { code: "cross_sell", title: "Cross-sell", priority: "medium", owner: "CRM", channel: "Email", default_offer: "" },
];

describe("retention rules form", () => {
  it("shows fractions as business percentages and round-trips", () => {
    const f = rulesToForm({ ...DEFAULTS, offers: { cross_sell: "Free gift" } }, ACTIONS);
    expect(f).toMatchObject({ high: "60", medium: "35", topShare: "20", lowShare: "40", lostDays: "365" });
    expect(f.offers).toEqual({ win_back_campaign: "10% off, valid 14 days", cross_sell: "Free gift" });
    const back = formToRules(f);
    expect("rules" in back && back.rules).toEqual({ ...DEFAULTS, offers: { win_back_campaign: "10% off, valid 14 days", cross_sell: "Free gift" } });
  });

  it("rejects the same mistakes the server rejects", () => {
    const f = rulesToForm(DEFAULTS, ACTIONS);
    expect(formToRules({ ...f, medium: "70" })).toEqual({ error: "Medium risk must start below high risk." });
    expect(formToRules({ ...f, high: "100" })).toHaveProperty("error");
    expect(formToRules({ ...f, high: "" })).toHaveProperty("error");
    expect(formToRules({ ...f, topShare: "70", lowShare: "40" })).toHaveProperty("error");
    expect(formToRules({ ...f, lostDays: "10" })).toHaveProperty("error");
    expect(formToRules({ ...f, lostDays: "90.5" })).toHaveProperty("error");
    expect(formToRules({ ...f, offers: { cross_sell: "x".repeat(201) } })).toHaveProperty("error");
  });
});
