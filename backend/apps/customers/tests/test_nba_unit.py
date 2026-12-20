"""Next-best-action playbook and retention rules (pure)."""

import pytest

from apps.customers import nba, retention

BASE = {"rfm_label": "Loyal customers", "order_count": 5, "recency_days": 120, "tenure_days": 700}


@pytest.mark.parametrize(("kwargs", "action"), [
    # fix the problem first: a recent ticket while at risk
    ({**BASE, "churn_probability": 0.7, "recent_tickets": 1, "value_percentile": 0.5}, "service_recovery"),
    ({**BASE, "churn_probability": 0.5, "recent_tickets": 2, "value_percentile": 0.1}, "support_followup"),
    # old tickets alone no longer trigger a phone call
    ({**BASE, "churn_probability": 0.7, "ticket_count": 4, "value_percentile": 0.5}, "apology_winback"),
    # lost for over a year: cheap automated reactivation, even for a valuable customer
    ({**BASE, "churn_probability": 0.9, "recency_days": 500, "value_percentile": 0.95}, "low_cost_reengagement"),
    ({**BASE, "churn_probability": 0.8, "clv_percentile": 0.9}, "vip_retention_offer"),
    ({**BASE, "churn_probability": 0.8, "value_percentile": 0.85}, "vip_retention_offer"),
    ({**BASE, "order_count": 1, "churn_probability": 0.8, "value_percentile": 0.3}, "second_purchase_offer"),
    ({**BASE, "churn_probability": 0.65, "value_percentile": 0.5}, "win_back_campaign"),
    ({**BASE, "churn_probability": 0.4, "value_percentile": 0.9}, "loyalty_checkin"),
    ({**BASE, "churn_probability": 0.4, "value_percentile": 0.5}, "personalized_recommendation"),
    ({**BASE, "churn_probability": 0.1, "value_percentile": 0.9}, "loyalty_reward"),
    ({**BASE, "order_count": 1, "tenure_days": 30, "recency_days": 30, "churn_probability": 0.1,
      "value_percentile": 0.5}, "onboarding_nurture"),
    ({"rfm_label": None, "order_count": 0}, "first_purchase_incentive"),
    # no churn model yet: the RFM segment decides
    ({"rfm_label": "Champions", "order_count": 9}, "loyalty_reward"),
    ({"rfm_label": "Loyal customers", "order_count": 4}, "cross_sell"),
    ({"rfm_label": "At risk", "order_count": 3}, "reactivation_offer"),
    ({"rfm_label": "Hibernating", "order_count": 1}, "low_cost_reengagement"),
    # the model says low risk: no reactivation spend on an RFM "At risk" customer
    ({"rfm_label": "At risk", "order_count": 3, "churn_probability": 0.1, "value_percentile": 0.5}, "nurture_newsletter"),
    ({"rfm_label": None, "order_count": 2}, "nurture_newsletter"),
])
def test_playbook(kwargs, action):
    out = nba.decide(**kwargs)
    assert out["action"] == action, out["rule"]
    assert out["title"] and out["owner"] and out["channel"] and out["priority"] in ("high", "medium", "low")
    assert out["rule"] and out["signals"]["order_count"] == kwargs["order_count"]


def test_every_rfm_label_has_an_action():
    from apps.customers.matching import RFM_LABELS

    assert set(RFM_LABELS) <= set(nba.RFM_ACTION)


def test_churn_band_and_percentiles():
    assert nba.churn_band(None) is None
    assert [nba.churn_band(p) for p in (0.1, 0.4, 0.9)] == ["low", "medium", "high"]
    assert nba.value_percentiles({"a": 10.0, "b": 20.0, "c": 30.0}) == {"a": 0.0, "b": 0.5, "c": 1.0}
    assert nba.value_percentiles({"a": 5.0}) == {"a": 1.0}
    assert nba.value_percentiles({}) == {}


