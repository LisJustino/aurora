// Quem já entrou, ou volta do Google, vai direto para o app. Roda antes da primeira pintura, para a página inicial não
// piscar. O build põe este texto dentro da página.
(() => {
  const { search, hash } = window.location;
  const query = new URLSearchParams(search);
  const isBack =
    ['code', 'error', 'error_code'].some((name) => query.has(name)) || /error=|type=recovery/.test(search + hash);
  const hasSession = (storage) => Object.keys(storage).some((key) => /^sb-.+-auth-token(\.\d+)?$/.test(key));
  let isIn = false;
  try {
    isIn = hasSession(window.localStorage) || hasSession(window.sessionStorage);
  } catch {
    // Sem armazenamento não há sessão guardada.
  }
  const isApp = Boolean(window.Capacitor?.isNativePlatform?.());
  if (!isBack && !isIn && !isApp) return;
  document.documentElement.style.visibility = 'hidden';
  window.location.replace(isApp ? '/app.html' : (isBack ? '/entrar' : '/inicio') + search + hash);
})();
