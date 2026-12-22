import { viewCiclo } from './cycle.js';
import { viewFinancas } from './finance-view.js';
import { googleCalendarSettingsPanel } from './google-agenda.js';
import { viewHabits } from './habits.js';
import { viewInicio } from './home.js';
import { viewPlanejar } from './planning.js';
import { pageTitle, tabLabel } from './shell.js';
import { S, settingsViewBundle, ui } from './state.js';
import {
  accountDeleteCard,
  accountSessionCard,
  dataExportCard,
  helpSettings,
  profileSettings,
} from './settings-profile.js';
import { h } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { categoriesSettings, dataSettings } from './settings-data.js';
import { remindersLink, remindersSettings } from './reminders.js';
import { supportSettings } from './settings-support.js';

// Ajustes: abas, rotas e montagem da tela. Cada aba fica no seu arquivo settings-*.js.

export {
  firstName,
  profileDraftFromSettings,
  profileDraftHasChanges,
  applyProfileAvatarFile,
  adjustCurrentProfileAvatar,
} from './settings-profile.js';
export {
  discoverLegacyImport,
  unlockLegacyImport,
  applyLegacyImport,
  clearLegacyBrowserData,
  trashResultsHtml,
  relationalDataWipeScope,
} from './settings-data.js';

const LEGACY_SETTINGS_TABS = {
  appearance: 'personalizacao',
  personalization: 'personalizacao',
  preferences: 'preferencias',
  calendar: 'dados',
  areas: 'preferencias',
  navigation: 'preferencias',
  'areas-navigation': 'preferencias',
  account: 'profile',
  routine: 'preferencias',
  home: 'preferencias',
  calendars: 'dados',
  data: 'dados',
  support: 'ajuda',
  'mental-health': 'ajuda',
  help: 'ajuda',
};
export const settingsTabId = (id) => LEGACY_SETTINGS_TABS[id] || id;
// As seis seções do protótipo: [id, nome, ícone, descrição, palavras que a busca também encontra].
export const SETTINGS_SECTIONS = [
  [
    'profile',
    'Perfil e Conta',
    'user',
    'Nome, foto e sua conta',
    'nome foto avatar e-mail email sair sessão conta corpo peso altura',
  ],
  [
    'personalizacao',
    'Personalização',
    'palette',
    'Tema, cor, tamanho do texto',
    'tema escuro claro cor fonte letra texto contraste movimento acessibilidade sublinhar links',
  ],
  [
    'preferencias',
    'Preferências',
    'sliders',
    'Semana, menus, avisos e tela inicial',
    'semana segunda domingo sábado água meta vibração tátil revisão ocultar valores discreto ciclo tom mensagens menus áreas ordem início blocos notificações avisos',
  ],
  // Tela dentro de Preferências: a busca acha, mas ela não aparece no menu dos Ajustes.
  [
    'lembretes',
    'Lembretes',
    'clock',
    'Avisos de contas, tarefas, hábitos e ciclo',
    'lembretes lembrar avisos notificações notificação push alerta vencimento',
    'preferencias',
  ],
  [
    'categorias',
    'Suas categorias',
    'tags',
    'Categorias de finanças e tarefas',
    'categorias finanças tarefas etiquetas editar',
  ],
  [
    'dados',
    'Dados e Lixeira',
    'database',
    'Lixeira, baixar dados, agendas e sessões',
    'lixeira restaurar apagar exportar baixar backup cópia excluir conta privacidade agenda google sessões',
  ],
  [
    'ajuda',
    'Ajuda e Sobre',
    'help',
    'Como funciona, apoio, novidades e versão',
    'como funciona dúvidas perguntas faq novidades contato falar sugestão termos política apoiar apoio doar pix psicológico cvv versão',
  ],
];
// Busca nos Ajustes também acha opções: [seção, nome, palavras, id do controle].
const SETTINGS_OPTIONS = [
  ['personalizacao', 'Tema claro ou escuro', 'escuro claro automático modo noturno', 'personalization-mode-auto'],
  ['personalizacao', 'Tamanho do texto', 'letra fonte maior menor ler', 'settings-text-scale'],
  ['personalizacao', 'Alto contraste', 'contraste acessibilidade', 'settings-accessibility-contrast'],
  ['personalizacao', 'Reduzir movimento', 'animação movimento', 'settings-accessibility-motion'],
  ['preferencias', 'Primeiro dia da semana', 'segunda domingo calendário', 'routine-week-start'],
  ['preferencias', 'Meta diária de água', 'água litros hidratação', 'routine-water-goal'],
  ['preferencias', 'Retorno tátil', 'vibração vibrar', 'settings-accessibility-vibration'],
  ['preferencias', 'Revisão semanal', 'domingo revisar semana', 'settings-pref-weekly-review'],
  ['preferencias', 'Ocultar valores financeiros', 'esconder saldo dinheiro', 'settings-pref-finance-hidden'],
  ['preferencias', 'Modo discreto no Ciclo', 'menstruação esconder', 'settings-pref-cycle-discreet'],
  ['profile', 'Sair da conta', 'logout sessão desconectar', 'account-session-title'],
  ['profile', 'Sair de todos os aparelhos', 'logout sessão celular perdido', 'account-session-title'],
  ['dados', 'Lixeira', 'restaurar apagado', 'trash-title'],
  ['dados', 'Baixar meus dados', 'exportar backup cópia', 'data-export-title'],
  ['dados', 'Excluir conta', 'apagar conta encerrar', 'account-delete-title'],
];
function ajudaRows() {
  const meta = typeof __AURORA_RELEASE_METADATA__ !== 'undefined' ? __AURORA_RELEASE_METADATA__ : null;
  const row = (bg, ic, title, sub, action) =>
    h`<div class="aj-row"><span class="dot sm" style="--bg:${bg}" aria-hidden="true">${icon(ic, 14)}</span><div
      class="row-body"><div class="aj-row-title">${title}</div><div class="row-sub">${sub}</div></div>${action}</div>`;
  return h`<section class="card settings-section-card" aria-label="Atalhos de ajuda">
    ${row(
      'var(--terracota)',
      'upload',
      'Convidar alguém',
      'Mande o Aurora para quem pode gostar',
      h`<button type="button" class="pill-btn aj-row-btn" data-action="aj-share">Enviar</button>`,
    )}
    ${row(
      'var(--hab)',
      'sliders',
      'Personalizar o Aurora',
      'Refazer as escolhas do primeiro acesso',
      h`<button type="button" class="pill-btn aj-row-btn" data-action="onboarding-reopen">Abrir</button>`,
    )}
    ${row(
      'var(--rosa)',
      'sparkles',
      'Novidades',
      'O que saiu desde sua última visita',
      h`<button type="button" class="pill-btn aj-row-btn" data-action="release-notes-open">Ver</button>`,
    )}
    <div class="aj-row"><span class="dot sm" style="--bg:var(--cacau)" aria-hidden="true">${icon('info', 14)}</span><div
      class="row-body"><div class="aj-row-title">Versão</div><div class="row-sub">Aurora web</div></div><span
      class="row-right num">${meta?.dateLabel || 'Web'}</span></div>
  </section>`;
}
function viewConfig() {
  if (!settingsViewBundle) return '';
  return settingsViewBundle.renderSettingsView({
    S,
    ui,
    sections: SETTINGS_SECTIONS,
    options: SETTINGS_OPTIONS,
    settingsTabId,
    tabLabel,
    pageTitle,
    renderers: {
      appearance: settingsViewBundle.aparencia,
      preferencias: (s) =>
        h`${remindersLink()}${settingsViewBundle.rotina(s)}${settingsViewBundle.homeSettings(s)}${settingsViewBundle.areasNavigationSettings(s)}`,
      lembretes: remindersSettings,
      categories: categoriesSettings,
      data: (p) =>
        h`${dataSettings(p)}${dataExportCard()}${accountSessionCard(S.settings)}${googleCalendarSettingsPanel()}`,
      help: (s) =>
        h`${ajudaRows()}${helpSettings(s)}<div id="aj-support">${supportSettings()}</div>${
          settingsViewBundle.mentalHealthSection ? settingsViewBundle.mentalHealthSection() : ''
        }`,
      profile: (s) => h`${profileSettings(s)}${accountDeleteCard()}`,
    },
  });
}

export const ROUTES = {
  inicio: viewInicio,
  planejar: viewPlanejar,
  financas: viewFinancas,
  ciclo: viewCiclo,
  habitos: viewHabits,
  config: viewConfig,
};
