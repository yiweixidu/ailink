# ailink.ca

The website. This folder is the whole site; the repository that holds it is
served directly by GitHub Pages.

**Read "What must never be uploaded" below before the first push.** It is the
only part of this file that can cost you something if you skip it.

---

## What must never be uploaded

### The one thing to understand first

**This repository is the website.** GitHub Pages serves every committed file
at `https://ailink.ca/<path>`, whether or not any page links to it. There is
no such thing as a file that is in the repository but not on the site. So
"what must not be uploaded" and "what must not be committed" are the same
question, and `.gitignore` in this folder is the answer to both.

**Git keeps history.** A file committed once and deleted in a later commit is
still in the history and still recoverable by anyone who clones the
repository. For a private key, deleting it is therefore not a fix. The only
fix is to generate a new key — and every certificate signed with the old one
stops verifying. This is why the rule is to keep these things out in the first
place rather than to clean up afterwards.

### The list

| Never commit | Why |
|---|---|
| `tools/issuer_key.json` | Signs every certificate and pre-registration AILINK issues. Anyone holding it can forge both. |
| `tools/issued/` | Your copy of every certificate issued, with holders' names. Personal information under Quebec's Law 25. |
| `tools/precommits/` | Signed analysis plans and the hashes of clients' raw data. Client records. |
| Any client data | Raw data, spreadsheets, sequencing files. Including "just for a test". |
| `.env`, credentials, tokens | The usual reasons. |
| `WhitePaper2.0.pdf` | Retired with FluBroad-Voice. See below — this one needs a deletion, not an ignore. |

`.gitignore` covers all of these. It also carries the reasoning inline, so
whoever reads it next does not have to guess which lines matter.

### The one deliberate exception

`tools/issuer_key.demo.json` **is** committed, on purpose. It is a throwaway
key so that `sample-certificate.json` and `sample-precommit.json` verify on a
fresh clone and the verifier pages can be tried without setting anything up.
Both pages say outright that the site is carrying a demo key and that a check
against it proves nothing.

Never sign a real certificate with it. Replace it before the site goes live —
see "Before this goes live" below.

### Two things `.gitignore` cannot do for you

1. **It does not remove what is already published.** `WhitePaper2.0.pdf` is
   ignored here, but a copy is already in the repository from before. Ignoring
   a tracked file changes nothing. Delete it:

       git rm WhitePaper2.0.pdf && git commit -m "remove retired white paper"

   Until you do, it stays reachable at `ailink.ca/WhitePaper2.0.pdf` with
   nothing linking to it.

2. **It does not protect a file you force past it.** `git add -f` overrides
   `.gitignore` without warning. If you ever need to add something by force,
   stop and check what it is.

### If a key was ever committed

Assume it is public from that moment, whatever you do next. Generate a new
one, paste the new public key into `assets/verify.js` and
`assets/verify-precommit.js`, and reissue the certificates signed with the old
key. Rewriting history with `git filter-repo` or BFG does not help: anyone who
cloned in the meantime already has it, and GitHub keeps unreferenced objects
reachable for a while.

### Before you push, once

    git status --short

Nothing under `tools/issued/`, `tools/precommits/`, no `issuer_key.json`, no
`.env`, no client data. Thirty seconds, every time.

---

## Uploading

Upload the contents of this folder to the web root, except `tools/`,
`node_modules/`, `package.json`, `package-lock.json` and `README.md`, which are
not part of the site. Keep `CNAME` and `cv.html` from the current repository —
they are not in here and deleting them would break the domain and that page.

    index.html            home
    training.html         line A
    review.html           lines C and C+
    audit.html            line D — NOT linked from any nav; see below
    certificate.html      the certificate verifier
    python/               the 100-project catalogue (index.html + data.json)
    assets/               stylesheet, shared script, translation bundles
    bgpic.jpg             the background, unchanged
    red-png-square.png    favicon, unchanged
    sample-certificate.json   demo certificate the verifier page can load

`python/` is the built catalogue. Rebuild it with `python build.py` in the
medpy repository and copy `site/index.html` and `site/data.json` here; nothing
else from that repository is published.

## How the site is put together

The old site was one page of anchor sections. It is now five pages, because
training, review and audit are separate offerings that people arrive at from
separate links, and because two of them must not sit in the same panel (see
"Keep review and audit apart" below).

