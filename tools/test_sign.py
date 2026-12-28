#!/usr/bin/env python3
"""Tests for tools/sign.py.

The one that matters most is cross_language(): Python and JavaScript each
build the canonical bytes independently, and a signature only verifies if
they agree exactly. Python writing 24.0 where JavaScript writes 24 was a real
bug once; these vectors are there so it cannot come back quietly.
"""
import json
import os
import pathlib
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import sign  # noqa: E402

FAILED = []


def check(name, ok, extra=""):
    print(f"  {'ok  ' if ok else 'FAIL'} {name}" + ("" if ok or not extra else f" — {extra}"))
    if not ok:
        FAILED.append(name)


ARCHIVE = tempfile.mkdtemp(prefix="ailink-test-archive-")


def run(*args, cwd=None):
    """Every invocation writes into a throwaway archive. Running the tests
    used to add fixture documents to tools/issued/ and the real register,
    so --audit then reported duplicates that no one had issued."""
    env = dict(os.environ, AILINK_ARCHIVE=ARCHIVE)
    # encoding is explicit: with text=True alone Python decodes using the
    # platform's locale encoding, which on Windows is the ANSI code page
    # (cp1252), while sign.py and node both emit UTF-8. The canonical-JSON
    # vectors are deliberately non-ASCII, so that mismatch is not theoretical.
    return subprocess.run([sys.executable, str(HERE / "sign.py"), *args],
                          capture_output=True, text=True, encoding="utf-8",
                          cwd=cwd or ROOT, env=env)


# ---------------------------------------------------------------- canonical

GOLDEN = [
    {"plain": "ascii", "n": 1},
    {"zh": "荣丽玮", "fr": "Élise Côté-O'Brien"},
    {"emoji": "🧬", "nested": {"b": [1, 2], "a": {}}},
    {"whole_float": 24.0, "real_float": 1.5, "zero": 0, "neg": -3},
    {"empty_list": [], "empty_obj": {}, "t": True, "f": False, "nil": None},
    {"quote": 'he said "no"', "slash": "a/b\\c", "tab": "x\ty"},
    {"b": 2, "a": 1, "C": 3, "_": 4},          # key order must not matter
]


def cross_language():
    """Build the same bytes in both languages and require they match."""
    prepared = [sign.jsonable(v) for v in GOLDEN]
    py = [sign.canonical(v).decode() for v in prepared]

    # Load the REAL implementation from assets/ailink-verify.js rather than a
    # copy pasted into this file. A copy would stay green while the shipped
    # one broke, which is the only way this test could ever mislead.
    js = r"""
const fs = require('fs');
global.window = {};
const src = fs.readFileSync(process.argv[2], 'utf8');
(0, eval)(src);
const canonical = window.AILINK_VERIFY.canonical;
if (typeof canonical !== 'function') { throw new Error('canonical not exported'); }
console.log(JSON.stringify(JSON.parse(process.argv[1]).map(canonical)));
"""
    verify_js = str(ROOT / "assets" / "ailink-verify.js")
    out = subprocess.run(["node", "-e", js, json.dumps(prepared, ensure_ascii=False), verify_js],
                         capture_output=True, text=True, encoding="utf-8")
    if out.returncode != 0:
        return check("cross-language canonical bytes", False, out.stderr.strip()[:120])
    jsv = json.loads(out.stdout)

    for i, (a, b) in enumerate(zip(py, jsv)):
        check(f"canonical vector {i + 1} matches in both languages", a == b,
              f"py={a[:60]!r} js={b[:60]!r}")


def validation():
    r = run("certificate", "--kid", "demo", "--name", "", "--course", "C",
            "--date", "2026-01-01", "--hours", "1")
    check("a blank name is refused", r.returncode != 0 and "name" in r.stderr)

    r = run("certificate", "--kid", "demo", "--name", "A", "--course", "C",
            "--date", "15/07/2026", "--hours", "1")
    check("a non-ISO date is refused", r.returncode != 0 and "YYYY-MM-DD" in r.stderr)

    r = run("certificate", "--kid", "demo", "--name", "A", "--course", "C",
            "--date", "2026-02-30", "--hours", "1")
    check("a date that does not exist is refused", r.returncode != 0)

    r = run("certificate", "--kid", "demo", "--name", "A", "--course", "C",
            "--date", "2026-01-01", "--hours", "-5")
    check("negative hours are refused", r.returncode != 0)

    r = run("certificate", "--kid", "demo", "--name", "A", "--course", "C",
            "--date", "2026-01-01", "--hours", "1",
            "--repo", "javascript:alert(1)")
    check("a javascript: repository URL is refused", r.returncode != 0,
          "this one ends up in an href on the page")

    r = run("--keygen", "--kid", "../../etc/passwd")
    check("a path-traversal kid is refused", r.returncode != 0)

    r = run("certificate", "--kid", "no-such-key", "--name", "A", "--course", "C",
            "--date", "2026-01-01", "--hours", "1")
    check("an unknown kid is refused with a useful message",
          r.returncode != 0 and "keygen" in r.stderr)


