#!/usr/bin/env python3
"""Issue and sign an AILINK certificate.

    python tools/sign_badge.py --keygen
        Creates tools/issuer_key.json (private, NEVER publish) and prints the
        public key to paste into certificate.html.

    python tools/sign_badge.py --name "..." --course "..." --date 2026-07-15 \
        --hours 24 --repo https://github.com/someone/their-work
        Writes a signed .json certificate the holder keeps, AND keeps your own
        copy in tools/issued/ with a line in tools/issued/register.jsonl.

    python tools/sign_badge.py --audit
        Re-verifies every certificate in your archive against the public key
        and checks it against the register. Run it after restoring a backup:
        a backup you have never read back is not a backup.

The verifier is the page: it checks the signature against the public key
and nothing else. There is no database, no directory of students, and
nothing for an employer to look anyone up in. The holder presents the
file; the page says whether it is genuine and untampered.

tools/issued/ is YOUR private archive, not part of the site. It holds
names and course dates, so it is personal information under Quebec's
Law 25: keep it off the web server, back it up encrypted, and delete
entries once you no longer need to reissue. Nothing in it is ever
published, and the verifier never consults it.
"""
import argparse, base64, datetime, hashlib, json, pathlib, sys, uuid

try:
    from cryptography.hazmat.primitives.asymmetric.ed25519 import (
        Ed25519PrivateKey, Ed25519PublicKey)
    from cryptography.hazmat.primitives import serialization
except ImportError:
    sys.exit("pip install cryptography")

DEFAULT_KEY = pathlib.Path(__file__).with_name("issuer_key.json")
ARCHIVE = pathlib.Path(__file__).with_name("issued")
REGISTER = ARCHIVE / "register.jsonl"


def b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode()


def jsonable(value):
    """Make a value that Python and JavaScript serialise identically.

    Python writes a whole float as 24.0, JavaScript writes 24, so the two
    sides would canonicalise the same badge to different bytes and nothing
    would ever verify. Whole numbers are therefore stored as integers.
    """
    if isinstance(value, bool):
        return value
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, dict):
        return {k: jsonable(v) for k, v in value.items()}
    if isinstance(value, list):
        return [jsonable(v) for v in value]
    return value


def canonical(obj) -> bytes:
    """The exact bytes that get signed. The page rebuilds this the same way:
    keys sorted, no insignificant whitespace, UTF-8."""
    return json.dumps(obj, sort_keys=True, separators=(",", ":"),
                      ensure_ascii=False).encode("utf-8")


def keygen(KEY_PATH):
    if KEY_PATH.exists():
        sys.exit(f"{KEY_PATH} already exists. Move it aside before making a new "
                 f"key: every certificate signed with the old key stops "
                 f"verifying once you replace the public key on the page.")
    private = Ed25519PrivateKey.generate()
    raw_priv = private.private_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PrivateFormat.Raw,
        encryption_algorithm=serialization.NoEncryption())
    raw_pub = private.public_key().public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw)
    KEY_PATH.write_text(json.dumps({"private": b64(raw_priv),
                                    "public": b64(raw_pub)}, indent=2))
    KEY_PATH.chmod(0o600)
    print(f"private key written to {KEY_PATH} — keep it off the web server, "
          f"out of git, and backed up somewhere you control.")
    print(f"\npublic key, paste into certificate.html as ISSUER_PUBLIC_KEY:\n\n"
          f'  "{b64(raw_pub)}"\n')


