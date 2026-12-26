/* Contact form.
 *
 * The previous version imported the Appwrite SDK from a CDN inside a module
 * script and bound the submit handler afterwards. If that import failed —
 * CDN down, network blocked, corporate proxy — the handler never existed,
 * the browser fell back to a plain GET, and the person's typed message was
 * gone with no error. A contact form that loses the message is worse than
 * no contact form, because the sender believes they have been in touch.
 *
 * So: the handler is bound immediately, before anything can fail, and the
 * submission is a plain fetch to Appwrite's REST API. No third-party script
 * runs on this path at all. If the request fails for any reason, the text is
 * kept on screen and an email fallback is offered, pre-filled, so the words
 * already typed are never lost.
 */
(function () {
  'use strict';

  var ENDPOINT = 'https://sgp.cloud.appwrite.io/v1';
  var PROJECT_ID = 'ailink';
  var DATABASE_ID = '69c72699001a3616849c';
  var COLLECTION_ID = 'contact_submissions';
  var FALLBACK_EMAIL = 'liwei.rong@ailink.ca';
  var TIMEOUT_MS = 15000;

  function say(kind, html) {
    var el = document.getElementById('formStatus');
    if (!el) return;
    el.className = 'verdict show ' + kind;
    el.innerHTML = html;
  }

  function mailtoLink(payload) {
    var subject = 'AILINK enquiry — ' + (payload.institution || payload.name);
    var body = [
      payload.message, '', '—',
      'Name: ' + payload.name,
      'Email: ' + payload.email,
      payload.institution ? 'Institution: ' + payload.institution : ''
    ].filter(Boolean).join('\n');
    /* Most mail clients drop a mailto: over about 2000 characters without a
       word of explanation, so a long message would vanish on the one route
       that exists to stop messages vanishing. */
    var link = 'mailto:' + FALLBACK_EMAIL +
      '?subject=' + encodeURIComponent(subject) +
      '&body=' + encodeURIComponent(body);
    if (link.length > 1900) {
      link = 'mailto:' + FALLBACK_EMAIL +
        '?subject=' + encodeURIComponent(subject) +
        '&body=' + encodeURIComponent(
          body.slice(0, 600) +
          '\n\n[...] the rest was too long to carry in a mail link — ' +
          'please paste it from the form, it is still on screen.');
    }
    return link;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var form = document.getElementById('contactForm');
    if (!form) return;
    var btn = document.getElementById('submitBtn');
    var sending = false;

    /* Bound here, synchronously. Whatever else fails later, the browser will
       never navigate away and discard what the person wrote. */
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (sending) return;

      /* Never assume the shared script loaded. If it did not, fall back
         to the key name rather than throwing and losing the message. */
      var t = (window.AILINK && window.AILINK.t) || function (k) { return k; };
      var payload = {
        name: document.getElementById('name').value.trim(),
        email: document.getElementById('email').value.trim(),
        institution: document.getElementById('institution').value.trim(),
        message: document.getElementById('message').value.trim(),
        submittedat: new Date().toISOString(),
        language: (window.AILINK && window.AILINK.lang()) || 'en'
      };

      /* A field no person sees and no person fills in. A bot gets silence;
         but an over-eager autofill would too, so say something rather than
         leaving someone staring at a button that does nothing. */
      if (document.getElementById('company').value) {
        return say('bad', t('send_failed') +
          ' <a href="' + mailtoLink(payload) + '">' + t('send_by_email') + '</a>');
      }

      if (!payload.name || !payload.email || !payload.message) {
        return say('bad', t('toast_required'));
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
        return say('bad', t('bad_email'));
      }

      sending = true;
      var original = btn.textContent;
      btn.disabled = true;
      btn.textContent = t('sending');
      say('warn', t('sending'));

      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);

      try {
        var res = await fetch(
          ENDPOINT + '/databases/' + DATABASE_ID +
          '/collections/' + COLLECTION_ID + '/documents',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Appwrite-Project': PROJECT_ID,
              'X-Appwrite-Response-Format': '1.4.0'
            },
            body: JSON.stringify({ documentId: 'unique()', data: payload }),
            signal: controller.signal
          });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        say('ok', t('toast_success'));
        form.reset();
      } catch (err) {
        /* The text stays in the boxes. The person is given a way out that
           does not depend on anything of ours working. */
        say('bad', t('send_failed') +
          ' <a href="' + mailtoLink(payload) + '">' + t('send_by_email') + '</a>');
      } finally {
        clearTimeout(timer);
        sending = false;
        btn.disabled = false;
        btn.textContent = original;
      }
    });
  });
})();
