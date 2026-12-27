/* AILINK signature verification — shared by the certificate page and the
 * pre-registration page. Runs entirely in the browser: nothing is uploaded,
 * no record of a check is kept, and there is no directory to look anyone up
 * in.
 *
 * This file holds everything both pages do identically. Each page supplies
 * only what differs (which field carries the payload, where the sample is,
 * how to describe the contents) through AILINK_VERIFY.wire(). The two were
 * once separate near-copies; a fix applied to one and missed in the other is
 * exactly the kind of drift that makes a verifier quietly wrong.
 */
(function () {
  'use strict';

  function b64ToBytes(s) {
    var bin = atob(String(s).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /* The exact bytes the signing tool signed: keys sorted at every level, no
     insignificant whitespace, UTF-8. Must match canonical() in tools/sign.py
     or nothing will ever verify. Whole numbers are written as integers on
     both sides, because Python writes 24.0 where JavaScript writes 24. */
  function canonical(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    return '{' + Object.keys(value).sort().map(function (k) {
      return JSON.stringify(k) + ':' + canonical(value[k]);
    }).join(',') + '}';
  }

  function escape(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* three outcomes, not two: a signature can be perfectly good and still
     prove nothing, when the key that made it is one anybody can use */
  function show(kind, headline, detail) {
    var el = document.getElementById('verdict');
    if (!el) return;
    var icon = kind === 'ok' ? 'circle-check'
             : kind === 'warn' ? 'triangle-exclamation' : 'circle-xmark';
    el.className = 'verdict show ' + kind;
    el.innerHTML = '<i class="fas fa-' + icon + '"></i> ' + headline +
      (detail ? '<div class="detail">' + detail + '</div>' : '');
  }

  function registry() {
    var r = window.AILINK_KEYS;
    return (r && Array.isArray(r.keys)) ? r.keys : [];
  }

  /* A document names its key with `kid`. Documents issued before kids
     existed name none; for those, fall back to the single key on file, and
     only when there is exactly one — guessing among several would be the
     verifier inventing an answer. */
  function findKey(doc) {
    var keys = registry();
    if (doc && doc.kid) {
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].kid === doc.kid) return keys[i];
      }
      return null;
    }
    return keys.length === 1 ? keys[0] : null;
  }

  var SUPPORTED_VERSION = 4;
  /* A status this file does not know must never reach a pass. Spelling
     "active" wrong used to fall through to ok, which is the one direction a
     verifier may never fail in. */
  var STATUS = { demo: 'demo', active: 'ok', retired: 'retired', revoked: 'revoked' };

  function withinWindow(entry, when) {
    /* An unbounded key covers everything; there is nothing to compare. */
    if (!entry.not_before && !entry.not_after) return true;
    var t = Date.parse(when || '');
    /* Bounded key, but the document carries no signing date: fail closed.
       This used to fall back to Date.now(), which checked the key against
       the moment somebody happened to open the page. */
    if (isNaN(t)) return false;
    if (entry.not_before && t < Date.parse(entry.not_before)) return false;
    if (entry.not_after && t > Date.parse(entry.not_after)) return false;
    return true;
  }

  async function check(doc) {
    /* The signature covers the envelope, not just the payload: version, kind
       and key id are inside the signed bytes. Otherwise a payload signed as
       one kind of document could be presented as another, and the envelope
       could be edited freely without breaking the signature. */
    if (doc.v !== SUPPORTED_VERSION) return { state: 'version' };
    if (doc.algorithm !== 'Ed25519') return { state: 'algo' };
    if (typeof doc.kind !== 'string' || !doc.kind) return { state: 'shape' };
    if (!doc.payload || typeof doc.payload !== 'object' ||
        Array.isArray(doc.payload)) return { state: 'shape' };
    if (typeof doc.signature !== 'string') return { state: 'shape' };
    if (!window.crypto || !window.crypto.subtle) return { state: 'nocrypto' };

    var entry = findKey(doc);
    if (!entry) return { state: 'unknown_key' };

    var verdict = STATUS[entry.status];
    if (!verdict) return { state: 'unknown_status', key: entry };
    if (verdict === 'revoked') return { state: 'revoked', key: entry };

    var key;
    try {
      key = await crypto.subtle.importKey(
        'raw', b64ToBytes(entry.public), { name: 'Ed25519' }, false, ['verify']);
    } catch (e) {
      return { state: 'noed' };
    }

    var signed = { v: doc.v, kind: doc.kind, kid: doc.kid, payload: doc.payload };
    var ok;
    try {
      ok = await crypto.subtle.verify({ name: 'Ed25519' }, key,
        b64ToBytes(doc.signature),
        new TextEncoder().encode(canonical(signed)));
    } catch (e) {
      return { state: 'bad' };
    }
    if (!ok) return { state: 'bad' };

    /* A key has a life: a document signed outside it is not covered, even
       though the mathematics checks out. Compare against when the document
       was SIGNED (issued_at for a certificate, committed_at for a
       pre-registration) and never against what it attests: `completed` is
       the date a course finished, which may long predate the key. */
    if (!withinWindow(entry, doc.payload.issued_at || doc.payload.committed_at))
      return { state: 'outside_window', key: entry };

    return { state: verdict, key: entry };
  }

  /* opts: { kind, sampleUrl, describe(payload) -> html } */
  function wire(opts) {
    var t = function (k) { return window.AILINK.t(k); };

    function clear() {
      var el = document.getElementById('verdict');
      if (el) { el.className = 'verdict'; el.innerHTML = ''; }
      /* Nothing downstream may use a payload from a document that has not
         just passed verification. */
      window.AILINK_VERIFY.verified = null;
    }

    async function verify(text) {
      /* Wipe the previous verdict first. If anything below throws, the page
         shows nothing rather than the last document's "Valid". */
      clear();
      if (!text || !text.trim()) return show('bad', t('v_empty'));

      var doc;
      try {
        doc = JSON.parse(text);
      } catch (e) {
        return show('bad', t('v_notjson'), t('v_notjson_d'));
      }
      if (!doc || typeof doc !== 'object') {
        return show('bad', t('v_shape'), t('v_shape_d'));
      }
      if (doc.kind && doc.kind !== opts.kind) {
        return show('bad', t('v_wrongkind'), t('v_wrongkind_d'));
      }

      var r = await check(doc);

      /* describe() renders attacker-controlled fields. A malformed payload
         used to throw out of here as an unhandled rejection, leaving the
         previous verdict on screen. Fail closed instead. */
      var body = '';
      if (r.state !== 'shape' && r.state !== 'version') {
        try {
          body = opts.describe(doc.payload || {});
        } catch (e) {
          return show('bad', t('v_shape'), t('v_shape_d'));
        }
      }

      /* Only a document that has just verified may be used by anything else
         on the page, and only its signed payload. */
      if (r.state === 'ok' || r.state === 'retired' || r.state === 'demo') {
        window.AILINK_VERIFY.verified = { state: r.state, payload: doc.payload };
      }

      switch (r.state) {
        case 'ok':      return show('ok', t('v_ok'), body);
        case 'demo':    return show('warn', t('v_demo'), t('v_demo_d') + '<br><br>' + body);
        case 'retired': return show('ok', t('v_retired'), t('v_retired_d') + '<br><br>' + body);
        case 'revoked': return show('bad', t('v_revoked'), t('v_revoked_d'));
        case 'unknown_key':    return show('bad', t('v_unknown'), t('v_unknown_d'));
        case 'unknown_status': return show('bad', t('v_badstatus'), t('v_badstatus_d'));
        case 'outside_window': return show('bad', t('v_window'), t('v_window_d'));
        case 'version':  return show('bad', t('v_version'), t('v_version_d'));
        case 'shape':    return show('bad', t('v_shape'), t('v_shape_d'));
        case 'algo':     return show('bad', t('v_algo'), escape(String(doc.algorithm)));
        case 'nocrypto': return show('bad', t('v_nocrypto'), t('v_nocrypto_d'));
        case 'noed':     return show('bad', t('v_noed'), t('v_noed_d'));
        default:         return show('bad', t('v_bad'), t('v_bad_d'));
      }
    }

    document.addEventListener('DOMContentLoaded', function () {
      var input = document.getElementById('badgeInput');
      var fileInput = document.getElementById('fileInput');
      if (!input) return;

      var read = function (file) {
        var reader = new FileReader();
        reader.onload = function () { input.value = reader.result; verify(input.value); };
        reader.readAsText(file);
      };

      var btn = document.getElementById('verifyBtn');
      if (btn) btn.addEventListener('click', function () { verify(input.value); });

      var pick = document.getElementById('fileBtn');
      if (pick && fileInput) {
        pick.addEventListener('click', function () { fileInput.click(); });
        fileInput.addEventListener('change', function () {
          if (fileInput.files && fileInput.files[0]) read(fileInput.files[0]);
        });
      }

      var sample = document.getElementById('sampleBtn');
      if (sample) sample.addEventListener('click', async function () {
        try {
          var res = await fetch(opts.sampleUrl);
          input.value = await res.text();
          verify(input.value);
        } catch (e) {
          window.AILINK.toast(t('v_nosample'), 'error');
        }
      });

      ['dragover', 'drop'].forEach(function (name) {
        input.addEventListener(name, function (e) { e.preventDefault(); });
      });
      input.addEventListener('drop', function (e) {
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) read(f);
      });
    });

    return verify;
  }

  window.AILINK_VERIFY = {
    canonical: canonical, escape: escape, show: show,
    findKey: findKey, check: check, wire: wire,
    /* set only by a verification that has just succeeded; read by the
       pre-registration page's file comparison */
    verified: null
  };
})();
