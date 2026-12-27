/* Certificate page — everything shared lives in ailink-verify.js.
   This file says only what a certificate is and how to show one. */
(function () {
  'use strict';
  var V = window.AILINK_VERIFY;
  var esc = V.escape;

  function describe(badge) {
    var t = window.AILINK.t;
    var rows = [
      [t('f_holder'), badge.holder],
      [t('f_course'), badge.course],
      [t('f_employer'), badge.employer],
      [t('f_completed'), badge.completed],
      [t('f_issued'), badge.issued_at],
      [t('f_hours'), badge.hours],
      [t('f_id'), badge.id]
    ];
    var html = rows
      .filter(function (r) { return r[1] !== undefined && r[1] !== ''; })
      .map(function (r) { return '<strong>' + r[0] + ':</strong> ' + esc(r[1]); })
      .join('<br>');
    if (badge.repository) {
      /* Escaping stops HTML injection but not a dangerous scheme. The signing
         tool refuses anything but https, and so does this: a document signed
         before that rule existed must not be able to put javascript: into an
         href on our page. */
      var safe = /^https:\/\//i.test(String(badge.repository));
      html += '<br><strong>' + t('f_repo') + ':</strong> ' + (safe
        ? '<a href="' + esc(badge.repository) + '" target="_blank" rel="noopener noreferrer">' +
          esc(badge.repository) + '</a>'
        : esc(badge.repository) + ' <em>' + t('not_https') + '</em>');
    }
    return html;
  }

  window.AILINK_VERIFY.verify = V.wire({
    kind: 'certificate',
    sampleUrl: '../sample-certificate.json',
    describe: describe
  });
})();
