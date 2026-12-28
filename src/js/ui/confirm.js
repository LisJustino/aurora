// Antes de apagar, a própria linha pergunta se é isso mesmo. Tocar em apagar sem querer não apaga nada.

/**
 * Troca o botão de apagar pela pergunta. O "Sim" é o mesmo botão, já confirmado.
 * @param {HTMLElement} button
 */
export function askBefore(button) {
  const box = document.createElement('div');
  box.className = 'option-confirm';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Tem certeza?');
  const question = document.createElement('p');
  question.textContent = 'Tem certeza?';
  const yes = document.createElement('button');
  yes.type = 'button';
  yes.className = 'btn btn-danger';
  Object.assign(yes.dataset, button.dataset, { confirmed: '1' });
  const name = button.textContent.trim();
  yes.textContent = `Sim, ${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  const no = document.createElement('button');
  no.type = 'button';
  no.className = 'btn btn-light';
  no.textContent = 'Não';
  no.addEventListener('click', (event) => {
    event.stopPropagation();
    box.remove();
    button.hidden = false;
    button.focus({ preventScroll: true });
  });
  box.append(question, yes, no);
  button.hidden = true;
  button.after(box);
  no.focus({ preventScroll: true });
  box.scrollIntoView({ block: 'nearest' });
}
