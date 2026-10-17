async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      ...options,
      headers: {
        ...(options.body ? { 'content-type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
  } catch (error) {
    throw new Error('Não foi possível conectar à API da Aurora.', { cause: error });
  }

  let body = {};
  try {
    body = await response.json();
  } catch (error) {
    if (response.status !== 204) {
      throw new Error('A API da Aurora respondeu em um formato inválido.', { cause: error });
    }
  }

  if (!response.ok) {
    const errors = {
      authentication_required: 'Entre na sua conta Google para continuar.',
      google_not_configured: 'O login Google ainda não foi configurado no servidor.',
      state_conflict: 'Os dados da conta mudaram em outro dispositivo. Atualize antes de sincronizar.',
      state_already_initialized: 'Esta conta já tem dados; use a opção de carregar ou atualizar com cuidado.',
      legal_name_immutable: 'O nome legal já salvo nesta conta não pode ser alterado.',
      calendar_not_connected: 'Conecte novamente a conta Google para autorizar o calendário.',
      calendar_sync_failed: 'Não foi possível sincronizar o Google Calendar agora.',
    };
    throw new Error(errors[body.code] || `A API da Aurora retornou erro (${response.status}).`);
  }
  return { body, response };
}

export async function getAccountOptions() {
  return (await request('/api/auth/options')).body;
}

export async function getCurrentAccount() {
  return (await request('/api/auth/me')).body.user;
}

export async function logoutAccount() {
  return request('/api/auth/logout', { method: 'POST' });
}

export async function getAccountState() {
  const { body, response } = await request('/api/state');
  return {
    ...body,
    revision: Number(response.headers.get('etag')?.replaceAll('"', '') ?? body.revision),
  };
}

export async function importAccountState(slices) {
  const { body } = await request('/api/state/import', {
    method: 'POST',
    body: JSON.stringify({ app: 'aurora', version: 1, slices }),
  });
  return body;
}

export async function replaceAccountState(slices, revision) {
  const { body } = await request('/api/state', {
    method: 'PUT',
    headers: { 'if-match': `"${revision}"` },
    body: JSON.stringify({ app: 'aurora', version: 1, slices }),
  });
  return body;
}

export async function getCalendarStatus() {
  return (await request('/api/calendar')).body;
}

export async function syncCalendar() {
  return (await request('/api/calendar/sync', { method: 'POST' })).body;
}
