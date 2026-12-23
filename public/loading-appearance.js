(function () {
  var MODE_STORAGE_KEY = 'aurora.theme-mode';
  var savedMode = null;
  try {
    var stored = window.localStorage && window.localStorage.getItem(MODE_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'auto') savedMode = stored;
  } catch (_error) {
    // Sem acesso ao armazenamento local; segue com o tema claro padrão do Aurora.
  }
  var appearanceMode = savedMode || 'light';
  var root = document.documentElement;
  var systemTheme = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

  function applyInitialTheme(mode) {
    var isDark = mode === 'dark'
      || (mode === 'auto' && Boolean(systemTheme && systemTheme.matches));
    root.setAttribute('data-bs-theme', isDark ? 'dark' : 'light');
    root.style.colorScheme = isDark ? 'dark' : 'light';
    root.style.backgroundColor = isDark ? '#17100c' : '#ffffff';
    var statusBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (statusBar) statusBar.content = isDark ? 'black' : 'default';
    var themeMetas = typeof document.querySelectorAll === 'function'
      ? document.querySelectorAll('meta[name="theme-color"]')
      : [];
    for (var i = 0; i < themeMetas.length; i += 1) {
      themeMetas[i].content = isDark ? '#17100c' : '#ffffff';
    }
  }

  function syncManifest(mode) {
    var manifest = document.querySelector('link[rel="manifest"]');
    if (!manifest) return;
    var isDark = mode === 'dark'
      || (mode === 'auto' && systemTheme && systemTheme.matches);
    var next = new URL('manifest-' + (isDark ? 'dark' : 'light') + '.webmanifest', manifest.href);
    if (manifest.href !== next.href) manifest.href = next.href;
  }

  window.auroraManifestTheme = {
    // persist: false aplica o tema sem gravar no navegador (usado na demonstração).
    setMode: function (mode, options) {
      var normalized = mode === 'dark' || mode === 'auto' || mode === 'light' ? mode : 'light';
      appearanceMode = normalized;
      if (!options || options.persist !== false) {
        try {
          if (window.localStorage) window.localStorage.setItem(MODE_STORAGE_KEY, normalized);
        } catch (_error) {}
      }
      applyInitialTheme(normalized);
      syncManifest(normalized);
    }
  };
  applyInitialTheme(appearanceMode);
  syncManifest(appearanceMode);
  function syncSystemTheme() {
    if (appearanceMode !== 'auto') return;
    applyInitialTheme(appearanceMode);
    syncManifest(appearanceMode);
  }
  if (systemTheme) {
    if (typeof systemTheme.addEventListener === 'function') {
      systemTheme.addEventListener('change', syncSystemTheme);
    } else if (typeof systemTheme.addListener === 'function') {
      systemTheme.addListener(syncSystemTheme);
    }
  }
  window.addEventListener('pageshow', syncSystemTheme);
  setTimeout(syncSystemTheme, 0);
})();
