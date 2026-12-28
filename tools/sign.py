#!/usr/bin/env python3
"""Issue and sign AILINK documents: course certificates and pre-registrations.

    python tools/sign.py --keygen --kid 2027a
        Make a signing key. Writes tools/keys/2027a.json (private — never
        publish, never commit) and prints the public half to paste into
        assets/ailink-keys.js.

    python tools/sign.py certificate --kid 2027a \\
        --name "..." --course "..." --date 2026-07-15 --hours 24 \\
        --repo https://github.com/someone/their-work

    python tools/sign.py precommit --kid 2027a \\
        --engagement C-2026-014 --client "..." --line C+ \\
        --plan plan.md --input raw.csv --blinded

    python tools/sign.py --audit
        Re-verify every document in tools/issued/ against the register and
        the keys. Run it after restoring a backup: a backup you have never
        read back is not a backup.

What a signature here does and does not establish
-------------------------------------------------
It establishes that the holder of a given private key produced these exact
bytes, and that nothing has changed since. It does not establish WHEN: the
`committed_at` of a pre-registration is this machine's clock, asserted by
us. For a commitment that must be provable against a third party, anchor the
document's own sha256 with an RFC 3161 timestamp authority and file the token
beside it. Until that exists, the pages say so plainly rather than implying
more than the mathematics gives.
"""
import argparse
import base64
import math
import datetime
import hashlib
import json
import os
import pathlib
import re
import sys
import tempfile
import uuid

try:
    from cryptography.hazmat.primitives.asymmetric.ed25519 import (
        Ed25519PrivateKey, Ed25519PublicKey)
    from cryptography.hazmat.primitives import serialization
except ImportError:
    sys.exit("pip install cryptography")

ROOT = pathlib.Path(__file__).resolve().parent
KEYS = ROOT / "keys"
# Tests point these elsewhere: a test run must never write into the real
# archive, or `--audit` starts reporting duplicates from test fixtures.
ARCHIVE = pathlib.Path(os.environ.get("AILINK_ARCHIVE", ROOT / "issued"))
REGISTER = ARCHIVE / "register.jsonl"

FORMAT = 4
KID_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,31}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


# ---------------------------------------------------------------- helpers

def b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode()


def finite(name: str, value: float) -> float:
    """NaN compares false against every bound, so `0 < x <= 2000` let it
    through — and json.dumps then wrote a bare NaN, which is not JSON and
    which the browser cannot parse. The document was unverifiable and the
    file corrupt."""
    if not math.isfinite(value):
        sys.exit(f"--{name} must be a finite number, not {value!r}")
    return value


def jsonable(value):
    """Make a value that Python and JavaScript serialise identically.

    Python writes a whole float as 24.0, JavaScript writes 24, so the two
    sides would canonicalise the same payload to different bytes and nothing
    would ever verify. Whole numbers are therefore stored as integers.
    """
    if isinstance(value, bool):
        return value
    if isinstance(value, float):
        if not math.isfinite(value):
            raise ValueError(f"{value!r} cannot be represented in JSON")
        if value.is_integer():
            return int(value)
    if isinstance(value, dict):
        return {k: jsonable(v) for k, v in value.items()}
    if isinstance(value, list):
        return [jsonable(v) for v in value]
    return value


def canonical(obj) -> bytes:
    """The exact bytes that get signed; assets/ailink-verify.js rebuilds
    these identically. Keys sorted, no insignificant whitespace, UTF-8."""
    return json.dumps(obj, sort_keys=True, separators=(",", ":"),
                      ensure_ascii=False).encode("utf-8")