def new_refusals():
    r = run("certificate", "--kid", "demo", "--name", "A", "--course", "C",
            "--date", "2026-01-01", "--hours", "NaN")
    check("NaN hours are refused (they used to emit invalid JSON)",
          r.returncode != 0 and "finite" in r.stderr)

    r = run("certificate", "--kid", "demo", "--name", "A", "--course", "C",
            "--date", "2026-01-01", "--hours", "inf")
    check("infinite hours are refused", r.returncode != 0)

    r = run("certificate", "--kid", "demo", "--name", "A", "--course", "C",
            "--date", "2026-01-01", "--hours", "1", "--repo", "http://x.test")
    check("an http:// repository is refused, not only javascript:",
          r.returncode != 0)

    with tempfile.TemporaryDirectory() as tmp:
        out = pathlib.Path(tmp) / "a.json"
        a = run("certificate", "--kid", "demo", "--name", "A", "--course", "C",
                "--date", "2026-01-01", "--hours", "1", "--id", "DUP-1",
                "--out", str(out))
        b = run("certificate", "--kid", "demo", "--name", "B", "--course", "C",
                "--date", "2026-01-01", "--hours", "1", "--id", "DUP-1",
                "--out", str(out))
        check("re-issuing the same id is refused",
              a.returncode == 0 and b.returncode != 0,
              f"first={a.returncode} second={b.returncode}")


def id_is_sanitised():
    with tempfile.TemporaryDirectory() as tmp:
        out = pathlib.Path(tmp) / "c.json"
        r = run("certificate", "--kid", "demo", "--name", "A", "--course", "C",
                "--date", "2026-01-01", "--hours", "1",
                "--id", "../../escaped", "--out", str(out))
        escaped = pathlib.Path(tmp).parent / "escaped.json"
        check("an id with slashes cannot write outside the archive",
              not escaped.exists(), str(escaped))


def atomic_write():
    with tempfile.TemporaryDirectory() as tmp:
        target = pathlib.Path(tmp) / "deep" / "a.json"
        sign.write_atomic(target, "hello")
        check("write_atomic creates missing directories", target.read_text(encoding="utf-8") == "hello")
        leftovers = list(target.parent.glob(".tmp-*"))
        check("write_atomic leaves no temporary file behind", not leftovers)


def round_trip():
    with tempfile.TemporaryDirectory() as tmp:
        plan = pathlib.Path(tmp) / "plan.md"
        plan.write_bytes(b"line one\r\nline two\r\n")   # CRLF on purpose
        out = pathlib.Path(tmp) / "pre.json"
        r = run("precommit", "--kid", "demo", "--engagement", "T-1",
                "--client", "X", "--line", "C+", "--plan", str(plan),
                "--out", str(out))
        check("a pre-registration signs", r.returncode == 0, r.stderr.strip()[:90])
        if out.exists():
            doc = json.loads(out.read_text(encoding="utf-8"))
            import hashlib
            raw = hashlib.sha256(plan.read_bytes()).hexdigest()
            check("the plan is hashed as raw bytes, not decoded text",
                  doc["payload"]["plan_sha256"] == raw,
                  "CRLF files would otherwise hash differently than the browser sees them")
            check("the document names its key", doc.get("kid") == "demo")
            check("the document names its format version", doc.get("v") == 4)
            check("the document names its kind", doc.get("kind") == "pre-registration")
            check("the signature covers the envelope, not just the payload",
                  set(doc) == {"v", "kind", "kid", "payload", "signature", "algorithm"})

        r = run("precommit", "--kid", "demo", "--engagement", "T-2",
                "--client", "X", "--line", "C+", "--plan", str(plan),
                "--amends", "T-1", "--out", str(pathlib.Path(tmp) / "b.json"))
        check("an amendment without a reason is refused", r.returncode != 0)


def fixture_line_endings():
    """The signed sample locks this file's bytes. On Windows, Git rewrites
    line endings on checkout unless .gitattributes forbids it, and the hash
    silently stops matching — on Windows only, never in CI."""
    import hashlib
    plan = ROOT / "tools" / "fixtures" / "plan.md"
    raw = plan.read_bytes()
    check("the fixture has no CRLF line endings", b"\r\n" not in raw)
    doc = json.loads((ROOT / "sample-precommit.json").read_text(encoding="utf-8"))
    check("the fixture still matches the hash in the signed sample",
          hashlib.sha256(raw).hexdigest() == doc["payload"]["plan_sha256"],
          "if this fails on Windows, check .gitattributes")
    attrs = (ROOT / ".gitattributes")
    check(".gitattributes protects the fixtures",
          attrs.exists() and "tools/fixtures/** -text" in attrs.read_text(encoding="utf-8"))


print("signing tool")
fixture_line_endings()
cross_language()
validation()
new_refusals()
id_is_sanitised()
atomic_write()
round_trip()

print(f"\n{len(FAILED)} failure(s)" if FAILED else "\nsigning tool behaves correctly")
sys.exit(1 if FAILED else 0)
