#!/usr/bin/env python3
"""Sign an analysis plan before the data is unsealed.

    python tools/precommit.py --plan plan.md --files raw/*.csv \
        --client "Someone Lab" --engagement C-2026-014
        Hashes the plan and every raw file, signs the commitment with the
        issuer key, and writes <engagement>-precommit.json.

    python tools/precommit.py --amend C-2026-014 --plan plan-v2.md \
        --reason "instrument batch discovered after receipt"
        Signs an amendment. The original stays; both go in the report.

    python tools/precommit.py --audit
        Re-verifies every commitment in the archive.

Why this exists (operations manual §3.7): a lab running the same checks on
its own data can run them many times and keep whichever it likes, and nobody
outside can tell. A commitment signed and timestamped BEFORE the key is
opened is the one thing that cannot be arranged afterwards. The client and
any reviewer verify it against the public key on ailink.ca/precommit.html;
they do not have to take our word for anything.

The signature proves the plan existed in this exact form at signing time and
has not changed since. It does not prove the research question is a good one,
and it detects no fabrication.
"""
import argparse, base64, datetime, glob, hashlib, json, pathlib, sys

try:
    from cryptography.hazmat.primitives.asymmetric.ed25519 import (
        Ed25519PrivateKey, Ed25519PublicKey)
except ImportError:
    sys.exit("pip install cryptography")

DEFAULT_KEY = pathlib.Path(__file__).with_name("issuer_key.json")
ARCHIVE = pathlib.Path(__file__).with_name("precommits")


def b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode()


def jsonable(value):
    """Python writes a whole float as 24.0 where JavaScript writes 24, so a
    whole number is stored as an integer or the two sides canonicalise the
    same commitment to different bytes and nothing ever verifies."""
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
    """The exact bytes that get signed; the page rebuilds this identically."""
    return json.dumps(obj, sort_keys=True, separators=(",", ":"),
                      ensure_ascii=False).encode("utf-8")


def sha256_file(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_key(key_path: pathlib.Path):
    if not key_path.exists():
        sys.exit(f"no {key_path}. Run sign_badge.py --keygen first: the same "
                 f"key signs certificates and commitments.")
    return json.loads(key_path.read_text())


def sign(args, key_path):
    key = load_key(key_path)
    private = Ed25519PrivateKey.from_private_bytes(
        base64.b64decode(key["private"]))

    plan = pathlib.Path(args.plan)
    if not plan.exists():
        sys.exit(f"no plan at {plan}")
    plan_text = plan.read_text(encoding="utf-8")
    if not plan_text.strip():
        sys.exit("the plan is empty. An empty commitment commits to nothing.")

    inputs = []
    for pattern in args.files or []:
        # the shell usually expands these already; glob.glob is used rather
        # than Path().glob because the latter refuses absolute patterns
        for name in sorted(glob.glob(pattern)) or [pattern]:
            f = pathlib.Path(name)
            if not f.is_file():
                sys.exit(f"no such file: {f}")
            inputs.append({"name": f.name, "sha256": sha256_file(f),
                           "bytes": f.stat().st_size})
    if not inputs:
        print("WARNING: no input files listed. The commitment then fixes the "
              "plan but not the data it will be run on.", file=sys.stderr)

    commitment = {
        "kind": "analysis-plan-commitment",
        "engagement": args.engagement,
        "client": args.client,
        "line": args.line,
        "committed_at": datetime.datetime.now(datetime.timezone.utc)
                        .isoformat(timespec="seconds"),
        "plan_sha256": hashlib.sha256(plan_text.encode("utf-8")).hexdigest(),
        "plan_name": plan.name,
        "inputs": inputs,
        "blinded": bool(args.blinded),
    }
    if args.amends:
        commitment["amends"] = args.amends
        commitment["reason"] = args.reason or ""
    if args.note:
        commitment["note"] = args.note

    commitment = jsonable(commitment)
    signature = private.sign(canonical(commitment))
    document = {"commitment": commitment, "signature": b64(signature),
                "algorithm": "Ed25519"}
    text = json.dumps(document, indent=2, ensure_ascii=False)

    ARCHIVE.mkdir(exist_ok=True)
    stem = args.engagement + ("-amend-" + commitment["committed_at"][:19]
                              .replace(":", "") if args.amends else "")
    out = pathlib.Path(args.out or f"{stem}-precommit.json")
    out.write_text(text, encoding="utf-8")
    (ARCHIVE / f"{stem}-precommit.json").write_text(text, encoding="utf-8")

    print(f"{out}")
    print(f"  engagement {args.engagement}   plan {commitment['plan_sha256'][:16]}…")
    print(f"  {len(inputs)} input file(s) fixed")
    print(f"  archived in {ARCHIVE}")
    print()
    print("Send this file to the client NOW, before the data is unsealed.")
    print("They verify it at ailink.ca/precommit.html. Do not edit the plan "
          "after this point; a real change is a separate --amend.")


def audit(key_path):
    if not ARCHIVE.exists() or not any(ARCHIVE.glob("*.json")):
        sys.exit(f"nothing in {ARCHIVE} yet.")
    key = load_key(key_path)
    public = Ed25519PublicKey.from_public_bytes(base64.b64decode(key["public"]))

    problems, n = [], 0
    for path in sorted(ARCHIVE.glob("*.json")):
        n += 1
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
            public.verify(base64.b64decode(doc["signature"]),
                          canonical(doc["commitment"]))
        except Exception as exc:
            problems.append(f"{path.name}: {type(exc).__name__} — does not "
                            f"verify against this key, or the file changed")
    print(f"{n} commitment(s) in {ARCHIVE}")
    for p in problems:
        print("  PROBLEM " + p)
    if problems:
        sys.exit(f"\n{len(problems)} problem(s).")
    print("every commitment verifies against the issuer key.")


def main():
    p = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--plan", help="the analysis plan, as a text or markdown file")
    p.add_argument("--files", nargs="*", help="raw input files to fix by hash")
    p.add_argument("--client"); p.add_argument("--engagement")
    p.add_argument("--line", default="C", choices=["C", "C+", "D"])
    p.add_argument("--blinded", action="store_true",
                   help="the data arrived with group labels already coded")
    p.add_argument("--note"); p.add_argument("--out")
    p.add_argument("--amend", dest="amends", metavar="ENGAGEMENT",
                   help="sign an amendment to an earlier commitment")
    p.add_argument("--reason", help="why the plan changed (required with --amend)")
    p.add_argument("--audit", action="store_true")
    p.add_argument("--key", default=str(DEFAULT_KEY))
    args = p.parse_args()

    key_path = pathlib.Path(args.key)
    if args.audit:
        return audit(key_path)
    if args.amends and not args.reason:
        p.error("--amend needs --reason: an unexplained amendment is worth "
                "nothing to a reviewer")
    if args.amends and not args.engagement:
        args.engagement = args.amends
    missing = [f for f in ("plan", "client", "engagement")
               if not getattr(args, f)]
    if missing:
        p.error("need " + ", ".join("--" + m for m in missing))
    if key_path.name.endswith("demo.json"):
        print("WARNING: signing with the DEMO key. A commitment signed with it "
              "proves nothing.", file=sys.stderr)
    sign(args, key_path)


if __name__ == "__main__":
    main()