def write_atomic(path: pathlib.Path, text: str) -> None:
    """Write via a temporary file in the same directory, then rename.

    A half-written certificate is worse than none: it looks like a document
    and verifies as a forgery. rename() within one filesystem is atomic, so
    a reader sees either the old file or the whole new one.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=".tmp-", suffix=path.suffix)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(text)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp, path)
    except BaseException:
        pathlib.Path(tmp).unlink(missing_ok=True)
        raise


def sha256_file(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def key_path(kid: str) -> pathlib.Path:
    if not KID_RE.match(kid):
        sys.exit(f"--kid {kid!r}: use lowercase letters, digits, dot, dash or "
                 f"underscore, at most 32 characters. It becomes part of every "
                 f"document it signs.")
    return KEYS / f"{kid}.json"


def load_key(kid: str):
    path = key_path(kid)
    if not path.exists():
        have = sorted(p.stem for p in KEYS.glob("*.json")) if KEYS.exists() else []
        sys.exit(f"no key {kid!r} at {path}.\n"
                 f"keys on this machine: {have or 'none'}\n"
                 f"make one with: python tools/sign.py --keygen --kid {kid}")
    data = json.loads(path.read_text(encoding="utf-8"))
    return Ed25519PrivateKey.from_private_bytes(base64.b64decode(data["private"]))


# ---------------------------------------------------------------- commands

def keygen(kid: str) -> None:
    path = key_path(kid)
    if path.exists():
        sys.exit(f"{path} already exists. Pick another --kid. Never overwrite a "
                 f"key: every document it signed would stop verifying.")
    private = Ed25519PrivateKey.generate()
    raw_priv = private.private_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PrivateFormat.Raw,
        encryption_algorithm=serialization.NoEncryption())
    raw_pub = private.public_key().public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw)

    KEYS.mkdir(parents=True, exist_ok=True)
    write_atomic(path, json.dumps(
        {"kid": kid, "alg": "Ed25519",
         "private": b64(raw_priv), "public": b64(raw_pub),
         "created": datetime.date.today().isoformat()}, indent=2))
    path.chmod(0o600)

    print(f"private key: {path}  (mode 600 — keep it off the web server, out "
          f"of git, and backed up somewhere you control)")
    print("\nAdd this to the keys list in assets/ailink-keys.js:\n")
    print('    {\n'
          f'      kid: "{kid}",\n'
          '      alg: "Ed25519",\n'
          f'      public: "{b64(raw_pub)}",\n'
          '      status: "active",\n'
          f'      not_before: "{datetime.date.today().isoformat()}",\n'
          '      not_after: null\n'
          '    }\n')
    print('Leave the demo key listed, with status "demo". The two coexist: a '
          'document names its key by kid, so this one verifies as valid while '
          'the demo samples on the site go on saying "demonstration only", '
          'which is what they are. Revoking or deleting it would make the '
          'verifier pages show "revoked" to every visitor who presses '
          '"Load the sample".')


def finish(kind: str, payload: dict, kid: str, out: str | None,
           force: bool = False) -> None:
    payload = jsonable(payload)
    private = load_key(kid)

    ident = payload.get("id") or payload.get("engagement") or uuid.uuid4().hex[:12]
    safe = re.sub(r"[^A-Za-z0-9._-]", "-", str(ident))
    copy = ARCHIVE / f"{safe}.json"
    if copy.exists() and not force:
        sys.exit(f"{copy} already exists: {safe!r} has been issued before. "
                 f"Re-issuing under the same id would overwrite your own copy "
                 f"and leave two register lines for one document. Use a new id, "
                 f"or --force if you really mean to replace it.")

    # The signature covers the envelope, not only the payload: a payload
    # signed as one kind of document cannot be presented as another, and the
    # version and key id cannot be edited without breaking the signature.
    signed = {"v": FORMAT, "kind": kind, "kid": kid, "payload": payload}
    document = dict(signed)
    document["signature"] = b64(private.sign(canonical(signed)))
    document["algorithm"] = "Ed25519"
    text = json.dumps(document, indent=2, ensure_ascii=False)
    target = pathlib.Path(out) if out else pathlib.Path(f"{safe}.json")
    write_atomic(target, text)
    write_atomic(copy, text)
    # The documents are written 0600 by write_atomic; the register was being
    # created 0644 by the default umask, so the names in it were readable by
    # any other account on the machine.
    first_time = not REGISTER.exists()
    with REGISTER.open("a", encoding="utf-8") as log:
        if first_time:
            os.chmod(REGISTER, 0o600)
        log.write(json.dumps({
            "kind": kind, "id": safe, "kid": kid, "v": FORMAT,
            "issued_at": datetime.datetime.now(datetime.timezone.utc)
                          .isoformat(timespec="seconds"),
            "sha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
        }, ensure_ascii=False) + "\n")

    print(f"{target}  (kid {kid})")
    print(f"your copy: {copy}, logged in {REGISTER}")


def cmd_certificate(a) -> None:
    for field in ("name", "course", "date"):
        if not str(getattr(a, field) or "").strip():
            sys.exit(f"--{field} is required and must not be blank")
    if not DATE_RE.match(a.date):
        sys.exit(f"--date {a.date!r}: use YYYY-MM-DD")
    try:
        datetime.date.fromisoformat(a.date)
    except ValueError:
        sys.exit(f"--date {a.date!r} is not a real date")
    if a.hours is None:
        sys.exit("--hours is required")
    finite("hours", a.hours)
    if a.hours <= 0 or a.hours > 2000:
        sys.exit("--hours must be a positive number of hours, under 2000")
    if a.repo and not re.match(r"^https://", a.repo):
        sys.exit("--repo must be an https:// URL. It ends up in an href on the "
                 "verification page, so http and every other scheme is refused.")

    badge = {
        "id": a.id or f"AILINK-{uuid.uuid4().hex[:12].upper()}",
        "issuer": "AILINK / LIENAI",
        "issuer_url": "https://ailink.ca",
        "holder": a.name.strip(),
        "course": a.course.strip(),
        "completed": a.date,
        "hours": a.hours,
        # When this document was SIGNED, as distinct from when the training
        # was completed. The key's lifetime bounds signing, not the history a
        # document attests: a key made today may certify a course finished
        # years ago. Self-asserted from this machine's clock, like
        # committed_at, and no more trustworthy than that. In UTC, so it
        # agrees with the date in register.jsonl wherever the signer happens
        # to be sitting.
        "issued_at": datetime.datetime.now(datetime.timezone.utc)
                       .date().isoformat(),
    }
    if a.employer:
        # The CPMT requires an attestation to name the employer when the
        # training is to count toward that employer's 1% obligation under the
        # Loi favorisant le développement et la reconnaissance des compétences
        # de la main-d'œuvre. Optional, because an individual paying for
        # themselves has no employer to name.
        badge["employer"] = a.employer.strip()
    if a.repo:
        badge["repository"] = a.repo
    if a.note:
        badge["note"] = a.note
    finish("certificate", badge, a.kid, a.out, a.force)


def cmd_precommit(a) -> None:
    for field in ("engagement", "client", "line"):
        if not str(getattr(a, field) or "").strip():
            sys.exit(f"--{field} is required and must not be blank")
    plan = pathlib.Path(a.plan)
    if not plan.is_file():
        sys.exit(f"--plan {a.plan}: no such file. The plan must exist and be "
                 f"final before it is committed to; that is the whole point.")

    inputs = []
    for name in a.input or []:
        f = pathlib.Path(name)
        if not f.is_file():
            sys.exit(f"--input {name}: no such file")
        inputs.append({"name": f.name, "sha256": sha256_file(f),
                       "bytes": f.stat().st_size})

    commitment = {
        "kind": "analysis-plan-commitment",
        "engagement": a.engagement.strip(),
        "client": a.client.strip(),
        "line": a.line.strip(),
        "committed_at": datetime.datetime.now(datetime.timezone.utc)
                         .isoformat(timespec="seconds"),
        "plan_sha256": sha256_file(plan),
        "plan_name": plan.name,
        "inputs": inputs,
        "blinded": bool(a.blinded),
    }
    if a.amends:
        if not a.reason:
            sys.exit("--amends needs --reason: an amendment without a stated "
                     "reason is indistinguishable from moving the goalposts")
        commitment["amends"] = a.amends
        commitment["reason"] = a.reason
    if a.note:
        commitment["note"] = a.note
    finish("pre-registration", commitment, a.kid, a.out, a.force)


def audit() -> None:
    if not REGISTER.exists():
        sys.exit(f"no register at {REGISTER}: nothing issued yet, or the "
                 f"archive was not restored alongside the keys.")
    rows = [json.loads(l) for l in REGISTER.read_text(encoding="utf-8").splitlines() if l.strip()]
    problems, seen = [], set()
    pubs = {}
    for kf in sorted(KEYS.glob("*.json")) if KEYS.exists() else []:
        d = json.loads(kf.read_text(encoding="utf-8"))
        pubs[d["kid"]] = Ed25519PublicKey.from_public_bytes(base64.b64decode(d["public"]))

    for row in rows:
        ident = row["id"]
        if ident in seen:
            problems.append(f"{ident}: listed twice in the register")
        seen.add(ident)
        path = ARCHIVE / f"{ident}.json"
        if not path.exists():
            problems.append(f"{ident}: in the register, missing from {ARCHIVE}")
            continue
        text = path.read_text(encoding="utf-8")
        if hashlib.sha256(text.encode("utf-8")).hexdigest() != row["sha256"]:
            problems.append(f"{ident}: file has changed since it was issued")
        doc = json.loads(text)
        kid = doc.get("kid") or row.get("kid")
        pub = pubs.get(kid)
        if pub is None:
            problems.append(f"{ident}: no key {kid!r} on this machine to check it with")
            continue
        try:
            signed = {"v": doc["v"], "kind": doc["kind"],
                      "kid": doc["kid"], "payload": doc["payload"]}
            pub.verify(base64.b64decode(doc["signature"]), canonical(signed))
        except Exception:
            problems.append(f"{ident}: signature does not verify under key {kid!r}")

    stray = {p.stem for p in ARCHIVE.glob("*.json")} - seen
    for extra in sorted(stray):
        problems.append(f"{extra}: a file in {ARCHIVE} the register does not list")

    print(f"{len(rows)} document(s) in the register, "
          f"{len(list(ARCHIVE.glob('*.json')))} file(s) in the archive, "
          f"{len(pubs)} key(s) available")
    for p in problems:
        print("  PROBLEM " + p)
    if problems:
        sys.exit(f"\n{len(problems)} problem(s). Restore from a good backup "
                 f"before issuing anything else.")
    print("every document verifies and matches the register.")


def main() -> None:
    p = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--keygen", action="store_true")
    p.add_argument("--audit", action="store_true")
    p.add_argument("--kid")
    p.add_argument("--out")

    sub = p.add_subparsers(dest="command")

    c = sub.add_parser("certificate", help="sign a course certificate")
    c.add_argument("--kid", required=True)
    c.add_argument("--name"); c.add_argument("--course"); c.add_argument("--date")
    c.add_argument("--hours", type=float); c.add_argument("--repo")
    c.add_argument("--note"); c.add_argument("--id"); c.add_argument("--out")
    c.add_argument("--employer", help="the employer, when the training is to count toward their 1% obligation")
    c.add_argument("--force", action="store_true")
    c.set_defaults(func=cmd_certificate)

    r = sub.add_parser("precommit", help="sign an analysis-plan commitment")
    r.add_argument("--kid", required=True)
    r.add_argument("--engagement"); r.add_argument("--client"); r.add_argument("--line")
    r.add_argument("--plan"); r.add_argument("--input", action="append")
    r.add_argument("--blinded", action="store_true")
    r.add_argument("--amends"); r.add_argument("--reason"); r.add_argument("--note")
    r.add_argument("--out")
    r.add_argument("--force", action="store_true")
    r.set_defaults(func=cmd_precommit)

    a = p.parse_args()
    if a.keygen:
        if not a.kid:
            sys.exit("--keygen needs --kid, the name this key will be known by "
                     "in every document it signs (e.g. 2027a)")
        return keygen(a.kid)
    if a.audit:
        return audit()
    if not getattr(a, "command", None):
        p.print_help()
        sys.exit(1)
    a.func(a)


if __name__ == "__main__":
    main()
