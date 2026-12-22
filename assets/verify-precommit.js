/* AILINK pre-registration verifier — runs entirely in the browser.
   Same canonical form and signature check as the certificate page; only the
   document's own fields differ. Nothing is sent anywhere. */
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

  var SAMPLE_URL = '../sample-precommit.json';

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

  function describe(c) {
    var t = window.AILINK.t;
    var rows = [
      [t('f_engagement'), c.engagement],
      [t('f_client'), c.client],
      [t('f_line'), c.line],
      [t('f_committed'), c.committed_at],
      [t('f_plan'), c.plan_name],
      [t('f_planhash'), c.plan_sha256]
    ];
    var html = rows.filter(function (r) { return r[1] !== undefined && r[1] !== ''; })
      .map(function (r) { return '<strong>' + r[0] + ':</strong> ' + escape(r[1]); })
      .join('<br>');

    html += '<br><strong>' + t('f_blinded') + ':</strong> ' +
      (c.blinded ? t('yes') : t('no'));

    if (c.inputs && c.inputs.length) {
      html += '<br><strong>' + t('f_inputs') + ':</strong><br>' +
        c.inputs.map(function (f) {
          return '&nbsp;&nbsp;' + escape(f.name) + ' &mdash; ' + escape(f.sha256);
        }).join('<br>');
    } else {
      html += '<br><em>' + t('no_inputs') + '</em>';
    }

    if (c.amends) {
      html += '<br><strong>' + t('f_amends') + ':</strong> ' + escape(c.amends) +
        (c.reason ? ' &mdash; ' + escape(c.reason) : '');
    }
    if (c.note) html += '<br><strong>' + t('f_note') + ':</strong> ' + escape(c.note);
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
    if (!doc || typeof doc !== 'object' || !doc.commitment || !doc.signature) {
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
        new TextEncoder().encode(canonical(doc.commitment)));
    } catch (e) {
      return show(false, t('v_bad'), t('v_bad_d'));
    }

    if (ok) show(true, t('v_ok'), describe(doc.commitment));
    else show(false, t('v_bad'), t('v_bad_d'));
  }


  // hash a file the reader holds, so they can compare it with plan_sha256
  // or with an input file's hash: this never leaves the browser either
  function wireHashing() {
    var btn = document.getElementById('hashBtn');
    var input = document.getElementById('hashInput');
    var out = document.getElementById('hashOut');
    if (!btn || !input || !out) return;

    btn.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', async function () {
      var file = input.files && input.files[0];
      if (!file) return;
      out.textContent = window.AILINK.t('hashing');
      try {
        var buf = await file.arrayBuffer();
        var digest = await crypto.subtle.digest('SHA-256', buf);
        var hex = Array.from(new Uint8Array(digest))
          .map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
        var doc = null;
        try { doc = JSON.parse(document.getElementById('badgeInput').value); } catch (e) {}
        var match = '';
        if (doc && doc.commitment) {
          var c = doc.commitment;
          if (c.plan_sha256 === hex) match = ' \u2713 ' + window.AILINK.t('match_plan');
          else if ((c.inputs || []).some(function (f) { return f.sha256 === hex; }))
            match = ' \u2713 ' + window.AILINK.t('match_input');
          else match = ' \u2715 ' + window.AILINK.t('match_none');
        }
        out.innerHTML = '<code>' + hex + '</code> &mdash; ' + escape(file.name) + match;
      } catch (e) {
        out.textContent = window.AILINK.t('hash_failed');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    wireHashing();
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

  window.AILINK_PRECOMMIT = { canonical: canonical, verify: verify };
})();