def sign(args, KEY_PATH):
    if not KEY_PATH.exists():
        sys.exit(f"no {KEY_PATH}. Run --keygen first.")
    key = json.loads(KEY_PATH.read_text())
    private = Ed25519PrivateKey.from_private_bytes(base64.b64decode(key["private"]))

    badge = {
        "id": args.id or f"AILINK-{uuid.uuid4().hex[:12].upper()}",
        "issuer": "AILINK / LIENAI",
        "issuer_url": "https://ailink.ca",
        "holder": args.name,
        "course": args.course,
        "completed": args.date,
        "hours": args.hours,
    }
    if args.repo:
        badge["repository"] = args.repo
    if args.note:
        badge["note"] = args.note

    badge = jsonable(badge)
    signature = private.sign(canonical(badge))
    document = {"badge": badge, "signature": b64(signature), "algorithm": "Ed25519"}

    text = json.dumps(document, indent=2, ensure_ascii=False)
    out = pathlib.Path(args.out or f"{badge['id']}.json")
    out.write_text(text, encoding="utf-8")

    ARCHIVE.mkdir(exist_ok=True)
    copy = ARCHIVE / f"{badge['id']}.json"
    copy.write_text(text, encoding="utf-8")
    with REGISTER.open("a", encoding="utf-8") as log:
        log.write(json.dumps({
            "id": badge["id"],
            "holder": badge["holder"],
            "course": badge["course"],
            "completed": badge["completed"],
            "hours": badge["hours"],
            "issued_at": datetime.datetime.now(datetime.timezone.utc)
                          .isoformat(timespec="seconds"),
            "sha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
        }, ensure_ascii=False) + "\n")

    print(f"{out}  ({badge['id']})")
    print(f"your copy: {copy}, logged in {REGISTER}")
    print("Give the holder their file. The site stores nothing about them.")


def audit(KEY_PATH):
    """Read the archive back and prove it is still intact."""
    if not REGISTER.exists():
        sys.exit(f"no register at {REGISTER}: nothing issued yet, or the "
                 f"archive was not restored alongside the key.")
    if not KEY_PATH.exists():
        sys.exit(f"no {KEY_PATH}: cannot check signatures without the key.")
    public = Ed25519PublicKey.from_public_bytes(
        base64.b64decode(json.loads(KEY_PATH.read_text())["public"]))

    rows = [json.loads(line) for line in
            REGISTER.read_text(encoding="utf-8").splitlines() if line.strip()]
    problems, seen = [], set()

    for row in rows:
        if row["id"] in seen:
            problems.append(f"{row['id']}: listed twice in the register")
        seen.add(row["id"])
        path = ARCHIVE / f"{row['id']}.json"
        if not path.exists():
            problems.append(f"{row['id']}: in the register, missing from {ARCHIVE}")
            continue
        text = path.read_text(encoding="utf-8")
        if hashlib.sha256(text.encode("utf-8")).hexdigest() != row["sha256"]:
            problems.append(f"{row['id']}: file has changed since it was issued")
        document = json.loads(text)
        try:
            public.verify(base64.b64decode(document["signature"]),
                          canonical(document["badge"]))
        except Exception:
            problems.append(f"{row['id']}: signature does not verify against "
                            f"this key (wrong key, or the file was altered)")

    stray = {p.stem for p in ARCHIVE.glob("*.json")} - seen
    for extra in sorted(stray):
        problems.append(f"{extra}: a file in {ARCHIVE} that the register "
                        f"does not list")

    print(f"{len(rows)} certificate(s) in the register, "
          f"{len(list(ARCHIVE.glob('*.json')))} file(s) in the archive")
    for p in problems:
        print("  PROBLEM " + p)
    if problems:
        sys.exit(f"\n{len(problems)} problem(s). Restore from a good backup "
                 f"before issuing anything else.")
    print("every certificate verifies and matches the register.")


def main():
    p = argparse.ArgumentParser(description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--keygen", action="store_true")
    p.add_argument("--audit", action="store_true",
                   help="re-verify the whole archive")
    p.add_argument("--name"); p.add_argument("--course"); p.add_argument("--date")
    p.add_argument("--hours", type=float); p.add_argument("--repo")
    p.add_argument("--note"); p.add_argument("--id"); p.add_argument("--out")
    p.add_argument("--key", default=str(DEFAULT_KEY),
                   help="key file to use (default tools/issuer_key.json)")
    args = p.parse_args()

    key_path = pathlib.Path(args.key)
    if args.keygen:
        return keygen(key_path)
    if args.audit:
        return audit(key_path)
    missing = [f for f in ("name", "course", "date", "hours")
               if getattr(args, f) in (None, "")]
    if missing:
        p.error("need " + ", ".join("--" + m for m in missing))
    if key_path.name.endswith("demo.json"):
        print("WARNING: signing with the DEMO key. A certificate signed with "
              "it proves nothing — run --keygen and use your own key for "
              "anything real.", file=sys.stderr)
    sign(args, key_path)


if __name__ == "__main__":
    main()
