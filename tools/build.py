#!/usr/bin/env python3
"""Build the publishable site into dist/, and refuse to build an unsafe one.

    python tools/build.py            build dist/
    python tools/build.py --check    gate only, build nothing

There is exactly one deployment model: the repository holds everything —
tools, tests, notes — and ONLY dist/ is ever published. Nothing is excluded
by hand at upload time. A file reaches the public because this script copies
it, not because somebody remembered not to delete it.

The gate below is the point of the whole file. Every rule in it exists
because the alternative is a rule written in a README that somebody has to
remember at the wrong moment.
"""
import fnmatch
import hashlib
import json
import pathlib
import re
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

# ---------------------------------------------------------------- whitelist
# Only these reach the public. Adding a page means adding it here, which is
# the moment to ask whether it should be public at all.
PUBLISH = [
    "index.html",
    "CNAME",
    "favicon.ico",
    "bgpic.jpg",
    "red-png-square.png",
    "sample-certificate.json",
    "sample-precommit.json",
    "assets/*.css",
    "assets/*.js",
    "assets/webfonts/*.woff2",
    "training/index.html",
    "review/index.html",
    "audit/index.html",
    "certificate/index.html",
    "preregistration/index.html",
    "contact/index.html",
    "kollata/index.html",
    "kollata/start/index.html",
    "kollata/report/index.html",
    "python/index.html",
    "python/data.json",
    "python/versions.json",
    # archived editions: the DATA is frozen in source, the PAGE is generated
    # from python/index.html below. Keeping a second copy of the page in
    # source is what produced the broken links in the first place.
    "python/*/data.json",
    # /training, /review, /audit and /certificate are directories. A flat page
    # of the same name shadows the directory on GitHub Pages, so the stub was
    # answering /review/ with a redirect to /review/ and looping; the real page
    # was reachable only at /review/index.html. Deleting the stubs restores the
    # normal behaviour, where /review redirects to /review/ on its own.
    # precommit has no directory of its own, so its stub stays.
    "precommit.html",
]

# Nothing matching these may ever appear in dist/, whatever the whitelist says.
# The whitelist is what we meant; this is what we refuse regardless.
FORBIDDEN = [
    "*.key", "*.pem", "*.p12", ".env", ".env.*",
    "tools/*", "tools/**/*",
    "*/keys/*", "keys/*",
    "issuer_key*.json", "*issued*", "*precommits*",
    "register.jsonl", "*.log",
    "node_modules/*", ".git/*", "package.json", "package-lock.json",
    "README.md", "*.md",
    "*token*", "*secret*", "*credential*", "AILINK-*.json",
    # LICENSE files stay in the repository, where people look for them
    "LICENSE", "LICENSE-*",
]

# The first version matched only `"private":` with the quotes. The one file a
# real key is most likely to be pasted into — assets/ailink-keys.js — is
# written in bare-key JavaScript style, where `private: "..."` is the natural
# thing to type, and that slipped straight through. Ed25519 keys here are bare
# base64 with no PEM header, so the second pattern never applied either.
# Two scans, because one pattern cannot do both jobs.
#
# This one is for the shapes only a key file has. A bare word like `seed:`
# cannot go here: the Python course teaches reproducibility, so `seed` and
# `private` appear hundreds of times in data.json as ordinary teaching code.
FORBIDDEN_CONTENT = [
    (re.compile(rb'"private"\s*:'), "a private key field"),
    (re.compile(rb"-----BEGIN [A-Z ]*PRIVATE KEY-----"), "a PEM private key"),
]

# This one is for the value, not the name. An Ed25519 private key is 32 bytes,
# which is 44 base64 characters. A long base64 string sitting next to a
# key-ish word is a key, whatever quoting style it was written in — which is
# the case the first scan missed: assets/ailink-keys.js is bare-key
# JavaScript, so `private: "..."` is the natural thing to paste there and it
# went straight through.
SECRET_SHAPED = re.compile(
    rb"""(?is)(private|secret|seed)\w*["']?\s*[:=]\s*["'][A-Za-z0-9+/]{42,}={0,2}["']""")


class Gate(Exception):
    pass


DEMO_PUBLIC_KEY = "g0sKgeJv8EBgo8p4ZaROXiLzuQj+MZrRd8AjXP8V0ns="
KNOWN_STATUSES = {"demo", "active", "retired", "revoked"}


