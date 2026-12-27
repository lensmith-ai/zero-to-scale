/* Theme choice for the app, read before the page paints (this file is loaded in the head, no defer).
   The visitor's choice lives in localStorage 'zero-to-scale-theme' ('light' or 'dark'; absent means follow the system).
   ?theme=light or ?theme=dark in the address overrides for this visit and writes nothing.
   This page writes the RESOLVED theme on the html element, so its stylesheet needs no media query:
     data-theme  "light" | "dark"  (the effective theme)
     data-choice "system" | "light" | "dark"  (what the visitor chose; "system" when nothing is stored)
     data-paint  "day" when the effective theme is light, absent when dark (the scene engine reads it every time it builds a picture)
   window.zsTheme = { choice(), effective(), set(choice) }; a 'zero-to-scale-theme' event fires on document after every change. */
(function () {
  'use strict';
  var KEY = 'zero-to-scale-theme';
  var d = document.documentElement;
  var mq = null;
  try { mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null; } catch (_) { }
  var asked = null;
  try {
    var q = new URLSearchParams(location.search).get('theme');
    if (q === 'light' || q === 'dark') asked = q;
  } catch (_) { }
  function stored() {
    try { var t = window.localStorage.getItem(KEY); return t === 'light' || t === 'dark' ? t : null; } catch (_) { return null; }
  }
  function choice() { return asked || stored() || 'system'; }
  function effective() { var c = choice(); return c === 'system' ? (mq && mq.matches ? 'light' : 'dark') : c; }
  function apply(notify) {
    var e = effective();
    d.setAttribute('data-theme', e);
    d.setAttribute('data-choice', choice());
    d.style.colorScheme = e; // the canvas takes this colour before the stylesheet has arrived, so a slow connection never shows the wrong theme
    if (e === 'light') d.setAttribute('data-paint', 'day'); else d.removeAttribute('data-paint');
    if (notify) { try { document.dispatchEvent(new Event('zero-to-scale-theme')); } catch (_) { } }
  }
  function set(c) {
    asked = null; // a click is the visitor's own choice and replaces the address override
    try { if (c === 'light' || c === 'dark') window.localStorage.setItem(KEY, c); else window.localStorage.removeItem(KEY); } catch (_) { }
    try {
      var u = new URL(location.href);
      if (u.searchParams.has('theme')) { u.searchParams.delete('theme'); window.history.replaceState(null, '', u.pathname + u.search + u.hash); }
    } catch (_) { }
    apply(true);
  }
  apply(false);
  // A script that does not load, or breaks before the story starts, must not leave "Opening the story…" up for ever.
  window.addEventListener('error', function (e) {
    var broke = (e.target && e.target.tagName === 'SCRIPT') || e.error;
    var line = broke && document.querySelector('#app .deep-wait');
    if (!line) return;
    line.textContent = 'The story could not open. Refresh to try again.';
    line.setAttribute('role', 'alert');
  }, true);
  // A deep link (?step=N, N above 0) opens no landing, so the first view that index.html carries is hidden for it (style.css, html[data-deep]).
  try { if (/[?&]step=0*[1-9]/.test(location.search)) d.setAttribute('data-deep', ''); } catch (_) { }
  window.zsTheme = { choice: choice, effective: effective, set: set };
  var follow = function () { if (choice() === 'system') apply(true); };
  if (mq) { if (mq.addEventListener) mq.addEventListener('change', follow); else if (mq.addListener) mq.addListener(follow); }
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) { if (!asked) apply(true); } });
  window.addEventListener('pageshow', function (e) { if (e.persisted) apply(true); });
}());
