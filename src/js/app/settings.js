import { viewCiclo } from './cycle.js';
import { viewFinancas } from './finance-view.js';
import { connectedGoogleCalendarAccounts, googleCalendarSettingsPanel } from './google-agenda.js';
import { viewHabits } from './habits.js';
import { viewInicio } from './home.js';
import { viewPlanejar } from './planning.js';
import { profileAvatarMarkup } from './shell.js';
import { accountSession, S, settingsView, settingsViewBundle, ui } from './state.js';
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
import { remindersOn, remindersSettings } from './reminders.js';
import { supportSettings } from './settings-support.js';

// Ajustes: abas, rotas e montagem da tela. Cada aba fica no seu arquivo settings-*.js.

export {
  firstName,
  profileDraftFromSettings,
  profileDraftHasChanges,
  applyProfileAvatarFile,
  adjustCurrentProfileAvatar,
} from './settings-profile.js';
export { trashResultsHtml, relationalDataWipeScope } from './settings-data.js';

const LEGACY_SETTINGS_TABS = {
  appearance: 'personalizacao',
  personalization: 'personalizacao',
  preferences: 'preferencias',
  calendar: 'calendars',
  areas: 'preferencias',
  navigation: 'preferencias',
  'areas-navigation': 'preferencias',
  account: 'profile',
  routine: 'preferencias',
  home: 'preferencias',
  data: 'dados',
  support: 'ajuda',
  'mental-health': 'ajuda',
  help: 'ajuda',
};
export const settingsTabId = (id) => LEGACY_SETTINGS_TABS[id] || id;
// Seções: [id, nome, ícone, descrição, palavras que a busca também encontra]. Os grupos do menu estão em features/settings/view.js.
export const SETTINGS_SECTIONS = [
  [
    'profile',
    'Perfil e conta',
    'user',
    'Nome, foto e sua conta',
    'nome foto avatar e-mail email sair sessão conta corpo peso altura',
  ],
  [
    'personalizacao',
    'Personalização',
    'palette',
    'Tema, cor e tamanho do texto',
    'tema escuro claro cor fonte letra texto contraste movimento acessibilidade sublinhar links',
  ],
  [
    'preferencias',
    'Preferências',
    'sliders',
    'Semana, menus e tela inicial',
    'semana segunda domingo sábado água meta vibração tátil revisão ocultar valores discreto ciclo tom mensagens menus áreas ordem início blocos notificações avisos',
  ],
  [
    'lembretes',
    'Lembretes',
    'clock',
    'Contas, tarefas e hábitos',
    'lembretes lembrar avisos notificações notificação push alerta vencimento',
  ],
  ['categorias', 'Suas categorias', 'tags', 'Finanças e tarefas', 'categorias finanças tarefas etiquetas editar'],
  [
    'calendars',
    'Agenda Google',
    'calendar',
    'Contas e calendários conectados',
    'agenda agendas google calendário calendários conectar eventos',
  ],
  [
    'dados',
    'Dados e lixeira',
    'database',
    'Baixar, restaurar e apagados',
    'lixeira restaurar apagar exportar baixar backup cópia excluir conta privacidade',
  ],
  [
    'ajuda',
    'Ajuda e sobre',
    'help',
    'Como funciona, novidades e apoio',
    'como funciona dúvidas perguntas faq novidades contato falar sugestão termos política apoiar apoio doar pix psicológico cvv versão',
  ],
];
// Opções que a busca do app também acha: [seção, nome, palavras].
export const SETTINGS_OPTIONS = [
  ['personalizacao', 'Tema claro ou escuro', 'escuro claro automático modo noturno'],
  ['personalizacao', 'Tamanho do texto', 'letra fonte maior menor ler'],
  ['personalizacao', 'Alto contraste', 'contraste acessibilidade'],
  ['personalizacao', 'Reduzir movimento', 'animação movimento'],
  ['preferencias', 'Primeiro dia da semana', 'segunda domingo calendário'],
  ['preferencias', 'Meta diária de água', 'água litros hidratação'],
  ['preferencias', 'Retorno tátil', 'vibração vibrar'],
  ['preferencias', 'Revisão semanal', 'domingo revisar semana'],
  ['preferencias', 'Ocultar valores financeiros', 'esconder saldo dinheiro'],
  ['preferencias', 'Modo discreto no Ciclo', 'menstruação esconder'],
  ['profile', 'Sair da conta', 'logout sessão desconectar'],
  ['profile', 'Sair de todos os aparelhos', 'logout sessão celular perdido'],
  ['dados', 'Lixeira', 'restaurar apagado'],
  ['dados', 'Baixar meus dados', 'exportar backup cópia'],
  ['profile', 'Apagar conta', 'excluir conta encerrar'],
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
      'megaphone',
      'Novidades',
      'O que saiu desde sua última visita',
      h`<button type="button" class="pill-btn aj-row-btn" data-action="release-notes-open">Ver</button>`,
    )}
    <div class="aj-row"><span class="dot sm" style="--bg:var(--cacau)" aria-hidden="true">${icon('info', 14)}</span><div
      class="row-body"><div class="aj-row-title">Versão</div><div class="row-sub">Aurora web</div></div><span
      class="row-right num">${meta?.dateLabel || 'Web'}</span></div>
  </section>`;
}
// Quem está usando, para o cartão no alto dos Ajustes.
function settingsAccount() {
  const { profile } = S.settings;
  return {
    name: (profile.preferredName || profile.name || '').trim() || 'Seu perfil',
    email: accountSession?.user?.email || (ui.preview ? 'Modo demonstração' : ''),
    avatar: profileAvatarMarkup(settingsView().prefs.profileAppearance, 'settings-account-avatar', 24),
    canSignOut: Boolean(accountSession?.user && !ui.preview),
  };
}
// Estado que dá para ver sem abrir a seção.
function settingsStatus() {
  const accounts = connectedGoogleCalendarAccounts().length;
  return {
    lembretes: remindersOn() ? 'Ligados' : 'Desligados',
    calendars: accounts ? `${accounts} ${accounts === 1 ? 'conta' : 'contas'}` : '',
  };
}
function viewConfig() {
  if (!settingsViewBundle) return '';
  return settingsViewBundle.renderSettingsView({
    S,
    ui,
    sections: SETTINGS_SECTIONS,
    settingsTabId,
    account: settingsAccount(),
    status: settingsStatus(),
    renderers: {
      appearance: settingsViewBundle.aparencia,
      preferencias: (s) =>
        h`${settingsViewBundle.rotina(s)}${settingsViewBundle.homeSettings(s)}${settingsViewBundle.areasNavigationSettings(s)}`,
      lembretes: remindersSettings,
      categories: categoriesSettings,
      calendars: googleCalendarSettingsPanel,
      data: (p) => h`${dataSettings(p)}${dataExportCard()}`,
      help: (s) =>
        h`${ajudaRows()}${helpSettings(s)}<div id="aj-support">${supportSettings()}</div>${
          settingsViewBundle.mentalHealthSection ? settingsViewBundle.mentalHealthSection() : ''
        }`,
      profile: (s) => h`${profileSettings(s)}${accountSessionCard(s)}${accountDeleteCard()}`,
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
