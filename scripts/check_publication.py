#!/usr/bin/env python3
"""Check repository content without printing potentially sensitive matches."""

from hashlib import sha256
from pathlib import Path
import re
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]
PUBLIC_EMAIL = "kseniya.baranava@gmail.com"
CONTACT_FILES = {
    "index.html", "privacy.html", "terms.html", "oura-registration.txt",
    "scripts/check_publication.py",
}
REVIEWED_ASSETS = {
    "docs/evidence/daily-balance-synthetic.svg": "221df2ce8f2a254e22720c016419ad0f24774ff86d196d426d07ed5378eedb3c",
}
PRIVATE_FILE = re.compile(
    r"(?i)(?:^|/)(?:\.env(?:\.[^/]+)?|\.clasp\.json|credentials?\.json|"
    r"(?:raw|private|exports?)(?:/|$))|\.(?:pem|p12|pfx|key)$"
)
EMAIL = re.compile(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}")
PATTERNS = {
    "credential-shaped value": re.compile(
        r"-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|"
        r"\b(?:github_pat_|gh[pousr]_|ya29\.|1//)[\w-]{15,}|"
        r"\beyJ[\w-]{15,}\.[\w-]{15,}\.[\w-]{15,}|"
        r"""(?im:(?:client_secret|access_token|refresh_token|personal_access_token)\s*[:=]\s*['"][\w-]{20,})"""
    ),
    "Google resource URL with an ID": re.compile(
        r"(?:docs\.google\.com/(?:spreadsheets|document|presentation)/d/|"
        r"script\.google\.com/macros/(?:d|s)/|"
        r"drive\.google\.com/(?:drive/(?:u/\d+/)?folders|file/d)/)[\w-]{20,}"
    ),
    "local user path": re.compile(r"/(?:Users)/[^\s]+|/var/(?:folders)/|file:(?://)"),
    "OAuth callback or token in URL": re.compile(
        r"(?i)[?&#](?:access_token|refresh_token|client_secret|code|state)=[\w%.-]{12,}"
    ),
}
ASSET = re.compile(r"(?i)\.(?:png|jpe?g|webp|gif|svg|pdf|zip|xlsx?|csv|ndjson|jsonl)$")


def git(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args])


def nul_paths(data):
    return [entry.decode("utf-8", "surrogateescape") for entry in data.split(b"\0") if entry]


def scan(path, data):
    if PRIVATE_FILE.search(path):
        yield "private or credential filename"
    if (ASSET.search(path) or b"\0" in data) and REVIEWED_ASSETS.get(path) != sha256(data).hexdigest():
        yield "asset requires manual privacy review"
    body = data.decode("utf-8", errors="replace")
    if any(email != PUBLIC_EMAIL or path not in CONTACT_FILES for email in EMAIL.findall(body)):
        yield "email outside the approved contact fields"
    for label, pattern in PATTERNS.items():
        if pattern.search(body):
            yield label


def main():
    findings = set()
    seen = set()

    def inspect(location, path, oid):
        key = (path, oid)
        if key in seen:
            return
        seen.add(key)
        for label in scan(path, git("cat-file", "blob", oid)):
            findings.add((location, path, label))

    commits = git("rev-list", "--all").decode().splitlines()
    for commit in commits:
        for record in nul_paths(git("ls-tree", "-r", "-z", commit)):
            info, path = record.split("\t", 1)
            mode, kind, oid = info.split()
            if mode != "100644" and mode != "100755":
                findings.add((commit[:8], path, "non-regular Git entry"))
            elif kind == "blob":
                inspect(commit[:8], path, oid)

    for record in nul_paths(git("ls-files", "--stage", "-z")):
        info, path = record.split("\t", 1)
        mode, oid, stage = info.split()
        if mode not in {"100644", "100755"} or stage != "0":
            findings.add(("index", path, "non-regular or conflicted Git entry"))
        else:
            inspect("index", path, oid)

    for path in set(nul_paths(git("ls-files", "-z", "--cached", "--others", "--exclude-standard"))):
        candidate = ROOT / path
        if candidate.is_symlink() or not candidate.resolve().is_relative_to(ROOT):
            findings.add(("working tree", path, "link requires review"))
        elif candidate.is_file():
            for label in scan(path, candidate.read_bytes()):
                findings.add(("working tree", path, label))

    for location, path, label in sorted(findings):
        print(f"{location}: {path!r}: {label}")
    if findings:
        return 1
    print(f"Publication scan passed ({len(commits)} commits, index and working tree).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
