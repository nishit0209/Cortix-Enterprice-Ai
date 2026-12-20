"""Churn report for the Customer 360 scoring page: GET /customers/churn-report.

Built only from what the latest churn scoring stored (CustomerScore rows: probability, risk band, the model's top
drivers, the features used) plus the latest next-best-action rows. Nothing is re-predicted here.

    churn_report(limit=200) -> {
        run, window_days, thresholds,
        totals: {scored, with_orders, no_orders, bands, expected_churners, avg_probability, spend_at_risk, spend_total},
        histogram: [{from, to, count}],                      customers with orders, 10 probability buckets
        reasons:   [{key, label, rule, customers, share}],   business reasons (retention.py) of high + medium risk
        reasons_coverage: {explained, at_risk},              at-risk customers with at least one true reason
        actions:   [{action, title, customers, priority, channel, owner, offer, description}]   playbook (nba.py)
        value_tiers: {high, medium, low},                    at-risk customers per value tier
        customers: [{profile_id, name, email, probability, band, value_tier, reasons: [{label, detail}], action,
                     action_owner, action_offer, monetary, order_count, recency_days, value_at_risk}]
    }

Reasons are facts checked on the customer's own numbers; the model's drivers only rank them.

Customers without any order are counted (`no_orders`) but left out of the charts and the list: the model has no
behaviour to go on for them, so their score says little.
"""

from __future__ import annotations

from collections import Counter
from typing import Any

from . import retention as R
from .models import CustomerProfile, CustomerScore, CustomerScoringRun
from .nba import org_rules

PRIORITY_ORDER = {"high": 0, "medium": 1, "low": 2}

BUCKETS = 10
REASONS_PER_CUSTOMER = 2
VALUE_TIERS = ("high", "medium", "low")


def _num(v: Any) -> float | None:
    try:
        return None if v is None else float(v)
    except (TypeError, ValueError):
        return None


def _latest(score_type: str) -> list[CustomerScore]:
    return list(CustomerScore.objects.filter(score_type=score_type).order_by("profile_id", "-scored_at")
                .distinct("profile_id"))


