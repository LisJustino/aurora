// Lista "Arrumar o Início": mostrar ou esconder cada bloco e mudar a ordem.
// Usada em Ajustes e no diálogo aberto pelo toque longo no Início. O sol fica sempre no topo e não entra aqui.
import { h, raw } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import { HOME_BLOCKS } from './personalization.js';

export function homeArrangeList(layout) {
  const ordered = layout.order
    .filter((id) => id !== 'quick')
    .map((id) => HOME_BLOCKS.find(([blockId]) => blockId === id))
    .filter(Boolean);
  return h`<ol class="home-layout-list" aria-label="Blocos do Início, na ordem em que aparecem">${ordered.map(
    ([id, label, description], index) => {
      const shown = layout.visible.includes(id);
      return h`<li class="home-layout-item${shown ? '' : ' is-hidden'}">
        <label class="home-layout-toggle"><input type="checkbox" class="settings-switch" data-change="home-block-visible"
          data-home-block="${id}" ${shown ? raw('checked') : ''}><span><b>${label}</b><small>${description}</small></span></label>
        <span class="home-layout-controls"><button type="button" class="ibtn home-drag-handle"
          data-home-block="${id}" aria-label="Arrastar ${label}" title="Arraste para mudar de lugar">${icon('grip', 16)}</button><button type="button" class="ibtn" data-action="home-block-move"
          data-home-block="${id}" data-direction="-1" aria-label="Subir ${label}" ${index === 0 ? raw('disabled') : ''}>${icon('arrowUp', 16)}</button><button
          type="button" class="ibtn" data-action="home-block-move" data-home-block="${id}" data-direction="1"
          aria-label="Descer ${label}" ${index === ordered.length - 1 ? raw('disabled') : ''}>${icon('arrowDown', 16)}</button></span>
      </li>`;
    },
  )}</ol>`;
}