def parse_keys() -> list[dict]:
    """Read the key list out of assets/ailink-keys.js properly.

    The first version matched `status: "active"` with a regular expression
    over the whole file, so the commented-out example key counted as a real
    one. Comments are stripped and the list is parsed as JSON, and the demo
    key is recognised by its PUBLIC KEY VALUE rather than by its kid, so
    renaming it cannot slip it past this check.
    """
    src = (ROOT / "assets" / "ailink-keys.js").read_text()
    body = src[src.index("keys:"):]
    body = body[body.index("["):]
    depth, end = 0, None
    for i, ch in enumerate(body):
        if ch == "[":
            depth += 1
        elif ch == "]":
            depth -= 1
            if depth == 0:
                end = i + 1
                break
    if end is None:
        raise Gate("assets/ailink-keys.js: could not find the end of the key list.")
    text = body[:end]
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)       # block comments
    text = re.sub(r"(?m)//.*$", "", text)                    # line comments
    text = re.sub(r"(\w+)\s*:", r'"\1":', text)              # bare keys -> JSON
    text = re.sub(r",\s*([\]}])", r"\1", text)                # trailing commas
    try:
        keys = json.loads(text)
    except json.JSONDecodeError as e:
        raise Gate(f"assets/ailink-keys.js: the key list is not readable ({e}). "
                   f"The release gate cannot check it, so it will not build.")
    if not isinstance(keys, list) or not keys:
        raise Gate("assets/ailink-keys.js holds no keys.")
    return keys


def problems_in_keys() -> list[str]:
    """The demo key must not be live. This was once a paragraph in a README;
    here it stops the build."""
    out = []
    keys = parse_keys()

    for k in keys:
        status = k.get("status")
        if status not in KNOWN_STATUSES:
            raise Gate(f"key {k.get('kid')!r} has status {status!r}, which the "
                       f"verifier does not recognise. It would refuse every "
                       f"document signed by that key. Known statuses: "
                       f"{sorted(KNOWN_STATUSES)}.")

    demo = [k for k in keys if k.get("public") == DEMO_PUBLIC_KEY]
    for k in demo:
        if k.get("status") in {"active", "retired"}:
            raise Gate(
                f"the demonstration key is listed as {k['status']!r} under kid "
                f"{k.get('kid')!r}. Its private half ships with this project, so "
                f"anyone could forge a document this site would accept. "
                f"Refusing to build.")

    active = [k for k in keys if k.get("status") == "active"]
    if not active:
        out.append("no key is active, so every document verifies as a "
                   "demonstration only. That is the right state for a showcase "
                   "site; run tools/sign.py --keygen before issuing anything real.")
    if demo and demo[0].get("status") == "demo":
        out.append("the demonstration key is listed. The verifier refuses to "
                   "call anything it signed valid, which is correct: the demo "
                   "samples this site publishes need it listed to say so. "
                   "Leave it, and add a real key beside it.")
    return out


def collect() -> list[pathlib.Path]:
    chosen: list[pathlib.Path] = []
    for pattern in PUBLISH:
        matches = sorted(ROOT.glob(pattern))
        if not matches:
            raise Gate(f"whitelist entry {pattern!r} matches nothing. Fix the "
                       f"list rather than letting the site ship short.")
        for m in matches:
            if m.is_file() and m not in chosen:
                chosen.append(m)
    return chosen


def forbidden(rel: str) -> str | None:
    for pattern in FORBIDDEN:
        if fnmatch.fnmatch(rel, pattern):
            return pattern
    return None


def archive_links(html: str) -> str:
    """An archived edition sits one level deeper than the live catalogue, so
    every ../ in it pointed into python/ instead of the site root. Root-
    relative links are correct at any depth; this is why the archive is
    generated rather than copied."""
    html = re.sub(r'(href|src)="\.\./(?!\.)', r'\1="/', html)
    return html


