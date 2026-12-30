// Termos e privacidade por cima da entrada, sem tirar a pessoa do que estava fazendo.
import { h, raw } from '../../utils/dom.js';
import { openSheet, sheetHead } from '../sheet.js';
import { desktop } from '../wide.js';

async function readDocument(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} respondeu ${response.status}.`);
  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  const text = page.querySelector('.legal-document');
  if (!text) throw new Error(`${path} veio sem o documento.`);
  return text.innerHTML;
}

/** O índice rola dentro da folha. Os outros links abrem à parte. */
function followLinks(body, signal) {
  body.addEventListener(
    'click',
    (event) => {
      const link = event.target.closest('.legal-document a');
      if (!link) return;
      const target = link.getAttribute('href');
      if (!target.startsWith('#')) return link.setAttribute('target', '_blank');
      event.preventDefault();
      body.querySelector(`[id="${CSS.escape(target.slice(1))}"]`)?.scrollIntoView();
    },
    { signal },
  );
}

/**
 * No computador abre ao lado do formulário: dá para ler e aceitar na mesma tela.
 * @param {{ title: string, path: string, onClose: () => void }} legal
 */
function openLegalSheet({ title, path, onClose }) {
  let text = '';
  let failed = false;
  const sheet = openSheet({
    draw: () =>
      h`${sheetHead(title, 'muted')}<h2 id="sheet-title" class="visually-hidden">${title}</h2>${
        text
          ? h`<div class="legal-document">${raw(text)}</div>`
          : failed
            ? h`<p class="lead" role="alert">Não deu para abrir aqui. <a href="${path}" target="_blank" rel="noopener">Abrir em outra página</a></p>`
            : h`<p class="lead" role="status">Abrindo…</p>`
      }`,
    onOpen: followLinks,
    onClose,
    isAside: desktop.matches,
  });
  readDocument(path)
    .then((html) => (text = html))
    .catch((error) => {
      console.warn('aurora: o documento não abriu.', error);
      failed = true;
    })
    .finally(sheet.redraw);
  return sheet;
}

/** Os links de termos das telas de entrada. O endereço continua valendo para abrir em outra aba. */
export function openLegalLinks(root, signal) {
  let opened = null;
  const close = () => opened?.sheet.close();
  signal.addEventListener('abort', close);
  window.addEventListener('popstate', close, { signal });
  root.addEventListener(
    'click',
    (event) => {
      if (event.target.closest('a[data-link]')) close();
      const link = event.target.closest('a[data-legal]');
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      const path = link.getAttribute('href');
      if (opened?.path === path) return;
      close();
      const current = { path, sheet: null };
      const onClose = () => {
        if (opened === current) opened = null;
      };
      current.sheet = openLegalSheet({ title: link.textContent, path, onClose });
      opened = current;
    },
    { signal },
  );
}
