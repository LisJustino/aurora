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
import { dataSettings } from './settings-data.js';
import { supportSettings } from './settings-support.js';
import { pixKey } from '../constants/support.js';
import { notificationsSettings } from './settings-notifications.js';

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
  appearance: 'personalization',
  preferences: 'routine',
  calendar: 'personalization',
  areas: 'home',
  navigation: 'home',
  'areas-navigation': 'home',
  account: 'profile',
};
export const settingsTabId = (id) => LEGACY_SETTINGS_TABS[id] || id;
// Lista curta dos Ajustes: [id, nome, ícone, descrição, palavras que a busca também encontra].
export const SETTINGS_SECTIONS = [
  ['profile', 'Perfil e conta', 'user', 'Nome, foto e sua conta', 'nome foto avatar e-mail email sair sessão conta'],
  [
    'personalization',
    'Aparência e leitura',
    'sun',
    'Tema, cor, tamanho do texto',
    'tema escuro claro cor fonte letra texto contraste movimento acessibilidade',
  ],
  [
    'routine',
    'Rotina e preferências',
    'repeat',
    'Semana, água, vibração, valores',
    'semana segunda domingo água meta vibração tátil revisão ocultar valores discreto ciclo tom mensagens',
  ],
  [
    'notifications',
    'Avisos',
    'bell',
    'Ligar e testar neste aparelho',
    'avisos notificações lembretes push celular teste',
  ],
  [
    'home',
    'Áreas e tela inicial',
    'grid',
    'Ligar áreas e montar o Início',
    'áreas menu abas finanças hábitos ciclo início blocos mensagem ordem',
  ],
  ['calendars', 'Agendas', 'calendar', 'Google Agenda e calendários', 'google agenda calendário compromissos conectar'],
  [
    'data',
    'Privacidade e dados',
    'archive',
    'Lixeira, baixar dados, excluir conta',
    'lixeira restaurar apagar exportar baixar backup cópia excluir conta privacidade',
  ],
  // Só entra na lista quando há chave Pix (constants/support.js).
  ...(pixKey()
    ? [
        [
          'support',
          'Apoiar o Aurora',
          'coffee',
          'Uma ajuda opcional, de qualquer valor',
          'apoiar apoio doar doação contribuir ajudar colaborar pix',
        ],
      ]
    : []),
  [
    'help',
    'Ajuda',
    'info',
    'Como funciona, perguntas e novidades',
    'como funciona dúvidas perguntas faq novidades contato falar sugestão termos política',
  ],
  [
    'mental-health',
    'Apoio psicológico',
    'heart',
    'Onde buscar acolhimento',
    'cvv apoio ajuda emocional psicólogo saúde mental',
  ],
];
// Busca nos Ajustes também acha opções: [seção, nome, palavras, id do controle].
export const SETTINGS_OPTIONS = [
  ['personalization', 'Tema claro ou escuro', 'escuro claro automático modo noturno', 'personalization-mode-auto'],
  ['personalization', 'Tamanho do texto', 'letra fonte maior menor ler', 'settings-text-scale'],
  ['personalization', 'Alto contraste', 'contraste acessibilidade', 'settings-accessibility-contrast'],
  ['personalization', 'Reduzir movimento', 'animação movimento', 'settings-accessibility-motion'],
  ['routine', 'Primeiro dia da semana', 'segunda domingo calendário', 'routine-week-start'],
  ['routine', 'Meta diária de água', 'água litros hidratação', 'routine-water-goal'],
  ['routine', 'Retorno tátil', 'vibração vibrar', 'settings-accessibility-vibration'],
  ['routine', 'Revisão semanal', 'domingo revisar semana', 'settings-pref-weekly-review'],
  ['routine', 'Ocultar valores financeiros', 'esconder saldo dinheiro', 'settings-pref-finance-hidden'],
  ['routine', 'Modo discreto no Ciclo', 'menstruação esconder', 'settings-pref-cycle-discreet'],
  ['notifications', 'Ligar os avisos', 'notificação push lembrete celular', 'notifications-title'],
  ['profile', 'Sair da conta', 'logout sessão desconectar', 'account-session-title'],
  ['profile', 'Sair de todos os aparelhos', 'logout sessão celular perdido', 'account-session-title'],
  ['data', 'Lixeira', 'restaurar apagado', 'trash-title'],
  ['data', 'Baixar meus dados', 'exportar backup cópia', 'data-export-title'],
  ['data', 'Excluir conta', 'apagar conta encerrar', 'account-delete-title'],
];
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
      routine: settingsViewBundle.rotina,
      notifications: notificationsSettings,
      home: (s) => h`${settingsViewBundle.homeSettings(s)}${settingsViewBundle.areasNavigationSettings(s)}`,
      data: (p) => h`${dataSettings(p)}${dataExportCard()}${accountDeleteCard()}`,
      calendars: googleCalendarSettingsPanel,
      help: helpSettings,
      support: supportSettings,
      profile: (s) => h`${profileSettings(s)}${accountSessionCard(s)}`,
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
