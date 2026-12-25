import 'bootstrap/js/dist/dropdown';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import '@fontsource-variable/funnel-display/wght.css';
import '@fontsource-variable/funnel-sans/wght.css';
import '../css/app.scss';
import { openApp } from './app/app.js';
import { isPreview } from './app/navigation.js';
import { sampleAccount } from './app/sample-account.js';
import { sampleService } from './app/sample-service.js';
import { sampleSharedLists } from './app/sample-shared-lists.js';
import { startSession } from './app/session.js';
import { listenForInstall } from './services/pwa-install.js';
import { prepareToast } from './app/toast.js';
import { iconSheet } from './ui/icons.js';
import { today } from './utils/dates.js';
import { isNativeApp } from './utils/platform.js';

const root = document.getElementById('app');

document.body.insertAdjacentHTML('afterbegin', iconSheet().s);
prepareToast();
listenForInstall();
if (isNativeApp())
  import('./services/native-auth.js').then(({ initializeNativeAuthBridge }) => initializeNativeAuthBridge());

if (isPreview()) {
  const onLeave = () => window.location.assign('/');
  const sharedLists = sampleSharedLists();
  openApp(root, {
    ...sampleAccount(today(), { withPast: true }),
    sharedLists,
    service: sampleService({ onLeave }),
    detail: 'Dados de exemplo',
    onLeave,
  });
} else {
  startSession(root);
}
