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
    "docs/assets/ring-import-activity.svg": "49e45ee76caba850831f54d5b393f10d94eebd81837c8cc07a4c57e28687f9d0",
    "docs/assets/wrapped-integration.svg": "255e3d4a88a84c131578f18c07b79e9141aa6d6025eb5a7806e4266180eb6a36",
    "docs/assets/ring-data-flow.svg": "72149840a05c7d9c4bd5cca035b26bebdf401e4fe5bfd75468e279e28e942dd6",
    "docs/portfolio-covers/en-case-fitatu-data-sync.png": "dbc8b3e570ab9644f58141501681ea70deab5f3a336982a8bbb0c7149fc9fb5c",
    "docs/portfolio-covers/en-case-meeting-followup-review.png": "b6b465407f24548aa2a2b68e856a5d3ce5f00de6c314ffc03335c834ed3cd73b",
    "docs/portfolio-covers/en-case-product-delivery-toolkit.png": "a5014e7190f963b2cf98a64042bdf146aaddeda30b26694ba70b54de537b0265",
    "docs/portfolio-covers/en-case-ring-data-sync.png": "a580e3d2516c285199b7adbf2385734225374aebe49f0110dfce0fef69acf971",
    "docs/portfolio-covers/pl-case-fitatu-data-sync.png": "6a8c68ddd393b5290a3a778bc6ebac82dc4f0c94a190fcf1ad7bf3971e43f78a",
    "docs/portfolio-covers/pl-case-meeting-followup-review.png": "4462ead11462b4293abe16fa2f2f6799e25ca8a91ad46bacede5fa92d4d146f4",
    "docs/portfolio-covers/pl-case-product-delivery-toolkit.png": "e893f2e9d5f47725ef2a0be9ada7ba45512c6090d780f1f56d4aba3e0b5409e4",
    "docs/portfolio-covers/pl-case-ring-data-sync.png": "64b407f0063b013b410c191df6db9bf7d05c7883043a44fdffaa428b51917cec",
    "docs/portfolio-covers/ru-case-fitatu-data-sync.png": "20496f5eda259894070a7f98cebafc596b3d51c89ec7e906e3f7baf4aa124006",
    "docs/portfolio-covers/ru-case-meeting-followup-review.png": "af37bf04799bef45a75dc7a5935c24312a71a2d7afb6a2869ac9d5bff0888656",
    "docs/portfolio-covers/ru-case-product-delivery-toolkit.png": "f6cf9d7d0d9801762513cfb28bd0f038c92d0634630648c3324e08e7f89fadcd",
    "docs/portfolio-covers/ru-case-ring-data-sync.png": "34fb9babf3435221bb1ee04e352ab7147cdd03e9fd1c09b33d7a7657f03b3c91",
    "docs/evidence/daily-balance-synthetic.svg": "221df2ce8f2a254e22720c016419ad0f24774ff86d196d426d07ed5378eedb3c",
}
# Previously reviewed revisions remain valid when scanning Git history.
REVIEWED_ASSET_VERSIONS = {
    "docs/assets/ring-import-activity.svg": {"0514fbe06348c280c648bef1b027d662686fea98cc25a80be6b994a49c587f4d"},
    "docs/assets/wrapped-integration.svg": {"aad67b7d0db6132317fe69d7073b46c8c1c3552dbdb3170e952c946c8a569477"},
    "docs/assets/ring-data-flow.svg": {"e3e2749c98b592667075c429380bc5a8eace882dbfc74f1430407063b35be0c9"},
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
    if (ASSET.search(path) or b"\0" in data) and sha256(data).hexdigest() not in ({REVIEWED_ASSETS.get(path)} | REVIEWED_ASSET_VERSIONS.get(path, set())):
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
