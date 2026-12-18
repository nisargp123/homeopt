"""Check publishable files and optional Git history/build output without printing values."""
import argparse
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PATTERNS = {
    "private key": rb"-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----",
    "AWS access key": rb"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b",
    "GitHub token": rb"\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b",
    "Slack token": rb"\bxox[baprs]-[A-Za-z0-9-]{20,}\b",
    "Stripe key": rb"\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b",
    "Google API key": rb"\bAIza[A-Za-z0-9_-]{35}\b",
    "credential assignment": rb"""(?i)(?:api[_-]?key|client[_-]?secret|access[_-]?token|password)\s*[:=]\s*["'][^"'\s]{16,}["']""",
}
SENSITIVE = re.compile(r"(?i)(^|/)(?:\.env(?:\..*)?|\.npmrc|credentials[^/]*|service.account[^/]*|id_rsa|id_ed25519)$|\.(?:pem|key|p12|pfx)$")

def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--history", action="store_true")
    parser.add_argument("--build", action="store_true")
    args = parser.parse_args()
    findings = []
    count = 0

    def scan(label, data):
        nonlocal count
        count += 1
        for kind, pattern in PATTERNS.items():
            if re.search(pattern, data):
                findings.append((label, kind))

    files = set(git("ls-files", "--cached", "--others", "--exclude-standard", "-z").decode().split("\0"))
    for name in sorted(files - {""}):
        if SENSITIVE.search(name) and not name.endswith(".env.example"):
            findings.append((name, "sensitive filename"))
        path = ROOT / name
        if path.is_file() and not path.is_symlink():
            scan(name, path.read_bytes())
    if args.history:
        for entry in git("rev-list", "--objects", "--all").decode().splitlines():
            oid, _, name = entry.partition(" ")
            if not name or git("cat-file", "-t", oid).strip() != b"blob":
                continue
            if SENSITIVE.search(name) and not name.endswith(".env.example"):
                findings.append((name, "historical sensitive filename"))
            scan("history/" + name, git("cat-file", "blob", oid))
    if args.build:
        for directory in (ROOT / ".next/static", ROOT / ".next/server/app"):
            if directory.exists():
                for path in directory.rglob("*"):
                    if path.is_file() and path.suffix in {".js", ".html", ".json", ".map", ".rsc", ".txt"}:
                        scan(str(path.relative_to(ROOT)), path.read_bytes())
    for name, kind in findings:
        print(f"FLAG {name}: {kind}")
    print(f"Scanned {count} files/blobs, {len(findings)} findings. Values are never printed.")
    raise SystemExit(bool(findings))

if __name__ == "__main__":
    main()
