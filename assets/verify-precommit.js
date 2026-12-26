/* Pre-registration page — everything shared lives in ailink-verify.js.
   This file says only what a commitment is and how to show one. */
(function () {
  'use strict';
  var V = window.AILINK_VERIFY;
  var esc = V.escape;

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
    var html = rows
      .filter(function (r) { return r[1] !== undefined && r[1] !== ''; })
      .map(function (r) { return '<strong>' + r[0] + ':</strong> ' + esc(r[1]); })
      .join('<br>');

    html += '<br><strong>' + t('f_blinded') + ':</strong> ' +
      (c.blinded ? t('yes') : t('no'));

    var inputs = Array.isArray(c.inputs) ? c.inputs : [];
    if (inputs.length) {
      html += '<br><strong>' + t('f_inputs') + ':</strong><br>' +
        inputs.map(function (f) {
          f = (f && typeof f === 'object') ? f : {};
          return '&nbsp;&nbsp;' + esc(f.name) + ' &mdash; ' + esc(f.sha256);
        }).join('<br>');
    } else {
      html += '<br><em>' + t('no_inputs') + '</em>';
    }

    if (c.amends) {
      html += '<br><strong>' + t('f_amends') + ':</strong> ' + esc(c.amends) +
        (c.reason ? ' &mdash; ' + esc(c.reason) : '');
    }
    if (c.note) html += '<br><strong>' + t('f_note') + ':</strong> ' + esc(c.note);

    /* The timestamp is the issuer's own clock, not a third party's. Saying so
       here, next to the time itself, is the only honest place for it. */
    html += '<br><br><em>' + t('clock_caveat') + '</em>';
    return html;
  }

  /* Hash a file the reader is holding and say whether it is the plan that was
     committed to, or one of the inputs. This is the part of the page a
     sceptical reader actually uses: the signature proves the commitment is
     ours, this proves the file in their hands is the one it names. It never
     leaves the browser. */
  function wireHashing() {
    var btn = document.getElementById('hashBtn');
    var picker = document.getElementById('hashInput');
    var out = document.getElementById('hashOut');
    if (!btn || !picker || !out) return;

    btn.addEventListener('click', function () { picker.click(); });
    picker.addEventListener('change', async function () {
      var file = picker.files && picker.files[0];
      if (!file) return;
      var t = window.AILINK.t;
      out.textContent = t('hashing');
      try {
        var digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
        var hex = Array.from(new Uint8Array(digest))
          .map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
        /* Compare ONLY against a document that has just verified, and only
           against its signed payload.

           This used to read `doc.commitment` straight out of the textarea.
           That field does not exist in the signed format at all, so for a
           real document the comparison silently never ran — and because a
           top-level field is outside the signature, anyone could bolt
           `"commitment": {"plan_sha256": "<hash of their own file>"}` onto a
           genuinely signed document and make this button say the file
           matched. The whole point of the page is that it cannot say that. */
        var v = window.AILINK_VERIFY.verified;
        var match = '';
        if (!v) {
          match = ' &mdash; ' + t('verify_first');
        } else {
          var c = v.payload || {};
          var inputs = Array.isArray(c.inputs) ? c.inputs : [];
          if (c.plan_sha256 === hex) match = ' \u2713 ' + t('match_plan');
          else if (inputs.some(function (f) { return f && f.sha256 === hex; }))
            match = ' \u2713 ' + t('match_input');
          else match = ' \u2715 ' + t('match_none');
        }
        out.innerHTML = '<code>' + hex + '</code> &mdash; ' + esc(file.name) + match;
      } catch (e) {
        out.textContent = t('hash_failed');
      }
    });
  }
  document.addEventListener('DOMContentLoaded', wireHashing);

  window.AILINK_VERIFY.verify = V.wire({
    kind: 'pre-registration',
    sampleUrl: '../sample-precommit.json',
    describe: describe
  });
})();