def test_value_tier_and_lifecycle():
    assert [retention.value_tier(p) for p in (None, 0.1, 0.5, 0.85)] == [None, "low", "medium", "high"]
    lc = retention.lifecycle
    assert lc(order_count=0, recency_days=None, tenure_days=10, window_days=90) == "prospect"
    assert lc(order_count=3, recency_days=400, tenure_days=900, window_days=90) == "lost"
    assert lc(order_count=3, recency_days=120, tenure_days=900, window_days=90) == "lapsed"
    assert lc(order_count=1, recency_days=20, tenure_days=40, window_days=90) == "new"
    assert lc(order_count=4, recency_days=20, tenure_days=400, window_days=90) == "active"


BENCH = {"orders_per_year": 3.0, "low_spend": 1500.0}


def test_reasons_are_true_facts_only():
    f = {"order_count": 1, "recency_days": 693, "tenure_days": 900, "ticket_count": 0, "monetary": 10846.98}
    out = retention.customer_reasons(f, BENCH, window_days=90)
    assert [r["code"] for r in out] == ["inactive", "one_time_buyer"]
    assert out[0]["detail"] == "No order for 693 days"
    # an active customer with normal spend has no reasons, whatever the model's drivers say
    active = {"order_count": 6, "recency_days": 10, "tenure_days": 800, "ticket_count": 0, "monetary": 9000}
    drivers = [{"feature": "avg_order_value", "contribution": 0.9}, {"feature": "recency_days", "contribution": 0.5}]
    assert retention.customer_reasons(active, BENCH, window_days=90, drivers=drivers) == []
    assert retention.customer_reasons({"order_count": 0}, BENCH, window_days=90) == []


def test_reasons_collapse_related_drivers_and_follow_their_strength():
    f = {"order_count": 2, "recency_days": 200, "tenure_days": 600, "ticket_count": 4, "monetary": 900}
    plain = retention.customer_reasons(f, BENCH, window_days=90)
    assert [r["code"] for r in plain] == ["service_problems", "inactive", "buys_rarely", "low_spend"]
    assert plain[0]["detail"] == "4 support tickets for 2 orders" and plain[3]["detail"] == "₹900 spent in total"
    assert plain[2]["detail"] == "2 orders in 1.6 years (about once a year). A typical customer orders 3 times a year"
    drivers = [{"feature": "recency_days", "contribution": 0.6}, {"feature": "days_since_last_event", "contribution": 0.3},
               {"feature": "rfm_r", "contribution": 0.2}, {"feature": "monetary", "contribution": 0.4},
               {"feature": "ticket_count", "contribution": -0.5}]
    ranked = [r["code"] for r in retention.customer_reasons(f, BENCH, window_days=90, drivers=drivers)]
    assert ranked == ["inactive", "low_spend", "service_problems", "buys_rarely"]
    assert ranked.count("inactive") == 1  # three recency drivers -> one reason


def test_buys_rarely_compares_orders_per_year_not_lifetime_orders():
    # 4 orders in 6 months is frequent (8 a year), even though 4 is below a typical lifetime count
    recent = {"order_count": 4, "recency_days": 20, "tenure_days": 180, "ticket_count": 0, "monetary": 9000}
    assert retention.customer_reasons(recent, BENCH, window_days=90) == []
    # 4 orders in 4 years is rare (once a year vs 3 a year)
    old = {**recent, "tenure_days": 1460}
    assert [r["code"] for r in retention.customer_reasons(old, BENCH, window_days=90)] == ["buys_rarely"]
    # a brand-new customer's rate uses at least 3 months, so 2 orders in 10 days is not 73 a year
    assert retention.orders_per_year(2, 10) == 2 / (90 / 365)
    assert [retention.frequency(x) for x in (0.4, 1.0, 2.0, 2.6, 12)] == [
        "once every 30 months", "once a year", "twice a year", "about 3 times a year", "12 times a year"]


