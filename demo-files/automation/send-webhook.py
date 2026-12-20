"""Send a test order to a Cortix webhook trigger (Automation lab A6).

Usage (from the project folder):
    backend\\.venv\\Scripts\\python demo-files\\automation\\send-webhook.py <ENDPOINT URL> <SIGNING SECRET>

Uses only the Python standard library. The secret is the one Cortix showed once when you added the
webhook trigger. Add "bad" as a third argument to send a wrong signature on purpose (expect 401).
"""

import hashlib
import hmac
import json
import sys
import time
import urllib.error
import urllib.request


def main() -> None:
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    url, secret = sys.argv[1], sys.argv[2]
    bad = len(sys.argv) > 3 and sys.argv[3] == "bad"

    body = json.dumps({"order_id": "ORD-1001", "customer": "Saanvi Nair", "amount": 4500}).encode()
    ts = str(int(time.time()))
    mac = hmac.new(secret.encode(), f"{ts}.".encode() + body, hashlib.sha256).hexdigest()
    signature = "sha256=bad" if bad else f"sha256={mac}"

    req = urllib.request.Request(url, data=body, method="POST", headers={
        "Content-Type": "application/json",
        "X-Cortix-Timestamp": ts,
        "X-Cortix-Signature": signature,
    })
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            print(resp.status, resp.read().decode())
    except urllib.error.HTTPError as e:
        print(e.code, e.read().decode())


if __name__ == "__main__":
    main()
