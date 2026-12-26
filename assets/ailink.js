/* AILINK — shared front-end behaviour.
   Each page defines window.TRANSLATIONS = { en: {...}, fr: {...} } before
   loading this file. Same data-i18n mechanism as the original site; the
   chosen language is now remembered between pages. */
(function () {
  'use strict';

  var T = window.TRANSLATIONS || { en: {}, fr: {} };
  var lang = 'en';

  function remembered() {
    try { return localStorage.getItem('ailink-lang'); } catch (e) { return null; }
  }
  function remember(value) {
    try { localStorage.setItem('ailink-lang', value); } catch (e) { /* private mode */ }
  }

  function setLanguage(next) {
    if (!T[next]) return;
    lang = next;
    document.documentElement.lang = next;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      if (T[next][key] !== undefined) el.innerHTML = T[next][key];
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      var key = el.getAttribute('data-i18n-placeholder');
      if (T[next][key] !== undefined) el.placeholder = T[next][key];
    });
    var en = document.getElementById('langEnBtn');
    var fr = document.getElementById('langFrBtn');
    if (en) {
      en.classList.toggle('active', next === 'en');
      en.setAttribute('aria-pressed', next === 'en' ? 'true' : 'false');
    }
    if (fr) {
      fr.classList.toggle('active', next === 'fr');
      fr.setAttribute('aria-pressed', next === 'fr' ? 'true' : 'false');
    }
    remember(next);
    document.dispatchEvent(new CustomEvent('ailink:lang', { detail: next }));
  }

  window.AILINK = {
    lang: function () { return lang; },
    setLanguage: setLanguage,
    t: function (key) { return (T[lang] && T[lang][key]) || key; },
    toast: function (message, kind) {
      var el = document.getElementById('toast');
      if (!el) return;
      el.textContent = message;
      el.className = 'toast show' + (kind ? ' ' + kind : '');
      setTimeout(function () { el.className = 'toast' + (kind ? ' ' + kind : ''); }, 4000);
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    var menuToggle = document.getElementById('menuToggle');
    var navLinks = document.getElementById('navLinks');
    if (menuToggle && navLinks) {
      menuToggle.addEventListener('click', function () {
        var open = navLinks.classList.toggle('show');
        menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      navLinks.querySelectorAll('a').forEach(function (link) {
        link.addEventListener('click', function () {
          if (window.innerWidth <= 768) navLinks.classList.remove('show');
        });
      });
    }

    var en = document.getElementById('langEnBtn');
    var fr = document.getElementById('langFrBtn');
    if (en) en.addEventListener('click', function () { setLanguage('en'); });
    if (fr) fr.addEventListener('click', function () { setLanguage('fr'); });

    var start = remembered();
    if (!start) start = (navigator.language || 'en').toLowerCase().indexOf('fr') === 0 ? 'fr' : 'en';
    setLanguage(start);
  });
})();
