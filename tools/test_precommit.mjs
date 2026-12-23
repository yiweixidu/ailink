/* Drives preregistration/index.html in jsdom: a real signature check, a tampered one,
   and junk input. If this passes, the page verifies for real. */
import { JSDOM, VirtualConsole } from 'jsdom';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

const sample = JSON.parse(readFileSync('sample-precommit.json', 'utf8'));
let bad = 0;
const check = (name, ok, extra) => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !extra ? '' : ' — ' + extra}`);
  if (!ok) bad++;
};

const vc = new VirtualConsole();
vc.on('jsdomError', (e) => { if (!/Not implemented/.test(e.message)) console.log('  page error:', e.message); });

const dom = new JSDOM(readFileSync('preregistration/index.html', 'utf8'), {
  runScripts: 'dangerously', resources: 'usable', url: 'https://ailink.ca/preregistration/',
  virtualConsole: vc, pretendToBeVisual: true
});
const w = dom.window;
if (!w.crypto || !w.crypto.subtle) Object.defineProperty(w, 'crypto', { value: webcrypto });

// jsdom does not fetch local scripts off disk reliably here; load them by hand.
for (const f of ['assets/i18n-precommit.js', 'assets/ailink.js', 'assets/verify-precommit.js']) {
  w.eval(readFileSync(f, 'utf8'));
}
w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
await new Promise(r => setTimeout(r, 50));

const verdict = () => w.document.getElementById('verdict');
const run = async (payload) => {
  w.document.getElementById('badgeInput').value =
    typeof payload === 'string' ? payload : JSON.stringify(payload);
  await w.AILINK_PRECOMMIT.verify(w.document.getElementById('badgeInput').value);
  await new Promise(r => setTimeout(r, 10));
  return { cls: verdict().className, text: verdict().textContent };
};

console.log('pre-registration verifier');

let r = await run(sample);
check('the genuine sample verifies', r.cls.includes('ok'), r.text.slice(0, 90));
check('the engagement is shown', r.text.includes('C-2026-014'));
check('the plan hash is shown', r.text.includes('913753afac552ee5'));
check('the input file hash is shown', r.text.includes('cafd2f9e'));

const replanned = JSON.parse(JSON.stringify(sample));
replanned.commitment.plan_sha256 = '0'.repeat(64);
r = await run(replanned);
check('a swapped plan hash is rejected', r.cls.includes('bad'), r.text.slice(0, 60));

const backdated = JSON.parse(JSON.stringify(sample));
backdated.commitment.committed_at = '2020-01-01T00:00:00+00:00';
r = await run(backdated);
check('a backdated timestamp is rejected', r.cls.includes('bad'));

const swapped = JSON.parse(JSON.stringify(sample));
swapped.commitment.inputs[0].sha256 = 'f'.repeat(64);
r = await run(swapped);
check('a swapped input hash is rejected', r.cls.includes('bad'));

const unblinded = JSON.parse(JSON.stringify(sample));
unblinded.commitment.blinded = false;
r = await run(unblinded);
check('flipping the blinded flag is rejected', r.cls.includes('bad'));

const resigned = JSON.parse(JSON.stringify(sample));
resigned.signature = 'A' + resigned.signature.slice(1);
r = await run(resigned);
check('a mangled signature is rejected', r.cls.includes('bad'));

r = await run('this is not json at all');
check('junk input is reported, not thrown', r.cls.includes('bad') && /not a commitment/i.test(r.text));

r = await run({ hello: 'world' });
check('JSON of the wrong shape is reported', r.cls.includes('bad'));

r = await run({ commitment: sample.commitment, signature: sample.signature, algorithm: 'RSA-9000' });
check('an unexpected algorithm is refused', r.cls.includes('bad'));

// key order must not matter: the canonical form sorts it
const shuffled = { commitment: {}, signature: sample.signature, algorithm: 'Ed25519' };
for (const k of Object.keys(sample.commitment).reverse()) shuffled.commitment[k] = sample.commitment[k];
r = await run(shuffled);
check('field order in the file does not matter', r.cls.includes('ok'));

w.AILINK.setLanguage('fr');
r = await run(sample);
check('the verdict is given in French too', /Valide/.test(r.text), r.text.slice(0, 60));

console.log(bad ? `\n${bad} failure(s)` : '\nverifier behaves correctly');
process.exit(bad ? 1 : 0);
