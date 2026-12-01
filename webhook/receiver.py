"""Single-owner WSGI receiver. Run behind HTTPS with a persistent SQLite volume."""
import hashlib
import hmac
import json
import os
import re
import sqlite3
from contextlib import closing
from urllib.parse import parse_qs

COLLECTIONS = {"sleep", "daily_sleep", "daily_activity", "daily_readiness", "daily_stress"}
OPERATIONS = {"create", "update", "delete"}


def handle(env):
    method, path = env["REQUEST_METHOD"], env["PATH_INFO"]
    if path == "/oura" and method == "GET":
        query = parse_qs(env.get("QUERY_STRING", ""))
        token = query.get("verification_token", [""])[0]
        if not hmac.compare_digest(token.encode(), os.environ["VERIFY_TOKEN"].encode()):
            return "403 Forbidden", {}
        return "200 OK", {"challenge": query.get("challenge", [""])[0]}
    if path not in {"/oura", "/pending", "/ack"}:
        return "404 Not Found", {}
    if path != "/oura":
        expected = "Bearer " + os.environ["QUEUE_TOKEN"]
        if not hmac.compare_digest(env.get("HTTP_AUTHORIZATION", "").encode(), expected.encode()):
            return "403 Forbidden", {}
    length = int(env.get("CONTENT_LENGTH") or 0)
    if not 0 <= length <= 16384:
        return "413 Content Too Large", {}
    body = env["wsgi.input"].read(length)
    if path == "/oura":
        if method != "POST":
            return "405 Method Not Allowed", {}
        stamp = env.get("HTTP_X_OURA_TIMESTAMP", "")
        signature = hmac.new(os.environ["OURA_CLIENT_SECRET"].encode(),
                             stamp.encode() + body, hashlib.sha256).hexdigest()
        if not stamp or not hmac.compare_digest(signature.encode(), env.get("HTTP_X_OURA_SIGNATURE", "").lower().encode()):
            return "403 Forbidden", {}
        event = json.loads(body)
        if event.get("user_id") != os.environ["OURA_USER_ID"]:
            return "200 OK", {}
        kind, op, oid = (event.get(k) for k in ("data_type", "event_type", "object_id"))
        if kind not in COLLECTIONS or op not in OPERATIONS or not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", oid or ""):
            return "400 Bad Request", {}
    with closing(sqlite3.connect(os.environ["QUEUE_DB"], timeout=4)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS pending (seq INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, oid TEXT, UNIQUE(kind, oid))")
        if path == "/oura":
            # A newer delivery gets a new sequence even while a consumer is running.
            db.execute("INSERT OR REPLACE INTO pending(kind,oid) VALUES (?,?)", (kind, oid))
        elif path == "/pending" and method == "GET":
            rows = db.execute("SELECT seq,kind,oid FROM pending ORDER BY seq LIMIT 8").fetchall()
            return "200 OK", {"events": [dict(zip(("seq","kind","oid"), row)) for row in rows]}
        elif path == "/ack" and method == "POST":
            seq = json.loads(body)["seq"]
            if type(seq) is not int:
                return "400 Bad Request", {}
            db.execute("DELETE FROM pending WHERE seq=?", (seq,))
        else:
            return "405 Method Not Allowed", {}
    return "200 OK", {}


def application(env, respond):
    try:
        status, result = handle(env)
    except (ValueError, TypeError, AttributeError):
        status, result = "400 Bad Request", {}
    respond(status, [("Content-Type", "application/json"), ("Cache-Control", "no-store")])
    return [json.dumps(result).encode()]
