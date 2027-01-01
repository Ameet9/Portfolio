// Runs before the app so the saved (or system) theme is applied without a flash.
(function () {
  var theme;
  try {
    theme = localStorage.getItem('theme');
  } catch (e) {
    // Storage is blocked: use the system setting.
  }
  if (theme !== 'dark' && theme !== 'light') {
    theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.classList.add(theme);
})();
