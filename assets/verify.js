/* AILINK certificate verifier — runs entirely in the browser.
   Nothing is sent anywhere. There is no database to query. */
(function () {
  'use strict';

  /* ---------------------------------------------------------------
     REPLACE THIS before issuing any real certificate.

     The key below is the DEMO key that ships with the site, so that
     the sample certificate verifies and you can see the page work.
     Anyone who downloads this site has its private half, so a
     certificate signed with it proves nothing.

         python tools/sign_badge.py --keygen

     prints your own public key. Paste it here, keep the private key
     off the web server and out of git, and back it up: if you lose
     it you cannot sign again, and if you replace it every previously
     issued certificate stops verifying.
     --------------------------------------------------------------- */
  var ISSUER_PUBLIC_KEY = 'g0sKgeJv8EBgo8p4ZaROXiLzuQj+MZrRd8AjXP8V0ns=';
  var KEY_IS_DEMO = true;

  var SAMPLE_URL = '../sample-certificate.json';

  function b64ToBytes(s) {
    var bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /* The exact bytes the signing tool signed: keys sorted at every level,
     no insignificant whitespace, UTF-8. Must match canonical() in
     tools/sign_badge.py or nothing will ever verify. */
  function canonical(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    var keys = Object.keys(value).sort();
    return '{' + keys.map(function (k) {
      return JSON.stringify(k) + ':' + canonical(value[k]);
    }).join(',') + '}';
  }

  function show(ok, headline, detail) {
    var el = document.getElementById('verdict');
    el.className = 'verdict show ' + (ok ? 'ok' : 'bad');
    el.innerHTML = '<i class="fas fa-' + (ok ? 'circle-check' : 'circle-xmark') +
      '"></i> ' + headline + (detail ? '<div class="detail">' + detail + '</div>' : '');
  }

  function escape(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function describe(badge) {
    var t = window.AILINK.t;
    var rows = [
      [t('f_holder'), badge.holder],
      [t('f_course'), badge.course],
      [t('f_completed'), badge.completed],
      [t('f_hours'), badge.hours],
      [t('f_id'), badge.id]
    ];
    var html = rows.filter(function (r) { return r[1] !== undefined && r[1] !== ''; })
      .map(function (r) { return '<strong>' + r[0] + ':</strong> ' + escape(r[1]); })
      .join('<br>');
    if (badge.repository) {
      html += '<br><strong>' + t('f_repo') + ':</strong> <a href="' +
        escape(badge.repository) + '" target="_blank" rel="noopener noreferrer">' +
        escape(badge.repository) + '</a>';
    }
    if (KEY_IS_DEMO) html += '<br><br><em>' + t('demo_key') + '</em>';
    return html;
  }

  async function verify(text) {
    var t = window.AILINK.t;

    if (!text || !text.trim()) return show(false, t('v_empty'));

    var doc;
    try {
      doc = JSON.parse(text);
    } catch (e) {
      return show(false, t('v_notjson'), t('v_notjson_d'));
    }
    if (!doc || typeof doc !== 'object' || !doc.badge || !doc.signature) {
      return show(false, t('v_shape'), t('v_shape_d'));
    }
    if (doc.algorithm && doc.algorithm !== 'Ed25519') {
      return show(false, t('v_algo'), escape(doc.algorithm));
    }

    if (!window.crypto || !window.crypto.subtle) {
      return show(false, t('v_nocrypto'), t('v_nocrypto_d'));
    }

    var key;
    try {
      key = await crypto.subtle.importKey(
        'raw', b64ToBytes(ISSUER_PUBLIC_KEY), { name: 'Ed25519' }, false, ['verify']);
    } catch (e) {
      return show(false, t('v_noed'), t('v_noed_d'));
    }

    var ok;
    try {
      ok = await crypto.subtle.verify(
        { name: 'Ed25519' }, key,
        b64ToBytes(doc.signature),
        new TextEncoder().encode(canonical(doc.badge)));
    } catch (e) {
      return show(false, t('v_bad'), t('v_bad_d'));
    }

    if (ok) show(true, t('v_ok'), describe(doc.badge));
    else show(false, t('v_bad'), t('v_bad_d'));
  }

  document.addEventListener('DOMContentLoaded', function () {
    var input = document.getElementById('badgeInput');
    var fileInput = document.getElementById('fileInput');

    document.getElementById('verifyBtn').addEventListener('click', function () {
      verify(input.value);
    });

    document.getElementById('fileBtn').addEventListener('click', function () {
      fileInput.click();
    });

    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () { input.value = reader.result; verify(input.value); };
      reader.readAsText(file);
    });

    document.getElementById('sampleBtn').addEventListener('click', async function () {
      try {
        var res = await fetch(SAMPLE_URL);
        input.value = await res.text();
        verify(input.value);
      } catch (e) {
        window.AILINK.toast(window.AILINK.t('v_nosample'), 'error');
      }
    });

    ['dragover', 'drop'].forEach(function (name) {
      input.addEventListener(name, function (e) { e.preventDefault(); });
    });
    input.addEventListener('drop', function (e) {
      var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () { input.value = reader.result; verify(input.value); };
      reader.readAsText(file);
    });
  });

  window.AILINK_VERIFY = { canonical: canonical, verify: verify };
})();
