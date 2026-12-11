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
  preferences: 'personalization',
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
    'tema escuro claro cor fonte letra texto contraste movimento semana água vibração ocultar valores discreto',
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
function viewConfig() {
  if (!settingsViewBundle) return '';
  return settingsViewBundle.renderSettingsView({
    S,
    ui,
    sections: SETTINGS_SECTIONS,
    settingsTabId,
    tabLabel,
    pageTitle,
    renderers: {
      appearance: settingsViewBundle.aparencia,
      home: (s) => h`${settingsViewBundle.homeSettings(s)}${settingsViewBundle.areasNavigationSettings(s)}`,
      data: (p) => h`${dataSettings(p)}${dataExportCard()}${accountDeleteCard()}`,
      calendars: googleCalendarSettingsPanel,
      help: helpSettings,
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
