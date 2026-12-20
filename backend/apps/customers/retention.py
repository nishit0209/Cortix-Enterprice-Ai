"""Retention rules (pure, unit-tested): customer value tier, lifecycle stage and the plain business reasons behind a
churn risk. Used by the next-best-action rules (`nba.decide`) and the churn report.

Reasons are FACTS about the customer, never guesses: each one has a rule that must be true on the customer's own
numbers (e.g. "No order for 693 days" needs recency > the churn window). The model's drivers only decide the ORDER in
which true reasons are shown, so related model features (recency_days, days_since_last_event, rfm_r) collapse into
one reason instead of three.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass, field
from statistics import median
from typing import Any

HIGH_CHURN = 0.6  # churn probability at or above: high risk
MEDIUM_CHURN = 0.35  # at or above (and below HIGH_CHURN): medium risk
HIGH_VALUE_PERCENTILE = 0.8  # top 20% of customers by value
LOW_VALUE_PERCENTILE = 0.4  # bottom 40%
LOST_AFTER_DAYS = 365  # no order for a year: treat as lost, re-engage cheaply
SERVICE_TICKETS = 3  # 3+ tickets ever, or 2+ tickets and at least one per order, is a service problem
RARE_BUYER_SHARE = 0.5  # "buys rarely" = orders per year at most half of the typical customer's
MIN_TENURE_DAYS = 90  # order rates use at least 3 months of history, so a brand-new customer is not inflated


@dataclass(frozen=True)
class RetentionRules:
    """Per-org retention playbook settings (CustomerSettings.retention_rules). Defaults = the constants above."""

    high_churn: float = HIGH_CHURN
    medium_churn: float = MEDIUM_CHURN
    high_value_percentile: float = HIGH_VALUE_PERCENTILE
    low_value_percentile: float = LOW_VALUE_PERCENTILE
    lost_after_days: int = LOST_AFTER_DAYS
    offers: dict[str, str] = field(default_factory=dict)  # action code -> offer text ("" = no incentive)

    def offer(self, code: str, default: str) -> str:
        return self.offers.get(code, default)

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


DEFAULT_RULES = RetentionRules()
OFFER_MAX = 200


def parse_rules(raw: Any, *, action_codes: Iterable[str], default_offers: Mapping[str, str] | None = None) -> RetentionRules:
    """Stored or submitted JSON -> validated RetentionRules. Missing keys keep the defaults; raises ValueError with a
    message a user can act on. Offers equal to the default are not stored, so a later change of default applies."""
    if raw is None:
        raw = {}
    if not isinstance(raw, Mapping):
        raise ValueError("Retention rules must be an object.")
    unknown = set(raw) - set(RetentionRules.__dataclass_fields__)
    if unknown:
        raise ValueError(f"Unknown retention setting: {', '.join(sorted(unknown))}.")

    def num(key: str, lo: float, hi: float) -> float:
        v = raw.get(key, getattr(DEFAULT_RULES, key))
        if isinstance(v, bool):
            raise ValueError(f"{key} must be a number.")
        try:
            f = float(v)
        except (TypeError, ValueError) as exc:
            raise ValueError(f"{key} must be a number.") from exc
        if not lo < f < hi:
            raise ValueError(f"{key} must be between {lo} and {hi}.")
        return round(f, 4)

    high, medium = num("high_churn", 0, 1), num("medium_churn", 0, 1)
    if medium >= high:
        raise ValueError("The medium-risk threshold must be below the high-risk threshold.")
    top, bottom = num("high_value_percentile", 0, 1), num("low_value_percentile", 0, 1)
    if bottom >= top:
        raise ValueError("The low-value cut-off must be below the top-customer cut-off.")
    lost = raw.get("lost_after_days", DEFAULT_RULES.lost_after_days)
    if isinstance(lost, bool) or not isinstance(lost, int | float) or int(lost) != lost or not 30 <= lost <= 3650:
        raise ValueError("lost_after_days must be a whole number of days between 30 and 3650.")
    offers_in = raw.get("offers") or {}
    if not isinstance(offers_in, Mapping):
        raise ValueError("offers must be an object {action: offer text}.")
    codes, defaults = set(action_codes), dict(default_offers or {})
    offers: dict[str, str] = {}
    for code, text in offers_in.items():
        if code not in codes:
            raise ValueError(f"Unknown action for an offer: {code}.")
        if not isinstance(text, str):
            raise ValueError("Offer text must be a string.")
        clean = " ".join(text.split())
        if len(clean) > OFFER_MAX:
            raise ValueError(f"An offer is at most {OFFER_MAX} characters.")
        if clean != defaults.get(code):
            offers[code] = clean
    return RetentionRules(high_churn=high, medium_churn=medium, high_value_percentile=top,
                          low_value_percentile=bottom, lost_after_days=int(lost), offers=offers)


@dataclass(frozen=True)
class Reason:
    code: str
    label: str
    rule: str  # the business rule, shown in the report's table view
    features: tuple[str, ...]  # model features whose drivers rank this reason


REASONS: dict[str, Reason] = {r.code: r for r in (
    Reason("service_problems", "Service problems", f"{SERVICE_TICKETS}+ support tickets, or 2+ tickets and at least one per order",
           ("ticket_count",)),
    Reason("inactive", "Stopped ordering", "No order for longer than the churn window",
           ("recency_days", "days_since_last_event", "rfm_r")),
    Reason("one_time_buyer", "One-time buyer", "Only one order so far", ("order_count", "rfm_f", "event_count")),
    Reason("buys_rarely", "Buys rarely", "Orders per year at most half of the typical customer's",
           ("order_count", "rfm_f", "event_count", "tenure_days")),
    Reason("low_spend", "Low spend", "Total spend in the bottom 25% of customers", ("monetary", "rfm_m", "avg_order_value")),
    Reason("new_customer", "New customer", "Joined within the churn window", ("tenure_days",)),
)}
PRIORITY = ("service_problems", "inactive", "one_time_buyer", "buys_rarely", "low_spend", "new_customer")


def _num(v: Any) -> float | None:
    try:
        return None if v is None else float(v)
    except (TypeError, ValueError):
        return None


def _quantile(values: Sequence[float], q: float) -> float | None:
    vals = sorted(values)
    if not vals:
        return None
    return vals[min(len(vals) - 1, max(0, int(round(q * (len(vals) - 1)))))]


def orders_per_year(order_count: float | None, tenure_days: float | None) -> float | None:
    """Orders per year over the customer's history (at least MIN_TENURE_DAYS, so new customers are not inflated)."""
    orders = _num(order_count) or 0
    tenure = _num(tenure_days)
    if orders <= 0 or tenure is None:
        return None
    return orders / (max(tenure, MIN_TENURE_DAYS) / 365.0)