def build(check_only: bool = False) -> None:
    notes = problems_in_keys()

    files = collect()
    staged: list[tuple[pathlib.Path, str]] = []
    for f in files:
        rel = f.relative_to(ROOT).as_posix()
        hit = forbidden(rel)
        if hit:
            raise Gate(f"{rel} matches the forbidden pattern {hit!r} and would "
                       f"have been published. Refusing to build.")
        staged.append((f, rel))

    for f, rel in staged:
        blob = f.read_bytes()
        for rx, what in FORBIDDEN_CONTENT:
            if rx.search(blob):
                raise Gate(f"{rel} contains {what}. Refusing to build.")
        if SECRET_SHAPED.search(blob):
            raise Gate(f"{rel} holds something shaped like a secret key: a long "
                       f"base64 value beside 'private', 'secret' or 'seed'. "
                       f"Refusing to build. If this is a false alarm, rename the "
                       f"field rather than loosening the check.")

    if check_only:
        # Validate the archive plan too. --check used to skip it, so a bad
        # versions.json produced a green gate and a failed build.
        versions = json.loads((ROOT / "python" / "versions.json").read_text())
        for edition in versions.get("editions", []):
            version = str(edition.get("version", ""))
            if not re.fullmatch(r"[0-9]{4}\.[0-9]{2}", version):
                raise Gate(f"versions.json: {version!r} is not a version of the "
                           f"form YYYY.MM.")
            rel_path = edition.get("path") or f"./{version}/"
            if ".." in rel_path or rel_path.startswith("/"):
                raise Gate(f"versions.json: path {rel_path!r} escapes python/.")
            if not (ROOT / "python" / version / "data.json").exists():
                raise Gate(f"versions.json lists edition {version!r} but "
                           f"python/{version}/data.json is missing.")
        print(f"gate passed: {len(staged)} files would be published")
        for n in notes:
            print("  note: " + n)
        return

    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir()

    for f, rel in staged:
        out = DIST / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(f, out)

    staged += archived_editions()
    extras(staged)
    total = sum(p.stat().st_size for p in DIST.rglob("*") if p.is_file())
    print(f"dist/: {len(list(DIST.rglob('*')))} entries, {total/1048576:.1f} MB")
    for n in notes:
        print("  note: " + n)


def archived_editions() -> list:
    """Generate each archived edition's page from the one live page.

    versions.json is the source of truth for which editions exist and where
    they live; the page is produced from python/index.html with its ../ links
    made root-relative, because an archive sits one level deeper than the
    catalogue it was copied from.
    """
    versions = json.loads((ROOT / "python" / "versions.json").read_text())
    page = (ROOT / "python" / "index.html").read_text(encoding="utf-8")
    made = []
    for edition in versions.get("editions", []):
        version = str(edition.get("version", ""))
        if not re.fullmatch(r"[0-9]{4}\.[0-9]{2}", version):
            raise Gate(f"versions.json: {version!r} is not a version of the form "
                       f"YYYY.MM. The build will not create a directory from it.")
        rel_path = edition.get("path") or f"./{version}/"
        if ".." in rel_path or rel_path.startswith("/"):
            raise Gate(f"versions.json: path {rel_path!r} escapes the python/ "
                       f"directory. Refusing to build.")
        folder = DIST / "python" / version
        if not (folder / "data.json").exists():
            raise Gate(f"versions.json lists edition {version!r} but "
                       f"python/{version}/data.json is not in the "
                       f"whitelist or not in the repository.")
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "index.html").write_text(archive_links(page), encoding="utf-8")
        made.append((folder / "index.html", f"python/{version}/index.html"))
    return made


def extras(staged) -> None:
    """Files the site should have and did not: a 404, robots, a sitemap, and
    the licence texts the README promises."""
    # Every published page, not only the ones called index.html. Redirect
    # stubs are excluded — they carry noindex.
    REDIRECTS = {"precommit.html"}
    urls = []
    for _, rel in staged:
        if not rel.endswith(".html") or rel in REDIRECTS or rel == "404.html":
            continue
        urls.append("/" if rel == "index.html"
                    else "/" + (rel[: -len("index.html")] if rel.endswith("/index.html")
                                else rel))

    (DIST / "robots.txt").write_text(
        "User-agent: *\n"
        "Allow: /\n"
        "Disallow: /audit/\n"          # not open until the insurance is in force
        "Sitemap: https://ailink.ca/sitemap.xml\n")

    # The audit line is not open yet; archived Python editions are frozen
    # copies of the current one and would compete with it in search. The
    # privacy pages are real pages people are entitled to find.
    def listed(u: str) -> bool:
        if u.startswith("/audit"):
            return False
        return not re.fullmatch(r"/python/[0-9]{4}\.[0-9]{2}/", u)

    body = "".join(f"  <url><loc>https://ailink.ca{u}</loc></url>\n"
                   for u in urls if listed(u))
    (DIST / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{body}</urlset>\n")

    (DIST / "404.html").write_text(
        '<!DOCTYPE html>\n<html lang="en"><head><meta charset="UTF-8">\n'
        '<title>Not found — AILINK</title>\n'
        '<link rel="stylesheet" href="/assets/ailink.css"></head>\n'
        '<body><section class="page-head hero"><div class="container">\n'
        '<h1>That page is not here</h1>\n'
        '<p>It may have moved. The <a href="/">home page</a> lists everything '
        'this site holds.</p>\n'
        '</div></section></body></html>\n')


def main() -> None:
    try:
        build(check_only="--check" in sys.argv)
    except Gate as e:
        print("BUILD REFUSED: " + str(e), file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
