/* Drives both verifier pages in a real DOM.
   The point of this file is the first assertion: a document signed with the
   demo key must NEVER come back as valid, however good its signature. */
import { JSDOM, VirtualConsole } from 'jsdom';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

let bad = 0;
const check = (name, ok, extra) => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !extra ? '' : ' — ' + extra}`);
  if (!ok) bad++;
};

async function page(opts) {
  const { html, scripts, keyStatus, kid } = opts;
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {});
  const dom = new JSDOM(readFileSync(html, 'utf8'), {
    runScripts: 'dangerously', url: 'https://ailink.ca/certificate/',
    virtualConsole: vc, pretendToBeVisual: true
  });
  const w = dom.window;
  if (!w.crypto || !w.crypto.subtle) Object.defineProperty(w, 'crypto', { value: webcrypto });
  for (const f of scripts) w.eval(readFileSync(f, 'utf8'));
  if (keyStatus) w.AILINK_KEYS.keys[0].status = keyStatus;
  if (kid) w.AILINK_KEYS.keys[0].kid = kid;
  if (opts.window) Object.assign(w.AILINK_KEYS.keys[0], opts.window);
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  await new Promise(r => setTimeout(r, 40));
  return w;
}

const run = async (w, payload) => {
  w.document.getElementById('badgeInput').value =
    typeof payload === 'string' ? payload : JSON.stringify(payload);
  await w.AILINK_VERIFY.verify(w.document.getElementById('badgeInput').value);
  await new Promise(r => setTimeout(r, 10));
  const v = w.document.getElementById('verdict');
  return { cls: v.className, text: v.textContent, html: v.innerHTML };
};

const CERT = {
  html: 'certificate/index.html',
  scripts: ['assets/i18n-certificate.js', 'assets/ailink.js',
            'assets/ailink-keys.js', 'assets/ailink-verify.js', 'assets/verify.js']
};
const PRE = {
  html: 'preregistration/index.html',
  scripts: ['assets/i18n-precommit.js', 'assets/ailink.js',
            'assets/ailink-keys.js', 'assets/ailink-verify.js', 'assets/verify-precommit.js']
};

const cert = JSON.parse(readFileSync('sample-certificate.json', 'utf8'));
const pre = JSON.parse(readFileSync('sample-precommit.json', 'utf8'));

console.log('certificate page');
let w = await page(CERT);
let r = await run(w, cert);
check('THE DEMO KEY CANNOT PRODUCE A PASS', !r.cls.includes('ok') && r.cls.includes('warn'),
      r.cls + ' :: ' + r.text.slice(0, 70));
check('and it says why, in plain words', /proves nothing/i.test(r.text));
check('the contents are still shown', r.text.includes('Demo Student'));

w = await page({ ...CERT, keyStatus: 'active' });
r = await run(w, cert);
check('a real key does produce a pass', r.cls.includes('ok'), r.text.slice(0, 60));

const tampered = JSON.parse(JSON.stringify(cert));
tampered.payload.holder = 'Someone Else';
r = await run(w, tampered);
check('a changed name is still rejected', r.cls.includes('bad'));

const hours = JSON.parse(JSON.stringify(cert));
hours.payload.hours = 240;
r = await run(w, hours);
check('inflated hours are still rejected', r.cls.includes('bad'));

const wrongKid = JSON.parse(JSON.stringify(cert));
wrongKid.kid = 'someone-elses-key';
r = await run(w, wrongKid);
check('an unknown kid is refused', r.cls.includes('bad') && /unknown/i.test(r.text));

w = await page({ ...CERT, keyStatus: 'revoked' });
r = await run(w, cert);
check('a revoked key is refused', r.cls.includes('bad') && /revoked|r&eacute;voqu/i.test(r.text));

w = await page({ ...CERT, keyStatus: 'retired' });
r = await run(w, cert);
check('a retired key still verifies past documents', r.cls.includes('ok') && /retired/i.test(r.text));

w = await page({ ...CERT, keyStatus: 'active' });
r = await run(w, 'not json at all');
check('junk input is reported, not thrown', r.cls.includes('bad'));
r = await run(w, { hello: 'world' });
check('wrong shape is reported', r.cls.includes('bad'));

const shuffled = { v: cert.v, kind: cert.kind, kid: cert.kid, payload: {},
                   signature: cert.signature, algorithm: 'Ed25519' };
for (const k of Object.keys(cert.payload).reverse()) shuffled.payload[k] = cert.payload[k];
r = await run(w, shuffled);
check('field order in the file does not matter', r.cls.includes('ok'));

w.AILINK.setLanguage('fr');
r = await run(w, cert);
check('the verdict is given in French too', /Authentique/.test(r.text), r.text.slice(0, 50));

// --- the ways this used to fail open ---
w = await page({ ...CERT, keyStatus: 'actve' });
r = await run(w, cert);
check('A MISSPELLED KEY STATUS IS REFUSED, not treated as valid',
      r.cls.includes('bad') && /status/i.test(r.text), r.cls + ' :: ' + r.text.slice(0, 60));

w = await page({ ...CERT, keyStatus: 'active' });
const noAlgo = JSON.parse(JSON.stringify(cert));
delete noAlgo.algorithm;
r = await run(w, noAlgo);
check('a document with no algorithm is refused', r.cls.includes('bad'));

const oldVersion = JSON.parse(JSON.stringify(cert));
oldVersion.v = 2;
r = await run(w, oldVersion);
check('an unsupported version is named, not reported as a bad signature',
      r.cls.includes('bad') && /version/i.test(r.text));

const movedEnvelope = JSON.parse(JSON.stringify(cert));
movedEnvelope.kind = 'pre-registration';
r = await run(w, movedEnvelope);
check('the signed payload cannot be moved to another kind of document',
      r.cls.includes('bad'));

const reKidded = JSON.parse(JSON.stringify(cert));
reKidded.kid = 'demo2';
r = await run(w, reKidded);
check('editing the envelope breaks the signature', r.cls.includes('bad'));

w = await page({ ...CERT, keyStatus: 'active', window: { not_after: '2020-01-01' } });
r = await run(w, cert);
check('a document dated outside the key lifetime is refused',
      r.cls.includes('bad') && /lifetime|window/i.test(r.text), r.text.slice(0, 60));

/* The window bounds when a key SIGNED, not what the document attests. A key
   made in December may certify a course finished in July; checking the key
   against `completed` refused exactly that, which is the ordinary case. */
w = await page({ ...CERT, keyStatus: 'active', window: { not_before: '2026-12-01' } });
r = await run(w, cert);
check('TRAINING COMPLETED BEFORE THE KEY EXISTED STILL VERIFIES',
      r.cls.includes('ok'), r.cls + ' :: ' + r.text.slice(0, 70));

/* A bounded key, and a document carrying no signing date at all: there is
   nothing to check it against, so it must not pass. This used to fall back to
   whatever moment the page happened to be opened. */
const noIssued = JSON.parse(readFileSync('tools/fixtures/cert-no-dates.json', 'utf8'));
w = await page({ ...CERT, keyStatus: 'active', window: { not_before: '2026-12-01' } });
r = await run(w, noIssued);
check('A SIGNED DOCUMENT WITH NO SIGNING DATE CANNOT PASS A BOUNDED KEY',
      r.cls.includes('bad') && /lifetime|window/i.test(r.text),
      r.cls + ' :: ' + r.text.slice(0, 60));

w = await page({ ...CERT, keyStatus: 'active' });
const danger = JSON.parse(JSON.stringify(cert));
danger.payload.repository = 'javascript:alert(1)';
r = await run(w, danger);
check('a javascript: repository never becomes a link',
      !/href="javascript:/i.test(r.html || ''), 'signature check aside, no dangerous href');

console.log('\npre-registration page');
w = await page(PRE);
r = await run(w, pre);
check('THE DEMO KEY CANNOT PRODUCE A PASS', !r.cls.includes('ok') && r.cls.includes('warn'),
      r.cls + ' :: ' + r.text.slice(0, 70));
check('the clock caveat is always shown', /own clock/i.test(r.text));

w = await page({ ...PRE, keyStatus: 'active' });
r = await run(w, pre);
check('a real key does produce a pass', r.cls.includes('ok'));
check('the plan hash is shown', r.text.includes(pre.payload.plan_sha256.slice(0, 16)));
check('the input hash is shown', r.text.includes(pre.payload.inputs[0].sha256.slice(0, 16)));

const movedPlan = JSON.parse(JSON.stringify(pre));
movedPlan.payload.plan_sha256 = 'f'.repeat(64);
r = await run(w, movedPlan);
check('a swapped analysis plan is rejected', r.cls.includes('bad'));

const backdated = JSON.parse(JSON.stringify(pre));
backdated.payload.committed_at = '2020-01-01T00:00:00+00:00';
r = await run(w, backdated);
check('a back-dated commitment is rejected', r.cls.includes('bad'));


// --- the three an independent reviewer demonstrated ---
console.log('\nfindings from the security review');

// 1. an unsigned top-level field must not be able to drive the comparison.
//    This drives the real file picker: asserting on a comparison that never
//    ran would be exactly the kind of empty green this review was about.
async function hashFile(w, contents) {
  const picker = w.document.getElementById('hashInput');
  const file = new w.File([contents], 'plan.md', { type: 'text/markdown' });
  Object.defineProperty(picker, 'files', { configurable: true, value: [file] });
  picker.dispatchEvent(new w.Event('change'));
  await new Promise(r => setTimeout(r, 120));
  return w.document.getElementById('hashOut').innerHTML;
}

const PLAN_TEXT = readFileSync('tools/fixtures/plan.md', 'utf8');

w = await page({ ...PRE, keyStatus: 'active' });
r = await run(w, pre);
check('a genuine commitment verifies', r.cls.includes('ok'));

let out = await hashFile(w, PLAN_TEXT);
check('THE COMPARISON ACTUALLY RUNS AGAIN (it had been dead code)',
      /matches the plan/i.test(out), out.slice(0, 120));

out = await hashFile(w, 'a file that was never committed to');
check('a file that is not the plan is marked as not matching',
      /does not match|\u2715/.test(out), out.slice(0, 120));

// now the attack: a genuinely signed document with an extra top-level field
const planted = JSON.parse(JSON.stringify(pre));
planted.commitment = { plan_sha256: 'x'.repeat(64), inputs: [] };
r = await run(w, planted);
check('the planted document still verifies by signature alone',
      r.cls.includes('ok'), 'extra top-level keys are outside the signature');
out = await hashFile(w, 'an attacker file that matches nothing');
check('AN UNSIGNED FIELD CANNOT MAKE AN ARBITRARY FILE "MATCH THE PLAN"',
      !/matches the plan/i.test(out), out.slice(0, 140));

// and with no verification at all, it refuses to compare rather than guess
w = await page({ ...PRE, keyStatus: 'active' });
out = await hashFile(w, PLAN_TEXT);
check('with nothing verified, it says so instead of comparing',
      /verify the commitment above first/i.test(out), out.slice(0, 120));

// 2. a payload that makes the renderer throw must not leave a stale verdict
w = await page({ ...PRE, keyStatus: 'active' });
r = await run(w, pre);
check('a good document shows a verdict', r.cls.includes('ok'));
const brokenInputs = JSON.parse(JSON.stringify(pre));
brokenInputs.payload.inputs = [null];
r = await run(w, brokenInputs);
check('A MALFORMED PAYLOAD DOES NOT LEAVE THE PREVIOUS "VALID" ON SCREEN',
      !r.cls.includes('ok'), r.cls + ' :: ' + r.text.slice(0, 50));

brokenInputs.payload.inputs = 'not an array';
r = await run(w, brokenInputs);
check('a string where a list belongs is handled too', !r.cls.includes('ok'));

console.log(bad ? `\n${bad} failure(s)` : '\nverifiers behave correctly');
process.exit(bad ? 1 : 0);
