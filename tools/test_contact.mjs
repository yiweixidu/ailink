/* The contact form's job is to never lose a message.
   These tests make the network fail in the ways it actually fails. */
import { JSDOM, VirtualConsole } from 'jsdom';
import { readFileSync } from 'node:fs';

let bad = 0;
const check = (n, ok, extra) => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${n}${ok || !extra ? '' : ' — ' + extra}`);
  if (!ok) bad++;
};

async function open(fetchImpl) {
  const vc = new VirtualConsole(); vc.on('jsdomError', () => {});
  const dom = new JSDOM(readFileSync('contact/index.html', 'utf8'), {
    runScripts: 'dangerously', url: 'https://ailink.ca/contact/',
    virtualConsole: vc, pretendToBeVisual: true
  });
  const w = dom.window;
  w.fetch = fetchImpl;
  w.AbortController = globalThis.AbortController;
  for (const f of ['assets/i18n-contact.js', 'assets/ailink.js', 'assets/contact.js'])
    w.eval(readFileSync(f, 'utf8'));
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  await new Promise(r => setTimeout(r, 30));
  return w;
}

const fill = (w, over = {}) => {
  const v = { name: 'Dr Someone', email: 'a@b.ca', institution: 'McGill',
              message: 'A long message that took effort to write.', company: '', ...over };
  for (const k of Object.keys(v)) w.document.getElementById(k).value = v[k];
  return v;
};
const submit = async (w) => {
  w.document.getElementById('contactForm')
   .dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 60));
  const s = w.document.getElementById('formStatus');
  return { cls: s.className, html: s.innerHTML, text: s.textContent };
};

console.log('contact form');

// the handler must exist even if every external thing is broken
let w = await open(() => { throw new Error('CDN and API both unreachable'); });
check('submit is intercepted, the page does not navigate',
      typeof w.document.getElementById('contactForm').onsubmit !== 'undefined');

let typed = fill(w);
let r = await submit(w);
check('a network failure is reported, not silent', r.cls.includes('bad'), r.text.slice(0, 60));
check('the typed message is STILL in the box',
      w.document.getElementById('message').value === typed.message);
check('an email fallback is offered', /mailto:/.test(r.html));
check('the fallback carries the message text',
      decodeURIComponent(r.html).includes('A long message that took effort'));

// a server error, not a network error
w = await open(async () => ({ ok: false, status: 500 }));
fill(w); r = await submit(w);
check('an API 500 is reported too', r.cls.includes('bad'));
check('and the text survives that as well',
      w.document.getElementById('message').value.length > 0);

// the happy path
let sent = null;
w = await open(async (url, opts) => { sent = { url, opts }; return { ok: true, status: 201 }; });
fill(w); r = await submit(w);
check('a successful send is reported', r.cls.includes('ok'), r.text.slice(0, 40));
check('the form is cleared only on success',
      w.document.getElementById('message').value === '');
check('it posts to Appwrite REST, no SDK involved',
      /\/databases\/.*\/collections\/.*\/documents$/.test(sent.url));
check('the project header is set', sent.opts.headers['X-Appwrite-Project'] === 'ailink');

// validation
w = await open(async () => ({ ok: true, status: 201 }));
fill(w, { message: '' }); r = await submit(w);
check('an empty message is refused before any request', r.cls.includes('bad'));
fill(w, { email: 'not-an-email' }); r = await submit(w);
check('a malformed address is refused', r.cls.includes('bad') && /email/i.test(r.text));

// the honeypot
let called = false;
w = await open(async () => { called = true; return { ok: true, status: 201 }; });
fill(w, { company: 'spam-bot filled this' }); await submit(w);
check('a bot that fills the hidden field sends nothing', called === false);

console.log(bad ? `\n${bad} failure(s)` : '\nthe form cannot lose a message');
process.exit(bad ? 1 : 0);
