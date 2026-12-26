/* Checks every page: that each data-i18n key exists in both languages,
   that en and fr carry the same key set, and that internal links resolve. */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { readdirSync, statSync } from 'node:fs';

/* Walk the site rather than trusting the caller to list it. Passing an
   explicit list is how contact, kollata, preregistration and every archived
   Python edition went unchecked: the command still printed "all pages pass".
   An empty run is now a failure, not a green light. */
function allPages(root) {
  const out = [];
  (function walk(dir) {
    for (const name of readdirSync(dir)) {
      if (['node_modules', 'tools', 'dist', '.git'].includes(name)) continue;
      const full = dir + '/' + name;
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.html')) out.push(full.replace(/^\.\//, ''));
    }
  })(root);
  return out.sort();
}

const args = process.argv.slice(2);
const pages = args.length ? args : allPages('.');
if (!pages.length) {
  console.log('FAIL no pages found to check');
  process.exit(1);
}
let bad = 0;
const fail = (m) => { console.log('  FAIL ' + m); bad++; };

for (const page of pages) {
  console.log(page);
  const html = readFileSync(page, 'utf8');

  // pages live either at the root or one folder down, so the bundle is
  // reached as ./assets/... or ../assets/...
  const src = (html.match(/<script src="(\.{1,2}\/assets\/i18n-[a-z]+\.js)"/) || [])[1];
  if (!src) {
    // Legitimate: the Python catalogue and the fitbeat privacy pages carry
    // their own translation mechanism, and a redirect stub holds no text at
    // all. Link-check them; skip the key comparison.
    for (const m of html.matchAll(/(?:href|src)="((?:\.{1,2}|)\/[^"#]*)"/g)) {
      const href = m[1].split('?')[0];   // /favicon.ico?v=2 is a real file
      const target = href.startsWith('/')
        ? resolve('.', '.' + href) : resolve(dirname(page), href);
      if (!existsSync(target) && !existsSync(resolve(target, 'index.html'))) {
        fail(`broken link ${href}`);
      }
    }
    console.log('  no shared i18n bundle — links only');
    continue;
  }
  const bundle = src.split('/').pop();
  const path = resolve(dirname(page), src);
  if (!existsSync(path)) { fail('missing ' + bundle); continue; }

  global.window = {};
  const mod = readFileSync(path, 'utf8');
  (0, eval)(mod);
  const T = global.window.TRANSLATIONS;

  const en = Object.keys(T.en), fr = Object.keys(T.fr);
  for (const k of en) if (!(k in T.fr)) fail(`key "${k}" has no French`);
  for (const k of fr) if (!(k in T.en)) fail(`key "${k}" has no English`);

  const used = new Set();
  for (const m of html.matchAll(/data-i18n(?:-placeholder)?="([^"]+)"/g)) used.add(m[1]);
  // keys fetched from script rather than bound in markup, in the page
  // itself and in every local script it loads
  let scripts = html;
  for (const m of html.matchAll(/<script src="(\.{1,2}\/[^"]+)"/g)) {
    const sp = resolve(dirname(page), m[1]);
    if (existsSync(sp) && !sp.endsWith(bundle)) scripts += readFileSync(sp, 'utf8');
  }
  for (const m of scripts.matchAll(/\bt\(['"]([^'"]+)['"]\)/g)) used.add(m[1]);
  for (const k of used) if (!(k in T.en)) fail(`markup uses "${k}", not in translations`);
  // Keys kept on purpose for markup that is not live yet. nav_audit is
  // translated everywhere so that linking the audit page later is a one-line
  // change in each nav, not a translation round.
  const HELD = new Set(['nav_audit']);
  for (const k of en) {
    if (!used.has(k) && !HELD.has(k)) fail(`translation "${k}" is never used in markup`);
  }

  // The text inside a data-i18n element is the fallback shown if the
  // translation bundle fails to load. It must say the same thing as the
  // English translation, or an edit to one silently leaves the other stale.
  const unescape = (t) => t.replace(/&mdash;/g, '\u2014').replace(/&ndash;/g, '\u2013')
    .replace(/&rsquo;/g, '\u2019').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&[a-z]+;/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  // match to the element's own closing tag, so a fallback containing <em>
  // is compared whole instead of being cut off at the inner tag
  // capture the element's own tag name and match its matching close via a
  // backreference, so a fallback that itself contains <a> or <em> is taken
  // whole instead of being cut short at the inner tag
  const FALLBACK =
    /<(p|h[1-6]|span|div|a|li|button|label|td|th)[^>]*\sdata-i18n="([a-z0-9_]+)"[^>]*>([\s\S]*?)<\/\1>/g;
  for (const m of html.matchAll(FALLBACK)) {
    const [, , key, fallback] = m;
    if (!fallback.trim() || !T.en[key]) continue;
    if (unescape(T.en[key]) !== unescape(fallback)) {
      fail(`"${key}": the markup fallback and the English translation differ`);
    }
  }

  for (const m of html.matchAll(/(?:href|src)="((?:\.{1,2}|)\/[^"#]*)"/g)) {
    const href = m[1].split('?')[0];   // /favicon.ico?v=2 is a real file
    const target = href.startsWith('/')
      ? resolve('.', '.' + href)        // root-relative: against the site root
      : resolve(dirname(page), href);   // ./ and ../: against the page
    if (!existsSync(target) && !existsSync(resolve(target, 'index.html'))) {
      fail(`broken link ${href}`);
    }
  }

  console.log(`  ${used.size} keys, ${en.length} translated, both languages complete`);
}
console.log(bad ? `\n${bad} problem(s)` : '\nall pages pass');
process.exit(bad ? 1 : 0);
