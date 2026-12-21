import { renderHtmlTemplate } from './html-template.js';
import { h, raw } from './dom.js';
import { icon } from './icons.js';

const EMPTY_STATE_TEMPLATE = `<section class="empty empty-state {{class-name}}" data-empty-state role="status"
  aria-live="polite" {{hidden}}>
  <span class="eic empty-state-icon" aria-hidden="true">{{icon}}</span>
  <div class="empty-copy">
    <{{heading-level}} class="empty-state-title">{{title}}</{{heading-level}}>
    <p class="empty-state-description">{{description}}</p>
  </div>
  <div class="empty-action">{{action}}</div>
</section>`;
const HEADING_LEVELS = new Set(['h2', 'h3', 'h4', 'h5', 'h6']);

export function emptyState({
  title,
  description,
  action,
  iconName = 'inbox',
  headingLevel = 'h3',
  className = '',
  hidden = false,
}) {
  const level = HEADING_LEVELS.has(headingLevel) ? headingLevel : 'h3';
  const stateTitle = String(title || '').trim();
  const finalTitle = /[.!?]$/.test(stateTitle) ? stateTitle : `${stateTitle}.`;
  const actionMarkup = action && typeof action.s === 'string' ? action.s : '';
  const html = renderHtmlTemplate(
    EMPTY_STATE_TEMPLATE,
    {
      'class-name': h`${className}`.s,
      hidden: hidden ? 'hidden' : '',
      icon: h`${icon(iconName, 24)}`.s,
      'heading-level': level,
      title: h`${finalTitle}`.s,
      description: h`${description || ''}`.s,
      action: actionMarkup,
    },
    'estado vazio',
  );
  return raw(html);
}

/**
 * Tela vazia que ensina: uma frase curta, três exemplos tocáveis e o botão de criar o primeiro item.
 * Some sozinha quando o primeiro item existe (quem chama só a mostra quando a área está vazia).
 * Com `illustration` (SVG em texto) o desenho substitui o ícone.
 * @param {{title:string, text:string, examples:Array<{label:string, action:string, data?:Record<string,string>}>, button:{label:string, action:string}, iconName?:string}} options
 */
export function teachingEmptyState({ title, text, examples = [], button, iconName = 'lightbulb', illustration = '' }) {
  const dataAttrs = (data = {}) =>
    raw(
      Object.entries(data)
        .map(([key, value]) => `data-${key}="${h`${value}`.s}"`)
        .join(' '),
    );
  const art = illustration ? h`<span class="empty-illustration" aria-hidden="true">${raw(illustration)}</span>` : '';
  return h`<section class="empty teaching-empty" aria-label="${title}">
    ${art || h`<span class="eic empty-state-icon" aria-hidden="true">${icon(iconName, 24)}</span>`}
    <div class="empty-copy"><h3 class="empty-state-title">${title}</h3><p class="empty-state-description">${text}</p></div>
    ${
      examples.length
        ? h`<div class="teaching-empty-examples" role="group" aria-label="Exemplos para começar">${examples.map(
            (example) =>
              h`<button type="button" class="capture-chip" data-action="${example.action}" ${dataAttrs(example.data)}>${example.label}</button>`,
          )}</div>`
        : ''
    }
    ${button ? h`<div class="empty-action"><button type="button" class="btn primary" data-action="${button.action}">${icon('plus', 16)}${button.label}</button></div>` : ''}
  </section>`;
}
