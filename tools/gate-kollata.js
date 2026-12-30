/* AILINK — publication gate for the Kollata pages.
   Run from the repository root:  node tools/gate-kollata.js
   Any failing check refuses the publish, same rule as the catalogue gate.

   What it checks:
     1. every data-i18n key a page uses exists in BOTH en and fr
     2. keys injected by kollata-config.js are present too
     3. every relative link on those pages resolves to a real file
     4. no API-key input field has crept onto the configurator            */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const r = p => path.join(root, p);

const pages = [
  ['kollata/index.html',        'assets/i18n-kollata.js'],
  ['kollata/start/index.html',  'assets/i18n-kollata-start.js'],
  ['kollata/report/index.html', 'assets/i18n-kollata-report.js']
];

/* Keys that kollata-config.js injects at run time rather than the HTML. */
const dynamic = {
  'kollata/start/index.html':
    ['agentgrp_a', 'agentgrp_b', 'agentgrp_c', 'agentgrp_d', 'needs_cred',
     'cov_cred', 'cov_open', 'copied', 'copy_failed']
};

let fail = 0;

for (const [page, i18n] of pages) {
  const html = fs.readFileSync(r(page), 'utf8');
  global.window = {};
  delete require.cache[require.resolve(r(i18n))];
  require(r(i18n));
  const T = global.window.TRANSLATIONS;

  const used = new Set(
    [...html.matchAll(/data-i18n(?:-placeholder)?="([^"]+)"/g)].map(m => m[1])
  );
  (dynamic[page] || []).forEach(k => used.add(k));

  for (const lang of ['en', 'fr']) {
    const missing = [...used].filter(k => !(k in T[lang]));
    if (missing.length) {
      console.log('FAIL  ' + page + ' [' + lang + '] missing: ' + missing.join(', '));
      fail++;
    }
  }
  const orphan = Object.keys(T.en).filter(k => !used.has(k));
  if (orphan.length) console.log('note  ' + page + ' unused keys: ' + orphan.join(', '));
  console.log('ok    ' + page + ' — ' + used.size + ' keys, both languages');
}

for (const [page] of pages) {
  const html = fs.readFileSync(r(page), 'utf8');
  const dir = path.dirname(r(page));
  for (const m of html.matchAll(/href="(\.[^"#]*)"/g)) {
    let target = path.normalize(path.join(dir, m[1]));
    if (m[1].endsWith('/')) target = path.join(target, 'index.html');
    if (!fs.existsSync(target)) {
      console.log('FAIL  broken link in ' + page + ' -> ' + m[1]);
      fail++;
    }
  }
}

/* The configurator must never grow a field for a secret. */
const start = fs.readFileSync(r('kollata/start/index.html'), 'utf8');
if (/type\s*=\s*"password"/i.test(start) || /\bid\s*=\s*"(api[_-]?key|token|secret)"/i.test(start)) {
  console.log('FAIL  kollata/start/index.html contains a field for a secret');
  fail++;
} else {
  console.log('ok    kollata/start/index.html — no field for a secret');
}

console.log(fail ? '\nGATE FAILED (' + fail + ')' : '\nGATE PASSED');
process.exit(fail ? 1 : 0);
