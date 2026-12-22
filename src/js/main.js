import '../css/main.css';
import { registerViewportKeyboard } from './app/viewport-keyboard.js';
import { registerRender } from './app/render.js';
import { registerDialogs } from './app/dialogs.js';
import { registerActions } from './app/actions.js';
import { upcomingDueItems } from './app/finance-view.js';
import { registerPwaSupport } from './app/pwa-update.js';
import { registerReminders } from './app/reminders.js';
import { accessibilityOption, nav } from './app/render.js';
import { areaOn, brl } from './app/shell.js';
import { registerForms } from './app/forms.js';
import { registerGlobalEvents } from './app/global-events.js';
import { registerAppMenuSheet } from './app/shell.js';
import { registerFinanceDialogs } from './app/finance-dialogs.js';
import { registerFinanceActions } from './app/finance-actions.js';
import { registerFinanceExtras } from './app/finance-extras.js';
import { registerFinanceTools } from './app/finance-tools.js';
import { registerStartup } from './app/startup.js';
import { showAccountStartupError, startAurora } from './app/startup.js';

export { startAuthenticatedAurora } from './app/startup.js';

registerViewportKeyboard();
registerRender();
registerDialogs();
registerActions();
registerReminders({ accessibilityOption, areaOn, brl, openPath: nav, registerPwaSupport, upcomingDueItems });
registerForms();
registerGlobalEvents();
registerAppMenuSheet();
registerFinanceDialogs();
registerFinanceActions();
registerFinanceExtras();
registerFinanceTools();
registerStartup();
startAurora().catch((error) => {
  console.error('Aurora: a inicialização segura falhou.', error);
  showAccountStartupError(
    document.getElementById('app'),
    import.meta.env.DEV
      ? 'Não foi possível carregar os módulos de conta. Inicie o projeto com `npm run dev`; a prévia local (`?preview`) não exige login.'
      : 'O Aurora não conseguiu abrir agora. Seus dados continuam salvos. Toque em Tentar de novo.',
    { retry: !import.meta.env.DEV },
  );
});
