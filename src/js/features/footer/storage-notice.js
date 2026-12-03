const STORAGE_KEY = 'aurora-storage-notice';
const GOOGLE_REVOCATION_KEY = 'aurora-google-revocation-warning';

function wasDismissed() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function remember() {
  try {
    localStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // Sem armazenamento local o aviso volta na próxima visita.
  }
}

export function flagGoogleRevocationWarning() {
  try {
    sessionStorage.setItem(GOOGLE_REVOCATION_KEY, '1');
  } catch {
    // Ignora quando o armazenamento de sessão não está disponível.
  }
}

function syncNoticePadding() {
  const hasVisibleNotice = Boolean(
    document.getElementById('storage-notice') || document.getElementById('google-revocation-notice'),
  );
  document.documentElement.classList.toggle('has-storage-notice', hasVisibleNotice);
}

export function showGoogleRevocationNoticeIfNeeded() {
  let pending = false;
  try {
    pending = sessionStorage.getItem(GOOGLE_REVOCATION_KEY) === '1';
    if (pending) sessionStorage.removeItem(GOOGLE_REVOCATION_KEY);
  } catch {
    return;
  }
  if (!pending || document.getElementById('google-revocation-notice')) return;
  const notice = document.createElement('section');
  notice.id = 'google-revocation-notice';
  notice.className = 'storage-notice';
  notice.setAttribute('role', 'status');
  notice.setAttribute('aria-live', 'polite');
  notice.setAttribute('aria-label', 'Aviso sobre permissão do Google Agenda');
  const message = document.createElement('p');
  message.append(
    'Sua conta Aurora foi excluída, mas não foi possível confirmar a revogação automática no Google. Se conectou o Google Agenda, remova o acesso em ',
  );
  const link = document.createElement('a');
  link.href = 'https://myaccount.google.com/permissions';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Permissões da Conta Google';
  const srHint = document.createElement('span');
  srHint.className = 'sr';
  srHint.textContent = ' (abre em nova aba)';
  link.append(srHint);
  message.append(link, '.');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn primary';
  button.textContent = 'Entendi';
  button.addEventListener('click', () => {
    notice.remove();
    syncNoticePadding();
  });
  notice.append(message, button);
  document.body.append(notice);
  syncNoticePadding();
}

// Aviso informativo: o Aurora só usa armazenamento necessário e não rastreia, então não há o que aceitar.
export function showStorageNotice() {
  showGoogleRevocationNoticeIfNeeded();
  if (wasDismissed() || document.getElementById('storage-notice')) return;
  const notice = document.createElement('section');
  notice.id = 'storage-notice';
  notice.className = 'storage-notice';
  notice.setAttribute('role', 'region');
  notice.setAttribute('aria-label', 'Aviso sobre cookies e armazenamento');
  const message = document.createElement('p');
  message.append(
    'O Aurora não usa cookies de publicidade nem rastreia você. Guardamos só o necessário para manter a sessão e as preferências. ',
  );
  const link = document.createElement('a');
  link.href = '/privacy.html#privacy-cookies';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Saiba mais';
  const srHint = document.createElement('span');
  srHint.className = 'sr';
  srHint.textContent = ' (abre em nova aba)';
  link.append(srHint);
  message.append(link, '.');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn primary';
  button.textContent = 'Entendi';
  button.addEventListener('click', () => {
    remember();
    notice.remove();
    syncNoticePadding();
  });
  notice.append(message, button);
  document.body.append(notice);
  syncNoticePadding();
}
