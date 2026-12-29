// Redesenhar mexendo só no que mudou. Foco, rolagem, texto pela metade e o seletor de data aberto continuam.

/** Linhas de lista têm `data-item`. É por ele que cada uma continua sendo a mesma quando muda de lugar. */
const keyOf = (node) => node.dataset?.item || node.id || '';
const isAlike = (old, next) =>
  old.nodeType === next.nodeType && old.nodeName === next.nodeName && keyOf(old) === keyOf(next);

function patchField(old, next) {
  if (old.checked !== next.checked) old.checked = next.checked;
  // Quem está escrevendo não perde o que digitou.
  if (old !== document.activeElement && old.value !== next.value) old.value = next.value;
}

function patchNode(old, next) {
  if (old.nodeType !== Node.ELEMENT_NODE) {
    if (old.nodeValue !== next.nodeValue) old.nodeValue = next.nodeValue;
    return;
  }
  for (const { name } of [...old.attributes]) if (!next.hasAttribute(name)) old.removeAttribute(name);
  for (const { name, value } of [...next.attributes])
    if (old.getAttribute(name) !== value) old.setAttribute(name, value);
  // O que está num encaixe foi posto ali por outra parte do app, e não vem no HTML.
  if (old.matches('[data-slot]')) return;
  if (old.matches('input, textarea')) patchField(old, next);
  else patchChildren(old, next);
  // O que a pessoa escolheu fica no `value`, que os atributos das opções não mudam mais.
  if (old.matches('select') && old.value !== next.value) old.value = next.value;
}

function patchChildren(parent, next) {
  const keyed = new Map([...parent.children].filter(keyOf).map((child) => [keyOf(child), child]));
  let current = parent.firstChild;
  for (const wanted of [...next.childNodes]) {
    const match = keyOf(wanted) ? keyed.get(keyOf(wanted)) : current;
    if (!match || !isAlike(match, wanted)) {
      parent.insertBefore(wanted, current);
      continue;
    }
    if (match === current) current = current.nextSibling;
    else parent.insertBefore(match, current);
    patchNode(match, wanted);
  }
  while (current) {
    const following = current.nextSibling;
    current.remove();
    current = following;
  }
}

/**
 * Deixa o conteúdo de `target` igual ao HTML.
 * @param {HTMLElement} target
 * @param {{ s: string }} html o que o template `h` devolve
 */
export function patch(target, html) {
  const active = document.activeElement;
  const next = document.createElement('template');
  next.innerHTML = html.s;
  patchChildren(target, next.content);
  // Trocar de lugar tira o foco, mesmo sendo o mesmo elemento.
  if (active !== document.activeElement && target.contains(active)) active.focus({ preventScroll: true });
}
