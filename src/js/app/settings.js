import { renderSettingsView } from '../features/settings/view.js';
import { viewCiclo } from './cycle.js';
import { viewFinancas } from './finance-view.js';
import { googleCalendarSettingsPanel } from './google-agenda.js';
import { viewHabits } from './habits.js';
import { viewInicio } from './home.js';
import { viewPlanejar } from './planning.js';
import { pageTitle, tabLabel } from './shell.js';
import { S, ui } from './state.js';
import { aparencia } from './settings-appearance.js';
import { profileSettings, accountSettings } from './settings-profile.js';
import { areasNavigationSettings, homeSettings } from './settings-home.js';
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
  areas: 'areas-navigation',
  navigation: 'areas-navigation',
};
export const settingsTabId = (id) => LEGACY_SETTINGS_TABS[id] || id;
export const SETTINGS_SECTIONS = [
  ['profile', 'Seu perfil', 'user', 'Nome, saudação e idade'],
  ['personalization', 'Aparência e leitura', 'sun', 'Tema, cores e acessibilidade'],
  ['home', 'Tela inicial', 'home', 'Modo e blocos da tela inicial'],
  ['areas-navigation', 'Áreas e menu', 'grid', 'Ativar áreas e organizar o menu'],
  ['data', 'Dados e recuperação', 'archive', 'Gerenciar a lixeira e a recuperação de dados'],
  ['calendars', 'Agendas', 'calendar', 'Conectar contas e escolher calendários'],
  ['mental-health', 'Apoio psicológico', 'heart', 'Onde buscar acolhimento e cuidado'],
  ['account', 'Conta e ajuda', 'info', 'Sessão, novidades e documentos'],
];
const SETTINGS_SECTION_GROUPS = [
  { label: 'Conta', items: ['profile', 'account'] },
  { label: 'Preferências', items: ['personalization', 'home', 'areas-navigation'] },
  { label: 'Dados e cuidado', items: ['calendars', 'data', 'mental-health'] },
];
function viewConfig() {
  return renderSettingsView({
    S,
    ui,
    sections: SETTINGS_SECTIONS,
    sectionGroups: SETTINGS_SECTION_GROUPS,
    settingsTabId,
    tabLabel,
    pageTitle,
    renderers: {
      appearance: aparencia,
      home: homeSettings,
      areasNavigation: areasNavigationSettings,
      data: dataSettings,
      calendars: googleCalendarSettingsPanel,
      account: accountSettings,
      profile: profileSettings,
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
