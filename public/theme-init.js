// Light is the default theme. Applies dark mode before the first paint, only for
// visitors who chose it, so the page never flashes the wrong colours.
try {
  if (localStorage.getItem('mmsplus_theme') === 'dark') document.documentElement.classList.add('dark');
} catch (e) {}
