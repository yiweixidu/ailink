/* Drives certificate/index.html in jsdom: a real signature check, a tampered one,
   and junk input. If this passes, the page verifies for real. */
import { JSDOM, VirtualConsole } from 'jsdom';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

const sample = JSON.parse(readFileSync('sample-certificate.json', 'utf8'));
let bad = 0;
const check = (name, ok, extra) => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !extra ? '' : ' — ' + extra}`);
  if (!ok) bad++;
};

const vc = new VirtualConsole();
vc.on('jsdomError', (e) => { if (!/Not implemented/.test(e.message)) console.log('  page error:', e.message); });

const dom = new JSDOM(readFileSync('certificate/index.html', 'utf8'), {
  runScripts: 'dangerously', resources: 'usable', url: 'https://ailink.ca/certificate/',
  virtualConsole: vc, pretendToBeVisual: true
});
const w = dom.window;
if (!w.crypto || !w.crypto.subtle) Object.defineProperty(w, 'crypto', { value: webcrypto });

// jsdom does not fetch local scripts off disk reliably here; load them by hand.
for (const f of ['assets/i18n-certificate.js', 'assets/ailink.js', 'assets/verify.js']) {
  w.eval(readFileSync(f, 'utf8'));
}
w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
await new Promise(r => setTimeout(r, 50));

const verdict = () => w.document.getElementById('verdict');
const run = async (payload) => {
  w.document.getElementById('badgeInput').value =
    typeof payload === 'string' ? payload : JSON.stringify(payload);
  await w.AILINK_VERIFY.verify(w.document.getElementById('badgeInput').value);
  await new Promise(r => setTimeout(r, 10));
  return { cls: verdict().className, text: verdict().textContent };
};

console.log('certificate verifier');

let r = await run(sample);
check('the genuine sample verifies', r.cls.includes('ok'), r.text.slice(0, 90));
check('the holder name is shown', r.text.includes('Demo Student'));

const renamed = JSON.parse(JSON.stringify(sample));
renamed.badge.holder = 'Someone Else';
r = await run(renamed);
check('a changed name is rejected', r.cls.includes('bad'), r.text.slice(0, 60));

const redated = JSON.parse(JSON.stringify(sample));
redated.badge.completed = '2027-01-01';
r = await run(redated);
check('a changed date is rejected', r.cls.includes('bad'));

const rehoured = JSON.parse(JSON.stringify(sample));
rehoured.badge.hours = 240;
r = await run(rehoured);
check('inflated hours are rejected', r.cls.includes('bad'));

const resigned = JSON.parse(JSON.stringify(sample));
resigned.signature = 'A' + resigned.signature.slice(1);
r = await run(resigned);
check('a mangled signature is rejected', r.cls.includes('bad'));

r = await run('this is not json at all');
check('junk input is reported, not thrown', r.cls.includes('bad') && /not a certificate/i.test(r.text));

r = await run({ hello: 'world' });
check('JSON of the wrong shape is reported', r.cls.includes('bad'));

r = await run({ badge: sample.badge, signature: sample.signature, algorithm: 'RSA-9000' });
check('an unexpected algorithm is refused', r.cls.includes('bad'));

// key order must not matter: the canonical form sorts it
const shuffled = { badge: {}, signature: sample.signature, algorithm: 'Ed25519' };
for (const k of Object.keys(sample.badge).reverse()) shuffled.badge[k] = sample.badge[k];
r = await run(shuffled);
check('field order in the file does not matter', r.cls.includes('ok'));

w.AILINK.setLanguage('fr');
r = await run(sample);
check('the verdict is given in French too', /Authentique/.test(r.text), r.text.slice(0, 60));

console.log(bad ? `\n${bad} failure(s)` : '\nverifier behaves correctly');
process.exit(bad ? 1 : 0);