def churn_report(*, limit: int = 200) -> dict:
    from .scoring import run_payload
    from .services import get_settings

    settings = get_settings()
    current = org_rules(settings.retention_rules).as_dict()
    run = CustomerScoringRun.objects.filter(score_type="churn", status="succeeded").order_by("-finished_at").first()
    used = ((run.stats or {}).get("rules") if run else None) or R.DEFAULT_RULES.as_dict()  # older runs: defaults
    # every scoring run refreshes the next best actions, so the latest run of any kind holds the actions shown
    last = CustomerScoringRun.objects.filter(status="succeeded").order_by("-finished_at").first()
    last_rules = ((last.stats or {}).get("rules") if last else None) or R.DEFAULT_RULES.as_dict()
    base = {"run": run_payload(run) if run else None, "window_days": int(settings.churn_window_days),
            "thresholds": {"high": used["high_churn"], "medium": used["medium_churn"]},
            "rules_changed": bool(last) and last_rules != current}
    scores = [s for s in _latest("churn") if _num((s.value or {}).get("probability")) is not None]
    if not scores:
        return {**base, "totals": None, "histogram": [], "reasons": [], "reasons_coverage": None, "actions": [],
                "value_tiers": None, "customers": []}

    def feats(s: CustomerScore) -> dict:
        return (s.explanation or {}).get("features") or {}

    with_orders = [s for s in scores if (_num(feats(s).get("order_count")) or 0) > 0]
    bands = Counter((s.value or {}).get("risk_band") or "unknown" for s in with_orders)
    probs = [float(s.value["probability"]) for s in with_orders]
    spend = {s.profile_id: _num(feats(s).get("monetary")) or 0.0 for s in with_orders}
    at_risk = [s for s in with_orders if (s.value or {}).get("risk_band") in ("high", "medium")]

    window = base["window_days"]
    bench = R.benchmarks(feats(s) for s in with_orders)
    reasons_of = {s.profile_id: R.customer_reasons(feats(s), bench, window_days=window,
                                                   drivers=(s.explanation or {}).get("drivers") or [])
                  for s in with_orders}
    reason_counts: Counter = Counter(r["code"] for s in at_risk for r in reasons_of[s.profile_id])

    nba = {s.profile_id: s for s in _latest("next_best_action")}

    def action_of(pid) -> dict:
        return (nba[pid].value or {}) if pid in nba else {}

    def tier_of(pid) -> str | None:
        return (((nba[pid].explanation or {}).get("signals") or {}).get("value_tier")) if pid in nba else None

    action_counts: Counter = Counter()
    action_meta: dict[str, dict] = {}
    for s in at_risk:
        a = action_of(s.profile_id)
        if a.get("action"):
            action_counts[a["action"]] += 1
            action_meta[a["action"]] = a

    hist = [0] * BUCKETS
    for p in probs:
        hist[min(BUCKETS - 1, int(p * BUCKETS))] += 1

    top = sorted(with_orders, key=lambda s: -float(s.value["probability"]))[:max(1, min(int(limit), 1000))]
    profiles = {p.id: p for p in CustomerProfile.objects.filter(id__in=[s.profile_id for s in top])}
    customers = []
    for s in top:
        p = profiles.get(s.profile_id)
        f = feats(s)
        a = action_of(s.profile_id)
        prob = float(s.value["probability"])
        money = _num(f.get("monetary"))
        customers.append({
            "profile_id": str(s.profile_id), "name": p.display_name if p else None, "email": (p.email or None) if p else None,
            "probability": round(prob, 4), "band": s.value.get("risk_band"), "value_tier": tier_of(s.profile_id),
            "reasons": [{"label": r["label"], "detail": r["detail"]} for r in reasons_of[s.profile_id][:REASONS_PER_CUSTOMER]],
            "action": a.get("title"), "action_owner": a.get("owner"), "action_offer": a.get("offer") or None,
            "monetary": money, "order_count": _num(f.get("order_count")), "recency_days": _num(f.get("recency_days")),
            "value_at_risk": round(prob * (money or 0.0), 2),
        })

    n = len(with_orders)
    return {
        **base,
        "totals": {
            "scored": len(scores), "with_orders": n, "no_orders": len(scores) - n,
            "bands": {b: bands.get(b, 0) for b in ("high", "medium", "low")},
            "expected_churners": round(sum(probs)), "avg_probability": round(sum(probs) / n, 4) if n else None,
            "spend_at_risk": round(sum(spend[s.profile_id] for s in with_orders
                                       if (s.value or {}).get("risk_band") == "high"), 2),
            "spend_total": round(sum(spend.values()), 2),
        },
        "histogram": [{"from": round(i / BUCKETS, 2), "to": round((i + 1) / BUCKETS, 2), "count": c}
                      for i, c in enumerate(hist)],
        "reasons": [{"key": k, "label": R.REASONS[k].label, "rule": R.REASONS[k].rule, "customers": c,
                     "share": round(c / len(at_risk), 4)} for k, c in reason_counts.most_common()] if at_risk else [],
        "reasons_coverage": {"explained": sum(1 for s in at_risk if reasons_of[s.profile_id]), "at_risk": len(at_risk)},
        "actions": [{"action": k, "title": action_meta[k].get("title") or k, "customers": c,
                     "priority": action_meta[k].get("priority"), "channel": action_meta[k].get("channel"),
                     "owner": action_meta[k].get("owner"), "offer": action_meta[k].get("offer") or None,
                     "description": action_meta[k].get("description")}
                    for k, c in sorted(action_counts.items(), key=lambda kv: (PRIORITY_ORDER.get(
                        action_meta[kv[0]].get("priority"), 3), -kv[1]))],
        "value_tiers": {tier: sum(1 for s in at_risk if tier_of(s.profile_id) == tier) for tier in VALUE_TIERS},
        "customers": customers,
    }
