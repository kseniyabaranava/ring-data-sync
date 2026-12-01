"""Create missing Oura subscriptions and renew the owner's expiring subscriptions."""
import json
import os
from datetime import datetime, timedelta, timezone
from urllib.request import Request, urlopen

from receiver import COLLECTIONS, OPERATIONS

BASE = "https://api.ouraring.com/v2/webhook/subscription"


def request(method, suffix="", payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    headers = {"x-client-id": os.environ["OURA_CLIENT_ID"], "x-client-secret": os.environ["OURA_CLIENT_SECRET"],
               "User-Agent": "RingDataSync/0.1", "Content-Type": "application/json"}
    with urlopen(Request(BASE + suffix, data=data, method=method, headers=headers), timeout=15) as result:
        return json.load(result)


def main():
    callback = os.environ["WEBHOOK_RECEIVER_URL"].rstrip("/") + "/oura"
    if not callback.startswith("https://"):
        raise ValueError("HTTPS receiver required")
    current = {(s["data_type"], s["event_type"]): s for s in request("GET") if s["callback_url"] == callback}
    for kind in sorted(COLLECTIONS):
        for op in sorted(OPERATIONS):
            sub = current.get((kind, op))
            if not sub:
                request("POST", payload={"callback_url": callback, "verification_token": os.environ["VERIFY_TOKEN"],
                                         "data_type": kind, "event_type": op})
            elif datetime.fromisoformat(sub["expiration_time"].replace("Z", "+00:00")) < datetime.now(timezone.utc) + timedelta(days=3):
                request("PUT", "/renew/" + sub["id"])
    print("Subscription check completed.")


if __name__ == "__main__":
    main()
