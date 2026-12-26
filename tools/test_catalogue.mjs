/* The Python catalogue must survive a browser that refuses storage.
   localStorage THROWS under a blocked-cookie policy; it does not quietly
   return null. One unguarded read at the top of the script used to take the
   whole page down before a single project rendered. */
import { JSDOM, VirtualConsole } from 'jsdom';
import { readFileSync } from 'node:fs';

let bad = 0;
const check = (n, ok, extra) => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${n}${ok || !extra ? '' : ' — ' + extra}`);
  if (!ok) bad++;
};

// the real file: a trimmed stub silently failed the filters and made this
// test pass for the wrong reason
const DATA = JSON.parse(readFileSync('python/data.json', 'utf8'));

async function load({ storageThrows }) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(e.message));
  const dom = new JSDOM(readFileSync('python/index.html', 'utf8'), {
    runScripts: 'dangerously', url: 'https://ailink.ca/python/',
    virtualConsole: vc, pretendToBeVisual: true, beforeParse(w) {
      if (storageThrows) {
        const boom = () => { throw new DOMException('denied', 'SecurityError'); };
        Object.defineProperty(w, 'localStorage', {
          configurable: true,
          get: () => ({ getItem: boom, setItem: boom, removeItem: boom,
                        key: boom, get length() { boom(); } })
        });
      }
      w.fetch = async () => ({ ok: true, json: async () => DATA });
    }
  });
  await new Promise(r => setTimeout(r, 400));
  return { w: dom.window, errors };
}

console.log('python catalogue');

let { w, errors } = await load({ storageThrows: false });
const normalGrid = w.document.getElementById('grid');
check('renders normally', !!normalGrid && normalGrid.innerHTML.length > 0,
      errors[0] || 'empty grid');

({ w, errors } = await load({ storageThrows: true }));
const grid = w.document.getElementById('grid');
check('STILL RENDERS when localStorage throws',
      !!grid && grid.innerHTML.length > 0, errors[0] || 'grid is empty');
check('no uncaught error escaped', errors.length === 0, errors[0]);
check('the module list is there too',
      (w.document.getElementById('mods') || {}).innerHTML?.length > 0);

console.log(bad ? `\n${bad} failure(s)` : '\nthe catalogue survives a hostile storage policy');
process.exit(bad ? 1 : 0);
