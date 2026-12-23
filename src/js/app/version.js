// @ts-check
// Versão nova. Quem deixa o app aberto por dias continua na página antiga até ela recarregar.

/** Arquivos com que esta página abriu. O nome de cada um muda quando o conteúdo muda. */
const files = [...document.querySelectorAll('script[src], link[href]')]
  .map((tag) => tag.getAttribute('src') || tag.getAttribute('href') || '')
  .filter((path) => path.startsWith('/assets/'));

/** Se o site já entrega uma página diferente desta, com todos os arquivos dela. */
export async function hasNewVersion() {
  try {
    const response = await fetch(window.location.pathname, { cache: 'no-cache' });
    const page = response.ok ? await response.text() : '';
    const latest = [...new Set(page.match(/\/assets\/[\w./-]+\.\w+/g))];
    if (!latest.length || files.every((path) => latest.includes(path))) return false;
    const answers = await Promise.all(latest.map((path) => fetch(path)));
    return answers.every(({ ok }) => ok);
  } catch {
    return false;
  }
}
