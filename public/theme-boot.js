// Applies the saved theme before first paint (the strict CSP forbids inline scripts, so this is a tiny
// blocking file). App re-applies the authoritative theme from saved progress right after.
try {
  var t = localStorage.getItem('cutwise.theme');
  if (t && /^[a-z]{1,16}$/.test(t)) document.documentElement.dataset.theme = t;
} catch (e) {}