The CSS and the shared behaviour therefore live in `assets/ailink.css` and
`assets/ailink.js` rather than inside `index.html`, so the five pages cannot
drift apart. Everything visual is the original: Inter, Font Awesome 6, the
deep navy `#1e3a8a`, the teal `#0d9488`, the brand red `#dc2626`, translucent
white cards over `bgpic.jpg`, 24px card corners and 40px pill buttons. Those
values were taken from the old `index.html`, not guessed.

The EN|FR toggle works as before — `data-i18n` attributes against a
translations object — with one addition: the choice is remembered in
`localStorage`, so it survives moving between pages. Each page carries its own
translation bundle in `assets/i18n-<page>.js`.

`python/` is the built catalogue. Rebuild it with `python build.py` in the
medpy repository and copy `site/*` here; nothing else from that repository is
published. Old editions stay in `python/<version>/` and are reachable from the
edition bar at the top of the catalogue, so a link handed to a student in
December still shows the December catalogue in July.

## Before this goes live

1. **Replace the issuer key.** `assets/verify.js` ships with a demo key whose
   private half is in `tools/issuer_key.demo.json` — in this folder, and so in
   anyone's hands. A certificate signed with it proves nothing. Run

       python tools/sign_badge.py --keygen

   paste the public key it prints into `ISSUER_PUBLIC_KEY` in
   `assets/verify.js`, set `KEY_IS_DEMO = false`, and keep
   `tools/issuer_key.json` off the web server and out of git. If you lose it you
   cannot sign again; if you replace it, every certificate already issued stops
   verifying.

2. **The funding paragraph on `training.html`** says the CPMT *agrément* is in
   progress and asks people not to budget the training as a claimable expense
   yet. Update it when the agrément is granted — and not before.

3. **Keep `audit.html` out of the navigation** until professional liability
   insurance is in force (operations manual §3). The page is written and
   translated; a comment at the top of it lists the four navs to add the link
   to, and the `nav_audit` key is already translated in every bundle, so it is a
   one-line change per page.

4. **The contact form** still posts to the same Appwrite project as before, with
   the same database and collection ids. Nothing about it changed.

## Keep review and audit apart

`review.html` and `audit.html` are separate pages on purpose, and each states
the three-year rule: AILINK does not audit an institution that has had review or
training work from us within three years, and does not sell review or training
to one it is auditing. Merging them into a single "verification" panel would
read as one service sold two ways, which is exactly what the rule exists to
prevent.

## Certificates

A certificate is a small signed JSON file the holder keeps. There is no
database, no student directory and no lookup endpoint — an employer verifies by
opening the file the candidate gives them. The signature is Ed25519 over a
canonical form of the badge (keys sorted, no insignificant whitespace, UTF-8);
`tools/sign_badge.py` and `assets/verify.js` must build those bytes identically
or nothing verifies. Whole numbers are stored as integers for that reason:
Python writes `24.0` where JavaScript writes `24`.

Issue one with:

    python tools/sign_badge.py --name "..." --course "..." \
        --date 2026-07-15 --hours 24 --repo https://github.com/x/y

### Your own copy

Issuing also writes your copy to `tools/issued/<id>.json` and appends a line to
`tools/issued/register.jsonl` (who, which course, when, and the file's sha256).
That archive is how you reissue a certificate someone has lost and how you
answer "did this person really take the course".

Check it with:

    python tools/sign_badge.py --audit

which re-verifies every file against the public key and against the register,
and reports anything changed, missing or unlisted. Run it after restoring a
backup — a backup you have never read back is not a backup.

Three things about this archive:

- **It never goes on the web server.** It is not in `site`'s upload list above,
  and the verifier page never consults it. The whole design is that there is
  nothing online to look anyone up in.
- **It is personal information under Law 25** — names, courses, dates. Keep it
  encrypted, keep it on a machine you control, and delete entries once you no
  longer need to reissue. Decide that period now and write it down; an archive
  with no end date is the kind of thing a complaint turns up.
- **Back it up with the private key, and separately from the web server.** The
  key alone lets you sign new certificates; the archive alone lets you prove
  what you signed. You want both, and losing the key means every certificate
  already issued stops verifying.

## Checks

    node tools/check_site.mjs index.html training.html review.html \
        audit.html certificate.html
    node tools/test_verify.mjs

The first checks that every `data-i18n` key used in the markup exists, that
English and French carry the same keys, and that no internal link is broken.
The second drives `certificate.html` in a real DOM and requires that a genuine
certificate verifies and that a changed name, a changed date, inflated hours, a
mangled signature, junk input and an unexpected algorithm are all refused.
`npm install` first — they need `jsdom`.