def benchmarks(rows: Iterable[Mapping[str, Any]]) -> dict[str, float | None]:
    """Typical values of customers WITH orders: median orders per year and the 25th percentile of spend."""
    rates, spend = [], []
    for r in rows:
        o = _num(r.get("order_count")) or 0
        if o > 0:
            spend.append(_num(r.get("monetary")) or 0.0)
            rate = orders_per_year(o, r.get("tenure_days"))
            if rate is not None:
                rates.append(rate)
    return {"orders_per_year": median(rates) if rates else None, "low_spend": _quantile(spend, 0.25)}


def frequency(per_year: float) -> str:
    """Plain buying frequency: "once a year", "about twice a year", "3 times a year", "once every 15 months"."""
    if per_year <= 0:
        return "never"
    if per_year < 0.95:
        return f"once every {max(1, round(12 / per_year))} months"
    r = round(per_year)
    word = {1: "once", 2: "twice"}.get(r, f"{r} times")
    return f"{word} a year" if abs(per_year - r) < 0.1 else f"about {word} a year"


def _years(days: float) -> str:
    years = days / 365.0
    if years < 1:
        return f"{max(1, round(days / 30))} months"
    return f"{years:.1f}".rstrip("0").rstrip(".") + (" year" if round(years, 1) == 1 else " years")