def test_new_customer_reason_replaces_one_time_buyer():
    f = {"order_count": 1, "recency_days": 30, "tenure_days": 45, "ticket_count": 0, "monetary": 5000}
    out = retention.customer_reasons(f, BENCH, window_days=90)
    assert [r["code"] for r in out] == ["new_customer"] and "45 days ago" in out[0]["detail"]


def test_benchmarks_use_customers_with_orders():
    rows = [{"order_count": 0, "monetary": 0, "tenure_days": 100},
            {"order_count": 2, "monetary": 100, "tenure_days": 365}, {"order_count": 4, "monetary": 400, "tenure_days": 365},
            {"order_count": 6, "monetary": 900, "tenure_days": 365}, {"order_count": 8, "monetary": 1600, "tenure_days": 365}]
    b = retention.benchmarks(rows)
    assert b["orders_per_year"] == 5 and b["low_spend"] == 400


DEFAULT_OFFERS = {c: a.offer for c, a in nba.ACTIONS.items()}


def _rules(**raw):
    return retention.parse_rules(raw, action_codes=nba.ACTIONS, default_offers=DEFAULT_OFFERS)


def test_org_rules_change_bands_tiers_lifecycle_and_offers():
    rules = _rules(high_churn=0.75, medium_churn=0.5, high_value_percentile=0.9, low_value_percentile=0.2,
                   lost_after_days=180, offers={"win_back_campaign": "  15% off,   7 days "})
    assert [nba.churn_band(p, rules) for p in (0.45, 0.6, 0.8)] == ["low", "medium", "high"]
    assert [retention.value_tier(p, rules) for p in (0.1, 0.85, 0.95)] == ["low", "medium", "high"]
    # 0.65 is "high" by default but "medium" with these rules
    assert nba.decide(**{**BASE, "churn_probability": 0.65, "value_percentile": 0.5})["action"] == "win_back_campaign"
    out = nba.decide(**{**BASE, "churn_probability": 0.65, "value_percentile": 0.5}, rules=rules)
    assert out["action"] == "personalized_recommendation" and "50%-75%" in out["rule"]
    # lost after 180 days instead of 365
    lost = nba.decide(**{**BASE, "churn_probability": 0.9, "recency_days": 200, "value_percentile": 0.95}, rules=rules)
    assert lost["action"] == "low_cost_reengagement" and "180 days" in lost["rule"]
    # a custom offer replaces the default; an empty one means "no incentive"
    hi = nba.decide(**{**BASE, "churn_probability": 0.8, "value_percentile": 0.5}, rules=rules)
    assert hi["action"] == "win_back_campaign" and hi["offer"] == "15% off, 7 days"
    none = _rules(offers={"win_back_campaign": ""})
    assert nba.decide(**{**BASE, "churn_probability": 0.8, "value_percentile": 0.5}, rules=none)["offer"] == ""


@pytest.mark.parametrize("raw", [
    {"high_churn": 0.3, "medium_churn": 0.4},          # medium must be below high
    {"high_churn": 1.0},                                # strictly inside (0, 1)
    {"high_churn": "lots"},
    {"high_churn": True},
    {"low_value_percentile": 0.9},                      # low cut-off must be below the top cut-off
    {"lost_after_days": 10},
    {"lost_after_days": 90.5},
    {"offers": {"not_an_action": "x"}},
    {"offers": {"win_back_campaign": 5}},
    {"offers": {"win_back_campaign": "x" * 201}},
    {"offers": ["x"]},
    {"surprise": 1},
    "not an object",
])
def test_bad_rules_are_rejected(raw):
    with pytest.raises(ValueError):
        retention.parse_rules(raw, action_codes=nba.ACTIONS, default_offers=DEFAULT_OFFERS)


def test_stored_rules_fall_back_to_defaults_and_drop_default_offers():
    assert nba.org_rules(None) == retention.DEFAULT_RULES
    assert nba.org_rules({"high_churn": 2}) == retention.DEFAULT_RULES  # corrupt storage never breaks scoring
    kept = _rules(offers={"win_back_campaign": DEFAULT_OFFERS["win_back_campaign"]})
    assert kept.offers == {}
