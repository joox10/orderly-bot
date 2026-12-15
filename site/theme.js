// Dark is the default. The choice is remembered and shared by the site and the dashboard (same origin).
(function () {
  var KEY = 'orderly-theme';
  var root = document.documentElement;
  var saved = 'dark';
  try { saved = localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch (e) { /* storage can be blocked */ }
  root.setAttribute('data-theme', saved);
  function sync() {
    var light = root.getAttribute('data-theme') === 'light';
    var nodes = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute('aria-pressed', light ? 'true' : 'false');
      nodes[i].setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode');
    }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!b) return;
    var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem(KEY, next); } catch (err) { /* ignore */ }
    sync();
  });
  document.addEventListener('DOMContentLoaded', sync);
  window.addEventListener('storage', function (e) { if (e.key === KEY) { root.setAttribute('data-theme', e.newValue === 'light' ? 'light' : 'dark'); sync(); } });
})();
