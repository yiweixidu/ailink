# ailink.ca

The site for AILINK / LIENAI: the Python curriculum, the training, review and
audit lines, Kollata, and the two document verifiers.

## One deployment model

**The repository is not the website. `dist/` is the website.**

That is the whole rule. There is no second method, no list of files to leave
out at upload time, and nothing to remember.

```
python tools/build.py          # assembles dist/ from an explicit whitelist
```

`tools/build.py` copies only what `PUBLISH` names, and refuses to build at all
if anything in `FORBIDDEN` would reach `dist/` — tools, keys, notes, the test
fixtures, a file containing a private key. Publishing works because the build
refuses to do the wrong thing, not because the person running it was careful.

Publishing is done by the workflow in `.github/workflows/ci.yml`, which builds
`dist/` and deploys **only that** to GitHub Pages. Set Settings → Pages →
Source to **GitHub Actions**, not to a branch: `dist/` is gitignored, so a
branch deployment would publish the repository root — tools, keys and all —
which is exactly what the build exists to prevent.

After the first deploy, check that `https://ailink.ca/tools/sign.py`,
`/README.md` and `/package.json` all return 404. If any of them loads, Pages
is still serving the repository root.

**To roll back:** `git revert` the commit, run `python tools/build.py` again,
and publish the new `dist/`. `dist/` is rebuilt from scratch every time, so a
rollback cannot leave a stale file behind.

## Before this issues anything real

The site ships with a **demonstration signing key whose private half is in
this repository**. Anyone who downloads it can sign a document with it. So
the verifier refuses to call anything signed by it valid — it says, in both
languages, that the signature is good but proves nothing.

To issue real certificates or pre-registrations:

```
python tools/sign.py --keygen --kid 2027a
```

It writes `tools/keys/2027a.json` (gitignored — keep it off the web server and
back it up somewhere you control) and prints a public key. Add that key to
`assets/ailink-keys.js` with `status: "active"` and set the demo key to
`"revoked"`.

Losing a private key means you cannot sign again. Replacing one does **not**
invalidate what it already signed: every document names its key by `kid`, so
old documents keep verifying against a key marked `"retired"`. That is what
the key list is for.

The build refuses outright if the demo key is ever marked `"active"`.

## Checks

```
npm ci && pip install -r requirements.txt
npm run ci
```

which runs, in order:

| command | what it protects |
|---|---|
| `npm run check` | every page's bilingual keys, markup fallbacks and links — it walks the site rather than taking a list, because a page added later used to go unchecked |
| `node tools/test_verify.mjs` | both verifiers, including that the demo key cannot produce a pass |
| `node tools/test_contact.mjs` | the contact form cannot lose a message, even with the network down |
| `node tools/test_catalogue.mjs` | the Python catalogue still renders when `localStorage` throws |
| `python3 tools/test_sign.py` | input validation, atomic writes, and that Python and JavaScript build identical signing bytes |
| `python3 tools/build.py --check` | the release gate |
| build, then check `dist/` | the built site, which is what people actually get |

`package-lock.json` is committed on purpose: without it, two machines resolve
different jsdom versions and a verifier test can pass on one and fail on the
other.

## Layout

```
index.html              home
training/ review/ audit/ certificate/ preregistration/ contact/ kollata/
python/                 the 100-project catalogue
python/<version>/       archived editions: frozen data, page generated at build
assets/                 stylesheet, shared scripts, translations, self-hosted icons
tools/                  build, checks, tests, signing — never published
*.html at the root      redirect stubs for the old flat addresses, nothing more
```

The old flat addresses (`training.html` and the rest) are redirect stubs with
a canonical link. They hold no content: keeping a second copy of each page is
what let the two versions drift apart, and they had already drifted.

Archived Python editions keep their own frozen `data.json`, but their page is
generated from `python/index.html` at build time with relative links rewritten
to root-relative. A hand-copied archive is how `../training/` came to point at
`python/training/`.

## Outside dependencies

Icons (Font Awesome 7) and the Inter typeface are **self-hosted** — not for
performance but because a visitor's browser should not have to tell a third
party that they are reading this site, and because the pages should work on a
network that blocks one. The contact form posts directly to the
Appwrite REST API with `fetch`; no third-party script runs on that path, and
if the request fails the typed message stays on screen with an email fallback.

Pyodide is still loaded from a CDN by the Python catalogue, pinned to a
version, on demand, with a visible error and a retry if it fails. It is about
ten megabytes; self-hosting it here would not be reasonable, and nothing but
the in-browser exercises stops working when it is unavailable.

## What this site does not do

There is nothing ONLINE to look anyone up in. An employer verifies a
certificate by opening the file the holder gives them; the site has no
directory, no lookup endpoint and no database behind it.

AILINK itself does keep a record. `tools/sign.py` writes a copy of every
document it issues to `tools/issued/`, with the holder's name, and appends a
line to a register. That archive is how a lost certificate gets reissued and
how we can say what we have issued — and it is personal information under
Quebec's Law 25, held on one machine, never published, never synced. Say that
plainly rather than claiming no record exists: an earlier version of this file
said AILINK kept "no database of issued documents" while `.gitignore` three
directories away correctly described that same archive as Law 25 personal
information. Two independent reviews caught the contradiction.

A pre-registration's `committed_at` is the issuer's own clock, attested by the
issuer. It is not a third-party timestamp, and the page says so. If a
commitment ever needs to stand against a determined challenge, anchor the
document's sha256 with an RFC 3161 timestamp authority and keep the token
beside it.

## What the certificates are, and what they are not

They are **attestations of training**, not academic credentials. AILINK is not
an educational institution, grants no diploma and confers no academic credit.
A certificate says a named person sat a course and did the work, signed by the
person who marked it.

AILINK's CPMT *agrément* is **applied for and not yet granted**. Until it is,
nothing about this training may be described as government-recognised, and the
certificate page says so.

**Even after the agrément is granted, the certificate is still not
"government-recognised."** The agrément recognises the *provider*, not the
course and not the attestation, and the CPMT's own advertising rules forbid
implying otherwise. What becomes sayable on that day is:

> AILINK is a training provider *agréé* by the Commission des partenaires du
> marché du travail (agrément no. ____, valid to ____). Our invoices therefore
> count toward an employer's 1% training obligation. The agrément recognises
> AILINK as a provider; it is not an approval of the course content, and the
> certificate is not a diploma.

On that day, two things change in this repository: replace `self_b` in
`assets/i18n-certificate.js` with wording that says the agrément covers the
provider and not the content, and start passing `--employer` to
`tools/sign.py` for anyone whose employer is claiming the 1% — the CPMT
requires the attestation to name them.

## Retention

**Six years after the end of the year a document was issued**, then destroy it.

That is not an invented number: it is the period Revenu Québec requires for
the records and supporting documents behind a training expense, so it is the
same period the client needs the invoice for. Law 25 art. 23 requires
destruction once the purpose is met, and six years satisfies both.

Destroying `tools/issued/` **does not invalidate a single certificate**.
Verification uses the public keys in `assets/ailink-keys.js` and the file the
holder is holding; the archive is never consulted, and a key marked `retired`
still verifies everything it signed. The archive exists so AILINK can reissue
a lost certificate and say what it has issued — not so that certificates can
be checked.

Before the first scheduled destruction, `tools/sign.py --audit` needs a
tombstone: today it treats a missing document as corruption and tells you to
restore from backup, which is exactly the wrong advice for a deletion that was
required by law or asked for by the person named in it.

## Licences

Code MIT (`LICENSE`). Course content CC BY 4.0 (`LICENSE-CONTENT`).
