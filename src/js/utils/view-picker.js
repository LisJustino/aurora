import { h } from './dom.js';

// Seletor ao lado do título da tela. Substitui a segunda fileira de abas: a tela fica com um nível de
// abas só e a escolha de dentro vira um <select> (o custom-select o veste como os outros do app).
// `action` é a ação que as abas antigas já usavam; o global-events chama essa mesma ação.
export function viewPicker({ label, action, value, options }) {
  return h`<label class="view-picker"><span class="sr">${label}</span><select data-pick="${action}"
    aria-label="${label}">${options.map(
      ([id, text]) => h`<option value="${id}"${id === value ? ' selected' : ''}>${text}</option>`,
    )}</select></label>`;
}
