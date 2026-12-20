"""Client IP address, trusting X-Forwarded-For only from the number of reverse proxies we actually run behind.

Setting NUM_PROXIES (REST_FRAMEWORK["NUM_PROXIES"]): 0 = the app is reached directly, so the header is ignored
(anyone can send it); 1 = one proxy (Caddy/nginx) appends the real client address, so the last entry is used.
The same rule drives DRF's throttles, so a forged header can neither dodge rate limits nor fake audit addresses.
"""

from __future__ import annotations

from rest_framework.settings import api_settings


def client_ip(request) -> str:
    meta = getattr(request, "META", {}) or {}
    remote = meta.get("REMOTE_ADDR") or ""
    proxies = api_settings.NUM_PROXIES
    xff = meta.get("HTTP_X_FORWARDED_FOR")
    if proxies and xff:
        hops = [h.strip() for h in xff.split(",") if h.strip()]
        if hops:
            return hops[-min(proxies, len(hops))][:45]
    return remote[:45]
