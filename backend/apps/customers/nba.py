"""Next-best-action rules: a retention playbook (pure; unit-tested). The first matching rule wins; every evaluated
signal is returned as the explanation, with the rule in plain words.

Inputs: churn risk band (model), customer value tier (top 20% / bottom 40% by CLV or past spend), lifecycle stage
(new / active / lapsed / lost), recent support tickets (inside the churn window) and the service history, plus the
RFM segment for customers the model calls low risk. Principles:

  * fix the problem before selling: a recent complaint gets a support follow-up, never a discount first;
  * spend effort where the value is: calls and personal offers only for top customers, automated email otherwise;
  * don't waste money on the lost: no order for a year -> cheap automated reactivation only;
  * offers are suggested defaults (shown as such in the UI); each business adjusts them to its margins.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from .retention import (
    DEFAULT_RULES,
    HIGH_CHURN,
    MEDIUM_CHURN,
    RetentionRules,
    lifecycle,
    parse_rules,
    service_problem,
    value_tier,
)

__all__ = ["ACTIONS", "HIGH_CHURN", "MEDIUM_CHURN", "churn_band", "decide", "org_rules", "value_percentiles"]
SERVICE_TICKETS = 3


@dataclass(frozen=True)
class Action:
    code: str
    title: str
    channel: str
    priority: str  # high | medium | low
    owner: str
    description: str  # what to do
    offer: str  # suggested incentive ("" = none)


ACTIONS: dict[str, Action] = {a.code: a for a in (
    Action("service_recovery", "Service recovery call", "Phone", "high", "Support team lead",
           "Call within 48 hours, solve the open complaint and confirm it is closed before offering anything.",
           "Goodwill credit only after the issue is solved"),
    Action("support_followup", "Support follow-up email", "Email", "medium", "Customer support",
           "Check that the recent ticket is really solved and ask for feedback; reply to every answer personally.", ""),
    Action("vip_retention_offer", "Account manager call", "Phone", "high", "Account manager",
           "Top customer at high risk: call personally, ask what changed and agree a tailored retention plan.",
           "Personal offer up to 15%, manager approved"),
    Action("apology_winback", "Apology + win-back offer", "Email + SMS", "high", "CRM / marketing",
           "Acknowledge the earlier service problems, say what was fixed and invite the customer back.",
           "10% off the next order, valid 14 days"),
    Action("second_purchase_offer", "Second-order offer", "Email + SMS", "high", "CRM / marketing",
           "One-time buyer drifting away: remind them of what they bought and give a reason to order again.",
           "Free delivery or 10% off the second order, 14 days"),
    Action("win_back_campaign", "Win-back campaign", "Email + SMS", "high", "CRM / marketing",
           "Time-limited win-back message with products related to past orders.", "10% off, valid 14 days"),
    Action("loyalty_checkin", "Loyalty check-in", "Email", "medium", "Account manager",
           "Valuable customer whose buying is slowing: thank them and give a service benefit rather than a discount.",
           "Early access or free delivery (no discount)"),
    Action("personalized_recommendation", "Personalised reminder", "Email / push", "medium", "CRM / marketing",
           "Reminder with products related to earlier orders, sent at the customer's usual buying time.", ""),
    Action("low_cost_reengagement", "Low-cost reactivation", "Email (automated)", "low", "CRM / marketing",
           "No order for over a year: add to the quarterly automated reactivation email; no sales time.",
           "Standard newsletter offer only"),
    Action("first_purchase_incentive", "First-order offer", "Email", "medium", "CRM / marketing",
           "Known contact without orders: welcome message with a first-order incentive.", "Welcome discount on the first order"),
    Action("loyalty_reward", "Loyalty reward + referral ask", "Email", "medium", "CRM / marketing",
           "Best customers: thank them with a loyalty reward and ask for a referral.", "Loyalty points or a gift"),
    Action("cross_sell", "Cross-sell", "Email", "medium", "CRM / marketing",
           "Loyal customers: recommend products that go with what they already buy.", ""),
    Action("membership_upsell", "Membership invite", "Email", "medium", "CRM / marketing",
           "Promising customers: invite them to a membership or bundle.", "Membership trial"),
    Action("onboarding_nurture", "Onboarding series", "Email", "low", "CRM / marketing (automated)",
           "New customers: guide them through the catalogue with an onboarding series.", ""),
    Action("reactivation_offer", "Reactivation offer", "SMS", "high", "CRM / marketing",
           "Previously valuable customers drifting away: send a reactivation offer.", "10% off, valid 14 days"),
    Action("nurture_newsletter", "Newsletter", "Email (automated)", "low", "CRM / marketing (automated)",
           "No strong signal: keep in the regular newsletter.", ""),
)}

RFM_ACTION = {
    "Champions": "loyalty_reward",
    "Loyal customers": "cross_sell",
    "Potential loyalists": "membership_upsell",
    "New customers": "onboarding_nurture",
    "Need attention": "personalized_recommendation",
    "At risk": "reactivation_offer",
    "Hibernating": "low_cost_reengagement",
}


def org_rules(raw: Any) -> RetentionRules:
    """Stored CustomerSettings.retention_rules -> rules; anything invalid in storage falls back to the defaults."""
    try:
        return parse_rules(raw, action_codes=ACTIONS, default_offers={c: a.offer for c, a in ACTIONS.items()})
    except ValueError:
        return DEFAULT_RULES


def churn_band(probability: float | None, rules: RetentionRules = DEFAULT_RULES) -> str | None:
    if probability is None:
        return None
    if probability >= rules.high_churn:
        return "high"
    return "medium" if probability >= rules.medium_churn else "low"


def value_percentiles(values: Mapping[Any, float]) -> dict[Any, float]:
    """key -> percentile rank in [0, 1] (ties share the lower rank; a single value is 1.0)."""
    if not values:
        return {}
    ordered = sorted(values.values())
    n = len(ordered)
    out = {}
    for key, v in values.items():
        below = sum(1 for x in ordered if x < v)
        out[key] = 1.0 if n == 1 else round(below / (n - 1), 4)
    return out


def _pick(*, band, tier, stage, order_count, ticket_count, recent_tickets, rfm_label,
          rules: RetentionRules = DEFAULT_RULES) -> tuple[str, str]:
    at_risk = band in ("high", "medium")
    if order_count <= 0:
        return "first_purchase_incentive", "no orders yet"
    if at_risk and recent_tickets > 0:
        if tier == "low":
            return "support_followup", "at risk with a support ticket inside the churn window, low value"
        return "service_recovery", "at risk with a support ticket inside the churn window"
    if at_risk and stage == "lost":
        return "low_cost_reengagement", f"at risk and no order for over {rules.lost_after_days} days"
    if band == "high" and tier == "high":
        return "vip_retention_offer", f"high churn risk and top {round((1 - rules.high_value_percentile) * 100)}% customer"
    if band == "high" and service_problem(ticket_count, order_count):
        return "apology_winback", "high churn risk with a history of service problems"
    if band == "high" and order_count == 1:
        return "second_purchase_offer", "high churn risk and only one order"
    if band == "high":
        return "win_back_campaign", f"churn risk >= {rules.high_churn:.0%}"
    if band == "medium" and tier == "high":
        return "loyalty_checkin", "medium churn risk and top customer"
    if band == "medium":
        return "personalized_recommendation", f"churn risk {rules.medium_churn:.0%}-{rules.high_churn:.0%}"
    if band == "low" and tier == "high":
        return "loyalty_reward", "low churn risk and top customer"
    if band == "low" and stage == "new":
        return "onboarding_nurture", "low churn risk, new customer"
    if rfm_label in RFM_ACTION:
        code = RFM_ACTION[rfm_label]
        if band == "low" and code in ("reactivation_offer", "low_cost_reengagement"):
            return "nurture_newsletter", f"rfm segment = {rfm_label} but the churn model says low risk"
        return code, f"rfm segment = {rfm_label}"
    return "nurture_newsletter", "default"


def decide(*, rfm_label: str | None, order_count: int, ticket_count: int = 0, churn_probability: float | None = None,
           clv_percentile: float | None = None, segments: Sequence[str] = (), value_percentile: float | None = None,
           recent_tickets: int = 0, recency_days: float | None = None, tenure_days: float | None = None,
           window_days: int = 90, rules: RetentionRules = DEFAULT_RULES) -> dict[str, Any]:
    """-> {action, title, channel, priority, owner, description, offer, rule, signals}.

    Value tier: the CLV percentile when a CLV model scored the customer, else `value_percentile` (past spend)."""
    band = churn_band(churn_probability, rules)
    pct = clv_percentile if clv_percentile is not None else value_percentile
    tier = value_tier(pct, rules)
    stage = lifecycle(order_count=order_count, recency_days=recency_days, tenure_days=tenure_days,
                      window_days=window_days, lost_after_days=rules.lost_after_days)
    signals = {"rfm_segment": rfm_label, "order_count": order_count, "ticket_count": ticket_count,
               "recent_tickets": recent_tickets, "churn_probability": churn_probability, "churn_band": band,
               "clv_percentile": clv_percentile, "value_percentile": pct, "value_tier": tier,
               "high_value": tier == "high", "lifecycle": stage, "recency_days": recency_days,
               "segments": list(segments)}
    code, rule = _pick(band=band, tier=tier, stage=stage, order_count=order_count, ticket_count=ticket_count,
                       recent_tickets=recent_tickets, rfm_label=rfm_label, rules=rules)
    a = ACTIONS[code]
    return {"action": a.code, "title": a.title, "channel": a.channel, "priority": a.priority, "owner": a.owner,
            "description": a.description, "offer": rules.offer(a.code, a.offer), "rule": rule, "signals": signals}
