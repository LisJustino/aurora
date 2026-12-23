// Logo depois de um envio, a página pode vir de uma versão e os arquivos dela, de outra: ela abriria em branco ou sem
// estilo. Aqui ela avisa, espera a versão chegar inteira e abre de novo. O build põe este texto dentro de cada página
// (scripts/copy-static-assets.mjs), para ele não depender de nenhum outro arquivo.
(() => {
  const COUNT = 'aurora:reopen';
  const FORGET_AFTER = 5 * 60_000;
  // Em segundos. Somam um minuto e meio, mais do que uma troca leva. Cada vez que a página reabre, começa de uma adiante:
  // assim ela não recarrega para sempre.
  const WAITS = [1, 2, 4, 8, 16, 16, 16, 16, 16];
  let isWaiting = false;

  // Navegador sem light-dark() usa as cores do sistema, que também seguem o claro e o escuro.
  function show(title, text, button = '') {
    const body = document.body || document.documentElement.appendChild(document.createElement('body'));
    body.innerHTML = `<style>
      body { margin: 0; }
      .reopen { display: grid; place-content: center; justify-items: center; min-height: 100vh; min-height: 100svh;
        box-sizing: border-box; padding: 32px 20px; color: CanvasText; color: light-dark(#2a1910, #f7eee6);
        font: 1.0625rem/1.5 "Funnel Sans Variable", system-ui, sans-serif; text-align: center; }
      .reopen svg { width: 112px; margin-bottom: 28px; }
      .reopen h1 { margin: 0 0 10px; font: 650 1.75rem/1.15 "Funnel Display Variable", system-ui, sans-serif;
        letter-spacing: -0.03em; outline: 0; text-wrap: balance; }
      .reopen p { max-width: 24rem; margin: 0; color: inherit; color: light-dark(#766357, #b7a396); text-wrap: balance; }
      .reopen button { min-height: 48px; margin-top: 24px; padding: 0 24px; border: 0; border-radius: 99px;
        background: CanvasText; background: light-dark(#5d3c27, #ecd6c4); color: Canvas; color: light-dark(#fff, #2a1910);
        font: inherit; font-weight: 600; cursor: pointer; }
      .reopen button:focus-visible { outline: 3px solid #ad8e77; outline-offset: 3px; }
    </style>
    <main class="reopen"><svg viewBox="0 0 60 30" aria-hidden="true">
      <path fill="#cfb49d" style="fill:light-dark(#cfb49d,#5c4233)" d="M0 30A30 30 0 0 1 60 30Z"/>
      <path fill="#94694c" style="fill:light-dark(#94694c,#aa8267)" d="M7.5 30A22.5 22.5 0 0 1 52.5 30Z"/>
      <path fill="currentColor" style="fill:light-dark(#452b1b,#fbeadd)" d="M15 30A15 15 0 0 1 45 30Z"/></svg>
      <h1 tabindex="-1">${title}</h1><p>${text}</p>${button && `<button type="button">${button}</button>`}</main>`;
    body.querySelector('h1').focus({ preventScroll: true });
    return body.querySelector('button');
  }

  /** Quantas vezes a página já reabriu há pouco. Sem onde contar, quem tenta de novo é a pessoa. */
  function countReopens() {
    try {
      const [count, at] = (sessionStorage.getItem(COUNT) || '0 0').split(' ').map(Number);
      const reopens = Date.now() - at < FORGET_AFTER ? count : 0;
      sessionStorage.setItem(COUNT, `${reopens + 1} ${Date.now()}`);
      return reopens;
    } catch {
      return WAITS.length;
    }
  }

  /** Se a página de agora tem todos os arquivos. O que chega fica guardado, e ela já abre com ele. */
  async function isWhole() {
    const page = await fetch(window.location.pathname, { cache: 'no-store' });
    const files = [...new Set((await page.text()).match(/\/assets\/[\w./-]+\.(?:css|js)/g))];
    const answers = await Promise.all(files.map((file) => fetch(file)));
    await Promise.all(answers.map((answer) => answer.blob()));
    return files.length > 0 && answers.every(({ ok }) => ok);
  }

  async function reopen() {
    if (isWaiting) return;
    isWaiting = true;
    window.stop();
    if (navigator.onLine === false) {
      show('Sem internet', 'Quando ela voltar, o aurora abre sozinho.');
      window.addEventListener('online', () => window.location.reload());
      return;
    }
    show('Atualizando o aurora', 'Saiu uma versão nova. Ele abre sozinho em instantes.');
    for (const seconds of WAITS.slice(countReopens())) {
      await new Promise((done) => setTimeout(done, seconds * 1000));
      if (await isWhole().catch(() => false)) return window.location.reload();
    }
    show(
      'Não deu para abrir',
      'Os seus dados estão guardados. Confira a internet e tente de novo.',
      'Tentar de novo',
    ).addEventListener('click', () => {
      try {
        sessionStorage.removeItem(COUNT);
      } catch {}
      window.location.reload();
    });
  }

  window.addEventListener(
    'error',
    ({ target }) => {
      const isNeeded = target.localName === 'script' || target.rel === 'stylesheet';
      const file = target.src || target.href || '';
      if (isNeeded && file.startsWith(`${window.location.origin}/assets/`)) reopen();
    },
    true,
  );
})();