def value_tier(percentile: float | None, rules: RetentionRules = DEFAULT_RULES) -> str | None:
    """high = top 20% by value, low = bottom 40%, medium otherwise (cut-offs from the org's retention rules)."""
    if percentile is None:
        return None
    if percentile >= rules.high_value_percentile:
        return "high"
    return "low" if percentile < rules.low_value_percentile else "medium"


def lifecycle(*, order_count: int, recency_days: float | None, tenure_days: float | None, window_days: int,
              lost_after_days: int = LOST_AFTER_DAYS) -> str:
    """prospect (no order) | new | active | lapsed (no order for the churn window) | lost (no order for a year)."""
    if order_count <= 0:
        return "prospect"
    if recency_days is not None and recency_days > lost_after_days:
        return "lost"
    if recency_days is not None and recency_days > window_days:
        return "lapsed"
    if order_count == 1 and tenure_days is not None and tenure_days <= window_days:
        return "new"
    return "active"


def service_problem(ticket_count: int, order_count: int) -> bool:
    return ticket_count >= SERVICE_TICKETS or (ticket_count >= 2 and ticket_count >= max(order_count, 1))


def _rupees(v: float) -> str:
    return f"₹{round(v):,}"


def customer_reasons(features: Mapping[str, Any], bench: Mapping[str, float | None], *, window_days: int,
                     drivers: Sequence[Mapping[str, Any]] = ()) -> list[dict[str, str]]:
    """The true reasons for one customer, strongest first: [{code, label, detail}].

    Order: the model's positive drivers summed per reason (when the model explained this customer), then PRIORITY."""
    orders = int(_num(features.get("order_count")) or 0)
    if orders <= 0:
        return []
    recency = _num(features.get("recency_days"))
    tenure = _num(features.get("tenure_days"))
    tickets = int(_num(features.get("ticket_count")) or 0)
    spend = _num(features.get("monetary")) or 0.0
    typical_rate = bench.get("orders_per_year")
    low_spend = bench.get("low_spend")

    found: dict[str, str] = {}
    if service_problem(tickets, orders):
        found["service_problems"] = f"{tickets} support tickets for {orders} order{'s' if orders != 1 else ''}"
    if recency is not None and recency > window_days:
        found["inactive"] = f"No order for {int(recency)} days"
    if orders == 1:
        if tenure is not None and tenure <= window_days:
            found["new_customer"] = f"Joined {int(tenure)} days ago, no second order yet"
        else:
            found["one_time_buyer"] = "Only 1 order so far"
    else:
        rate = orders_per_year(orders, tenure)
        if rate is not None and typical_rate and rate <= RARE_BUYER_SHARE * typical_rate:
            found["buys_rarely"] = (f"{orders} orders in {_years(max(tenure or 0, MIN_TENURE_DAYS))} "
                                    f"({frequency(rate)}). A typical customer orders {frequency(typical_rate)}")
    if low_spend is not None and spend <= low_spend:
        found["low_spend"] = f"{_rupees(spend)} spent in total"

    weight: dict[str, float] = {}
    for d in drivers:
        c = _num(d.get("contribution")) or 0.0
        if c <= 0:
            continue
        for code in found:
            if str(d.get("feature")) in REASONS[code].features:
                weight[code] = weight.get(code, 0.0) + c
    ordered = sorted(found, key=lambda code: (-weight.get(code, 0.0), PRIORITY.index(code)))
    return [{"code": c, "label": REASONS[c].label, "detail": found[c]} for c in ordered]
