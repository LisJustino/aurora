const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { existsSync } = require('node:fs');
const { createServer } = require('node:net');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const VITE = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
let BASE;
let server;
const AUTH_URL = 'https://cltymialatksylhzsitz.supabase.co';
const AUTH_KEY = 'aurora-e2e-public-key';

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function findAvailablePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        if (!address || typeof address === 'string') {
          reject(new Error('Não foi possível determinar uma porta local disponível.'));
          return;
        }
        resolve(address.port);
      });
    });
  });
}

async function waitForServer() {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error('O Vite encerrou antes de iniciar o teste de autenticação.');
    try {
      const response = await fetch(BASE);
      if (response.ok) return;
    } catch {}
    await delay(250);
  }
  throw new Error('Tempo esgotado aguardando o Vite no teste de autenticação.');
}

function jsonResponse(route, status, body, origin) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': origin,
      'access-control-allow-headers': 'apikey,authorization,content-type,x-client-info',
      'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
    },
    body: JSON.stringify(body),
  });
}

async function main() {
  if (!existsSync(VITE)) throw new Error('Vite não está instalado. Execute npm ci antes dos testes E2E.');
  const port = await findAvailablePort();
  BASE = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [
    VITE,
    '--host',
    '127.0.0.1',
    '--port',
    String(port),
    '--strictPort',
  ], {
    cwd: ROOT,
    env: {
      ...process.env,
      CI: '1',
      VITE_SUPABASE_LOCAL_URL: AUTH_URL,
      VITE_SUPABASE_LOCAL_ANON_KEY: AUTH_KEY,
    },
    stdio: 'ignore',
  });
  await waitForServer();

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const supabaseSdkRequests = [];
  const mainModuleRequests = [];
  page.on('request', (request) => {
    if (request.url().includes('@supabase_supabase-js')) supabaseSdkRequests.push(request.url());
    if (new URL(request.url()).pathname.endsWith('/src/js/main.js')) mainModuleRequests.push(request.url());
  });
  const errors = [];
  const externalRequests = [];
  const unexpectedAuthRequests = [];
  let user = null;
  let password = '';
  let recoveryRequests = 0;
  let signupRequests = 0;
  const loginPasswords = [];
  let delayNextLogin = false;
  let failNextUserLookup = false;
  let rejectNextUserLookup = false;
  let logoutRequests = 0;
  let expectedAuthErrorResponses = 0;
  let expectedAuthUnauthorizedResponses = 0;
  let expectedAuthServerErrors = 0;
  let pkceRequests = 0;
  let simulateRelational = false;
  let financeValuesHidden = false;
  let manyTasks = false;
  let manyTransactions = false;
  let homeFixtures = false;
  let emptyHomeTasks = false;
  let homeOnboardingComplete = false;
  let dismissedHomeFirstSteps = false;
  let habitFixtures = false;
  const assertAccountCardDoesNotScrollInternally = async (label) => {
    const dimensions = await page.locator('.account-card').evaluate((card) => ({
      overflowY: getComputedStyle(card).overflowY,
      scrollHeight: card.scrollHeight,
      clientHeight: card.clientHeight,
    }));
    assert.equal(dimensions.overflowY, 'visible', `${label}: o cartão não deve criar uma área de rolagem própria`);
    assert.ok(
      dimensions.scrollHeight <= dimensions.clientHeight + 1,
      `${label}: o conteúdo do cartão deve expandir sem rolagem interna`,
    );
  };
  const assertAuthLayout = async (label) => {
    const layout = await page.locator('.account-gate').evaluate((gate) => {
      const intro = gate.querySelector('.account-intro');
      const card = gate.querySelector('.account-card');
      return {
        isMobile: matchMedia('(max-width: 760px)').matches,
        minHeight: getComputedStyle(gate).minHeight,
        introDisplay: getComputedStyle(intro).display,
        introBottom: intro.getBoundingClientRect().bottom,
        introTop: intro.getBoundingClientRect().top,
        introRight: intro.getBoundingClientRect().right,
        introWidth: intro.getBoundingClientRect().width,
        cardTop: card.getBoundingClientRect().top,
        cardLeft: card.getBoundingClientRect().left,
        cardWidth: card.getBoundingClientRect().width,
      };
    });
    assert.equal(layout.minHeight, '0px', `${label}: a tela não deve reservar um viewport vazio`);
    if (layout.isMobile) {
      assert.equal(layout.introDisplay, 'none', `${label}: no celular não há cartão de céu colorido acima do formulário`);
    } else {
      assert.equal(layout.introDisplay, 'grid', `${label}: no desktop a autenticação mantém o painel editorial do Aurora`);
      assert.ok(layout.introWidth > 0, `${label}: o painel editorial deve ocupar a coluna da esquerda`);
      assert.ok(layout.cardLeft > layout.introRight, `${label}: o formulário fica à direita do painel editorial`);
      assert.ok(layout.cardWidth <= 480, `${label}: o formulário deve manter largura de leitura confortável`);
    }
  };
  const assertAuthHeaderSpacing = async (label) => {
    const gap = await page.locator('.account-gate').evaluate((gate) => {
      const header = document.querySelector('.account-site-header');
      return header
        ? gate.getBoundingClientRect().top - header.getBoundingClientRect().bottom
        : null;
    });
    assert.ok(gap !== null && gap >= 24, `${label}: deve haver espaço entre o cabeçalho e o conteúdo`);
  };
  const assertNoHorizontalOverflow = async (label) => {
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const dimensions = await page.evaluate(() => ({
      viewport: innerWidth,
      document: document.documentElement.scrollWidth,
      overflowing: [...document.querySelectorAll('body *')]
        .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
        .slice(0, 8)
        .map((element) => ({
          tag: element.tagName,
          className: typeof element.className === 'string' ? element.className : '',
          right: Math.round(element.getBoundingClientRect().right),
          width: Math.round(element.getBoundingClientRect().width),
        })),
    }));
    assert.ok(
      dimensions.document <= dimensions.viewport,
      `${label}: ${JSON.stringify(dimensions)}`,
    );
  };
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (/status of 429 \(Too Many Requests\)/i.test(message.text())) return;
    if (/status of 400 \(Bad Request\)/i.test(message.text()) && expectedAuthErrorResponses > 0) {
      expectedAuthErrorResponses -= 1;
      return;
    }
    if (/status of 401 \(Unauthorized\)/i.test(message.text()) && expectedAuthUnauthorizedResponses > 0) {
      expectedAuthUnauthorizedResponses -= 1;
      return;
    }
    if (/status of 503 \(Service Unavailable\)/i.test(message.text()) && expectedAuthServerErrors > 0) {
      expectedAuthServerErrors -= 1;
      return;
    }
    errors.push(message.text());
  });
  await page.route('**/*', async (route) => {
    const request = route.request();
    const requestUrl = new URL(request.url());
    if (requestUrl.origin === BASE) return route.continue();
    if (requestUrl.origin !== AUTH_URL) {
      externalRequests.push(request.url());
      return route.abort();
    }

    const corsOrigin = BASE;
    if (request.method() === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': corsOrigin,
          'access-control-allow-headers': request.headers()['access-control-request-headers'] || '*',
          'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
        },
      });
    }

    const endpoint = `${request.method()} ${requestUrl.pathname}`;
    const relationalTableRows = (table) => {
      if ((homeFixtures || habitFixtures) && table === 'user_settings') {
        const preferences = {
          ...(homeOnboardingComplete ? { onboardingComplete: true, introSeen: true } : {}),
          ...(dismissedHomeFirstSteps ? { firstStepsDismissed: true } : {}),
        };
        return [{ enabled_areas: { habits: true }, preferences }];
      }
      if (homeFixtures && table === 'tasks') {
        if (emptyHomeTasks) return [];
        const now = new Date();
        const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        return [{
          id: '00000000-0000-4000-8000-000000000201', title: 'Tarefa concluída',
          is_completed: true, due_date: day, completed_at: now.toISOString(),
          priority: 'normal', sort_order: 1, focus_seconds: 0,
        }];
      }
      if (habitFixtures && table === 'habits') {
        return [{
          id: '00000000-0000-4000-8000-000000000202', name: 'Hábito teste',
          scheduled_days: [0, 1, 2, 3, 4, 5, 6], status: 'active',
        }];
      }
      if (manyTransactions && table === 'user_settings') {
        return [{
          enabled_areas: { finances: true },
          preferences: { financeValuesHidden },
        }];
      }
      if (manyTransactions && table === 'finance_accounts') {
        return [{
          id: '00000000-0000-4000-8000-000000000101', name: 'Conta teste',
          account_type: 'checking', initial_cents: 0, bank: null,
          limit_cents: null, closing_day: null, due_day: null,
        }];
      }
      if (manyTransactions && table === 'finance_transactions') {
        const now = new Date();
        const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
        return Array.from({ length: 23 }, (_, index) => ({
          id: `00000000-0000-4000-8001-${String(index + 1).padStart(12, '0')}`,
          transaction_type: 'out',
          account_id: '00000000-0000-4000-8000-000000000101',
          amount_cents: 100,
          transaction_date: day,
          is_paid: true,
          description: `Lançamento teste ${String(index + 1).padStart(2, '0')}`,
        }));
      }
      if (manyTasks && table === 'tasks') {
        return Array.from({ length: 23 }, (_, index) => ({
          id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
          title: `Tarefa de teste ${String(index + 1).padStart(2, '0')}`,
          is_completed: false,
          due_date: '2026-01-01',
          priority: 'normal',
          sort_order: index,
          focus_seconds: 0,
          task_created_at: '2026-01-01T12:00:00.000Z',
        }));
      }
      return [];
    };
    const RELATIONAL_TABLES = [
      'profiles', 'user_settings', 'task_lists', 'tags', 'tasks', 'subtasks',
      'task_tag_assignments', 'weekly_reflections', 'daily_checkins', 'habits',
      'habit_logs', 'water_logs', 'gym_templates', 'gym_template_exercises',
      'gym_logs', 'finance_accounts', 'finance_recurrences', 'finance_transactions',
      'finance_budgets', 'finance_goals', 'cycle_periods', 'cycle_days',
      'weight_logs', 'trash_records',
    ];
    if (endpoint === 'POST /rest/v1/rpc/load_relational_account') {
      const snapshot = Object.fromEntries(RELATIONAL_TABLES.map((table) => [
        table,
        simulateRelational ? relationalTableRows(table) : [],
      ]));
      return jsonResponse(route, 200, snapshot, corsOrigin);
    }
    if (endpoint === 'POST /functions/v1/google-calendar') {
      return jsonResponse(route, 200, { connections: [], events: [] }, corsOrigin);
    }
    if (simulateRelational && request.method() === 'GET' && requestUrl.pathname.startsWith('/rest/v1/')) {
      const table = requestUrl.pathname.slice('/rest/v1/'.length);
      return jsonResponse(route, 200, relationalTableRows(table), corsOrigin);
    }
    if (endpoint === 'POST /rest/v1/rpc/apply_relational_changes') {
      const { p_changes: changes } = request.postDataJSON();
      if (!Array.isArray(changes)) {
        unexpectedAuthRequests.push(endpoint);
        return jsonResponse(route, 400, { message: 'Missing relational changes' }, corsOrigin);
      }
      const settingsRow = changes.find(({ table }) => table === 'user_settings')?.rows?.[0];
      if (typeof settingsRow?.preferences?.financeValuesHidden === 'boolean') {
        financeValuesHidden = settingsRow.preferences.financeValuesHidden;
      }
      const savedAt = new Date().toISOString();
      return jsonResponse(route, 200, changes.map(({ table, rows }) => ({
        table,
        rows: rows.map((row) => ({ ...row, updated_at: savedAt })),
      })), corsOrigin);
    }
    if (endpoint === 'POST /auth/v1/signup') {
      signupRequests += 1;
      const body = request.postDataJSON();
      if (user && body.email.toLowerCase() === user.email.toLowerCase()) {
        return jsonResponse(route, 200, {
          user: {
            id: user.id,
            email: body.email,
            identities: [],
          },
          session: null,
        }, corsOrigin);
      }
      user = {
        id: '00000000-0000-4000-8000-000000000001',
        aud: 'authenticated',
        role: 'authenticated',
        email: body.email,
        email_confirmed_at: null,
        app_metadata: { provider: 'email', providers: ['email'] },
        user_metadata: body.data,
        identities: [{ identity_id: 'e2e-email-identity', provider: 'email' }],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      password = body.password;
      const session = {
        access_token: 'e2e-access-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        refresh_token: 'e2e-refresh-token',
        user,
      };
      return jsonResponse(route, 200, { ...session, user }, corsOrigin);
    }
    if (endpoint === 'POST /auth/v1/token') {
      const body = request.postDataJSON();
      if (requestUrl.searchParams.get('grant_type') === 'pkce') {
        pkceRequests += 1;
        assert.equal(body.auth_code, 'callback-test');
        assert.equal(body.code_verifier, 'verifier-test');
        await delay(350);
      } else if (requestUrl.searchParams.get('grant_type') === 'password') {
        loginPasswords.push(body.password);
        if (!user || body.email !== user.email || body.password !== password) {
          expectedAuthErrorResponses += 1;
          return jsonResponse(route, 400, { code: 'invalid_credentials', msg: 'Invalid login credentials' }, corsOrigin);
        }
        if (delayNextLogin) {
          delayNextLogin = false;
          await delay(350);
        }
      } else if (requestUrl.searchParams.get('grant_type') !== 'refresh_token') {
        unexpectedAuthRequests.push(endpoint);
        return jsonResponse(route, 400, { code: 'unsupported_grant_type', msg: 'Unsupported grant type' }, corsOrigin);
      }
      const session = {
        access_token: 'e2e-access-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        refresh_token: 'e2e-refresh-token',
        user,
      };
      return jsonResponse(route, 200, session, corsOrigin);
    }
    if (endpoint === 'GET /auth/v1/user') {
      if (failNextUserLookup) {
        failNextUserLookup = false;
        expectedAuthServerErrors += 1;
        return jsonResponse(route, 503, { code: 'service_unavailable', msg: 'Temporarily unavailable' }, corsOrigin);
      }
      if (rejectNextUserLookup) {
        rejectNextUserLookup = false;
        expectedAuthUnauthorizedResponses += 1;
        return jsonResponse(route, 401, { code: 'session_not_found', msg: 'Session is no longer valid' }, corsOrigin);
      }
      return jsonResponse(route, 200, user || {}, corsOrigin);
    }
    if (endpoint === 'PUT /auth/v1/user') {
      const body = request.postDataJSON();
      if (body.password) password = body.password;
      if (body.data) user.user_metadata = { ...user.user_metadata, ...body.data };
      user.updated_at = new Date().toISOString();
      return jsonResponse(route, 200, user, corsOrigin);
    }
    if (endpoint === 'POST /auth/v1/recover') {
      recoveryRequests += 1;
      if (recoveryRequests === 1) return jsonResponse(route, 200, {}, corsOrigin);
      return jsonResponse(route, 429, {
        code: 'over_email_send_rate_limit',
        msg: 'Email rate limit exceeded',
      }, corsOrigin);
    }
    if (endpoint === 'POST /rest/v1/rpc/record_legal_consent_event') {
      return jsonResponse(route, 200, { ok: true }, corsOrigin);
    }
    if (endpoint === 'POST /auth/v1/logout') {
      logoutRequests += 1;
      return jsonResponse(route, 204, {}, corsOrigin);
    }

    unexpectedAuthRequests.push(endpoint);
    return jsonResponse(route, 404, { code: 'not_found', msg: 'Unexpected test request' }, corsOrigin);
  });

  try {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');
    assert.equal(supabaseSdkRequests.length, 0, 'landing sem sessão não deve baixar o SDK Supabase');
    const mainRequestsBeforeDirectLogin = mainModuleRequests.length;
    await page.goto(`${BASE}/entrar`);
    await page.getByRole('heading', { name: 'Entrar na sua conta' }).waitFor();
    await assertAuthLayout('login direto');
    assert.equal(
      mainModuleRequests.length,
      mainRequestsBeforeDirectLogin,
      'a tela de login deve aparecer sem carregar o módulo completo do aplicativo',
    );
    await page.goto(BASE);
    await page.locator('.public-topbar [data-public-action="login"]').click();
    await page.getByRole('heading', { name: 'Entrar na sua conta' }).waitFor();
    await assertAuthLayout('login pela landing');
    assert.equal(
      mainModuleRequests.length,
      mainRequestsBeforeDirectLogin,
      'o link de login da landing também deve abrir sem carregar o módulo completo do aplicativo',
    );
    await page.goto(BASE);
    await page.evaluate(() => {
      sessionStorage.setItem('sb-cltymialatksylhzsitz-auth-token-code-verifier', JSON.stringify('verifier-test'));
    });
    user = {
      id: '00000000-0000-4000-8000-000000000002',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'google@example.test',
      app_metadata: { provider: 'google', providers: ['google'] },
      user_metadata: { name: 'Pessoa de teste' },
      identities: [{ identity_id: 'e2e-google-identity', provider: 'google' }],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await page.goto(`${BASE}/?code=callback-test`);
    await page.locator('.app-skeleton[role="status"]').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.public-site').count(), 0, 'callback Google não deve renderizar a landing');
    await page.getByRole('heading', { name: 'Complete seu perfil' }).waitFor();
    assert.ok(supabaseSdkRequests.length > 0, 'callback de autenticação deve carregar o SDK Supabase');
    assert.equal(pkceRequests, 1, 'callback deve trocar o código PKCE exatamente uma vez');
    assert.equal(await page.locator('.public-site').count(), 0);
    assert.equal(new URL(page.url()).searchParams.has('code'), false);
    user.user_metadata = {
      name: 'Pessoa de teste',
      preferred_name: 'Pessoa',
      age: 36,
      birthday_month: 1,
      birthday_day: 1,
      birthday_reference_date: '2026-01-01',
      terms_accepted_at: '2026-01-01T00:00:00.000Z',
      terms_version: '2.1',
      privacy_policy_version: '2.5',
    };
    simulateRelational = true;
    for (const destination of ['/financas', '/inicio', '/planejar', '/habitos']) {
      manyTasks = destination === '/planejar';
      manyTransactions = destination === '/financas';
      homeFixtures = destination === '/inicio';
      habitFixtures = destination === '/habitos';
      await page.evaluate((returnTo) => {
        sessionStorage.removeItem('sb-cltymialatksylhzsitz-auth-token');
        sessionStorage.setItem('sb-cltymialatksylhzsitz-auth-token-code-verifier', JSON.stringify('verifier-test'));
        if (returnTo !== '/inicio') sessionStorage.setItem('aurora:return-to', returnTo);
        else sessionStorage.removeItem('aurora:return-to');
      }, destination);
      await page.goto(`${BASE}/?code=callback-test`);
      await page.locator('.app-skeleton[role="status"]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('.public-site').count(), 0, 'a landing não deve aparecer durante a troca de código');
      await page.waitForURL(`**${destination}`);
      await page.locator('.main').waitFor({ state: 'visible' });
      assert.equal(await page.locator('.public-site').count(), 0);
      if (destination === '/inicio') {
        await page.locator('.main[data-route="inicio"] > .home-head h1').waitFor();
        const onboarding = page.locator('#dlg[data-dialog-type="onboard"]');
        await onboarding.waitFor({ state: 'visible' });
        assert.ok(await onboarding.getByRole('heading', { name: 'O que você quer acompanhar?' }).count(),
          'primeiro acesso pergunta o que acompanhar, como no cadastro');
        for (const area of ['Hábitos', 'Finanças', 'Ciclo']) {
          assert.ok(await onboarding.getByText(area, { exact: true }).count() > 0, `primeiro acesso oferece ${area}`);
        }
        assert.equal(await onboarding.locator('.steps').getAttribute('aria-label'), 'Passo 1 de 2');
        for (const width of [320, 390, 1280]) {
          await page.setViewportSize({ width, height: 850 });
          const layout = await onboarding.evaluate((dialog) => ({
            documentWidth: document.documentElement.scrollWidth,
            viewportWidth: innerWidth,
            right: dialog.getBoundingClientRect().right,
          }));
          assert.ok(layout.documentWidth <= layout.viewportWidth, `primeiro acesso sem overflow em ${width}px`);
          assert.ok(layout.right <= layout.viewportWidth, `diálogo cabe em ${width}px`);
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await onboarding.locator('[data-action="ob-next"]').click();
        assert.ok(await onboarding.getByRole('heading', { name: 'Escolha a cor do seu Aurora' }).count());
        await onboarding.locator('[data-action="ob-finish"]').click();
        await onboarding.waitFor({ state: 'detached' });
        await page.waitForFunction(() => !document.querySelector('.sync-status'));
        if (await page.locator('#dlg[data-dialog-type="release-notes"]').count()) {
          await page.locator('#dlg [data-action="dlg-close"]').first().click();
        }
        // No celular o menu do avatar fica no cabeçalho do Início; no computador, na barra do topo.
        const accountMenu = page.locator('.header-account-control').filter({ visible: true });
        // No celular o menu abre como folha que sobe de baixo, igual às outras janelas.
        await accountMenu.locator('.header-account-trigger').click();
        const accountSheet = page.locator('#dlg[data-dialog-type="app-menu"]');
        await accountSheet.locator('.app-menu-list a[href="/ajustes"]').waitFor({ state: 'visible' });
        const signout = accountSheet.locator('.app-menu-list [data-account-signout]');
        await signout.waitFor({ state: 'visible' });
        const profileMenuAlignment = await accountSheet.locator('.app-menu-list').evaluate((menu) => {
          const menuBounds = menu.getBoundingClientRect();
          const signoutBounds = menu.querySelector('[data-account-signout]').getBoundingClientRect();
          return {
            signoutLeft: signoutBounds.left,
            signoutRight: signoutBounds.right,
            menuLeft: menuBounds.left,
            menuRight: menuBounds.right,
          };
        });
        assert.ok(profileMenuAlignment.signoutLeft >= profileMenuAlignment.menuLeft
          && profileMenuAlignment.signoutRight <= profileMenuAlignment.menuRight,
        'botão Sair da conta deve ficar alinhado dentro do menu');
        await page.keyboard.press('Escape');
        await page.locator('#dlg').waitFor({ state: 'detached' });
        await accountMenu.locator('.header-account-trigger').click();
        await accountSheet.locator('.app-menu-list a[href="/ajustes"]').click();
        // Ajustes abre como lista no celular; a sessão da conta fica em "Perfil e conta".
        await page.locator('.settings-link[data-settings-tab="profile"]').click();
        await page.locator('.account-session-card .account-session-email').waitFor({ state: 'visible' });
        await page.locator('.nav a[href="/inicio"]').click();
        await page.locator('.main[data-route="inicio"]').waitFor({ state: 'visible' });
        // Tocar de novo em Início, já estando nele, desenha a tela outra vez.
        const renderHomeAgain = async () => {
          await page.locator('.nav a[href="/inicio"]').first().evaluate((link) => link.click());
          await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        };
        const firstSteps = page.locator('.home-first-steps');
        assert.equal(await firstSteps.count(), 0,
          'cartão de primeiro acesso não aparece quando já existem tarefas');
        await renderHomeAgain();
        assert.equal(await firstSteps.count(), 0,
          'cartão continua oculto após renderização quando já existem tarefas');

        emptyHomeTasks = true;
        homeOnboardingComplete = true;
        await page.reload();
        await firstSteps.waitFor({ state: 'visible' });
        // Desde 10/12: conta criada (já feita), meta de água e primeira tarefa, com o sol mostrando o progresso.
        const firstStepItems = firstSteps.locator('.home-first-steps-list li');
        const firstStepTexts = (await firstStepItems.allInnerTexts()).map((text) => text.replace(/\s+/g, ' '));
        assert.equal(firstStepTexts.length, 3);
        assert.match(firstStepTexts[0], /Criar sua conta/);
        assert.match(firstStepTexts[1], /Definir sua meta de água/);
        assert.match(firstStepTexts[2], /Criar sua primeira tarefa/);
        assert.match(await firstStepItems.nth(0).getAttribute('class'), /is-complete/);
        assert.equal(await firstSteps.locator('.home-first-steps-sun').getAttribute('aria-label'),
          'Primeiros passos: 1 de 3 feitos.');
        assert.equal(await firstSteps.locator('button[data-action="first-steps-water"]').count(), 1);
        assert.equal(await firstSteps.locator('button[data-action="capture-open"]').count(), 1);
        await firstSteps.locator('button[data-action="capture-open"]').evaluate((element) => element.click());
        await page.locator('#dlg[data-dialog-type="capture"]').waitFor({ state: 'visible' });
        await page.locator('#capture-input').fill('tarefa: Minha primeira tarefa');
        await page.locator('#dlg .capture-submit').click();
        // A folha do "+" fica aberta para anotar mais; mostra o que entrou e fecha no Esc.
        await page.locator('#dlg .capture-added li').first().waitFor({ state: 'visible' });
        await page.keyboard.press('Escape');
        await page.locator('#dlg[data-dialog-type="capture"]').waitFor({ state: 'hidden' });
        await page.waitForFunction(() => document.querySelector('.home-first-steps .home-first-steps-sun')
          ?.getAttribute('aria-label') === 'Primeiros passos: 2 de 3 feitos.');
        assert.match(await firstStepItems.nth(0).getAttribute('class'), /is-complete/);
        assert.doesNotMatch(await firstStepItems.nth(1).getAttribute('class') || '', /is-complete/);
        assert.match(await firstStepItems.nth(2).getAttribute('class'), /is-complete/);
        await renderHomeAgain();
        assert.equal(await firstSteps.isVisible(), true,
          'cartão de primeiro acesso permanece visível após renderização');
        await renderHomeAgain();
        assert.equal(await firstSteps.locator('.home-first-steps-list li').count(), 3,
          'cartão mantém as três etapas após renderização');
        for (const width of [375, 1280]) {
          await page.setViewportSize({ width, height: 850 });
          for (const [theme, highContrast] of [['light', false], ['dark', false], ['light', true], ['dark', true]]) {
            const result = await page.evaluate(async ([selectedTheme, selectedContrast]) => {
              document.documentElement.dataset.theme = selectedTheme;
              if (selectedContrast) document.documentElement.dataset.contrast = 'high';
              else delete document.documentElement.dataset.contrast;
              await new Promise((resolve) => setTimeout(resolve, 300));
              const hero = document.querySelector('.main[data-route="inicio"] > .home-head');
              const title = hero.querySelector('h1');
              const onboarding = document.querySelector('.home-first-steps');
              const onboardingText = onboarding.querySelector('.home-first-steps-action small');
              const onboardingAction = onboardingText.closest('.home-first-steps-action');
              const canvas = document.createElement('canvas');
              const context = canvas.getContext('2d', { willReadFrequently: true });
              const color = (value) => {
                context.clearRect(0, 0, 1, 1);
                context.fillStyle = value;
                context.fillRect(0, 0, 1, 1);
                return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
              };
              const luminance = (rgb) => rgb.map((value) => {
                const channel = value / 255;
                return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
              }).reduce((sum, channel, index) => sum + channel * [.2126, .7152, .0722][index], 0);
              const foreground = luminance(color(getComputedStyle(title).color));
              const heroBg = getComputedStyle(hero).backgroundColor;
              const background = luminance(color(
                heroBg === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.body).backgroundColor : heroBg,
              ));
              const stepForeground = luminance(color(getComputedStyle(onboardingText).color));
              const stepBackground = luminance(color(getComputedStyle(onboardingAction).backgroundColor));
              const cardBackground = luminance(color(getComputedStyle(onboarding).backgroundColor));
              const headingForeground = luminance(color(getComputedStyle(onboarding.querySelector('h2')).color));
              return {
                documentWidth: document.documentElement.scrollWidth,
                viewportWidth: innerWidth,
                titleWidth: title.getBoundingClientRect().width,
                contrast: (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05),
                stepContrast: (Math.max(stepForeground, stepBackground) + .05) / (Math.min(stepForeground, stepBackground) + .05),
                headingContrast: (Math.max(headingForeground, cardBackground) + .05) / (Math.min(headingForeground, cardBackground) + .05),
                stepForegroundColor: getComputedStyle(onboardingText).color,
                stepBackgroundColor: getComputedStyle(onboardingAction).backgroundColor,
              };
            }, [theme, highContrast]);
            assert.ok(result.documentWidth <= result.viewportWidth, `Início ${width}px/${theme}: sem overflow`);
            assert.ok(result.titleWidth > 0, `Início ${width}px/${theme}: saudação visível`);
            assert.ok(result.contrast >= 4.5, `Início ${width}px/${theme}: contraste ${result.contrast.toFixed(2)}`);
            assert.ok(result.stepContrast >= 4.5,
              `Primeiros passos ${width}px/${theme}/${highContrast ? 'alto contraste' : 'padrão'}: contraste ${result.stepContrast.toFixed(2)} (${result.stepForegroundColor} em ${result.stepBackgroundColor})`);
            assert.ok(result.headingContrast >= 4.5,
              `Título dos primeiros passos ${width}px/${theme}/${highContrast ? 'alto contraste' : 'padrão'}: contraste ${result.headingContrast.toFixed(2)}`);
          }
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await firstSteps.locator('.home-first-steps-dismiss').evaluate((element) => element.click());
        const confirmation = page.locator('#dlg[data-dialog-type="confirmation"]');
        await confirmation.waitFor({ state: 'visible' });
        assert.match(await confirmation.innerText(), /Ele não aparecerá novamente/);
        await confirmation.locator('[data-action="confirmation-cancel"]').click();
        await confirmation.waitFor({ state: 'detached' });
        assert.equal(await firstSteps.isVisible(), true, 'cancelar a confirmação mantém o cartão');
        await firstSteps.locator('.home-first-steps-dismiss').evaluate((element) => element.click());
        await confirmation.waitFor({ state: 'visible' });
        await confirmation.locator('[data-action="confirmation-accept"]').click();
        await firstSteps.waitFor({ state: 'detached' });
        dismissedHomeFirstSteps = true;
        await page.reload();
        assert.equal(await page.locator('.home-first-steps').count(), 0,
          'cartão dispensado permanece oculto após recarregar');
      } else if (destination === '/planejar') {
        const results = page.locator('#task-results');
        await results.waitFor({ state: 'visible' });
        assert.equal(await results.locator('.task').count(), 10);
        assert.match(await results.innerText(), /Mostrando 10 de 23 tarefas/);
        await results.getByRole('button', { name: 'Mostrar mais tarefas' }).evaluate((element) => element.click());
        assert.equal(await results.locator('.task').count(), 20);
        await results.getByRole('button', { name: 'Mostrar mais tarefas' }).evaluate((element) => element.click());
        assert.equal(await results.locator('.task').count(), 23);
        assert.equal(await results.getByRole('button', { name: 'Mostrar mais tarefas' }).count(), 0);
        await page.locator('#q').evaluate((input) => {
          input.value = 'teste 01';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        assert.equal(await results.locator('.task').count(), 1);
        await page.locator('#q').evaluate((input) => {
          input.value = '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        assert.equal(await results.locator('.task').count(), 10,
          'Alterar a busca deve reiniciar a paginação');
      } else if (destination === '/financas') {
        // Desde 11/12 o olho de Finanças fica no topo do Mês ("Esconder valores" / "Mostrar valores").
        const visibilityButton = page.locator('[data-action="finance-values-toggle"]');
        assert.equal(await visibilityButton.getAttribute('aria-label'), 'Esconder valores');
        const waitForSettingsSave = async () => {
          const response = await page.waitForResponse((candidate) => (
            candidate.url().includes('/rest/v1/rpc/apply_relational_changes')
            && candidate.request().method() === 'POST'
          ));
          assert.ok(response.ok(), `A preferência financeira não foi salva: HTTP ${response.status()}`);
        };
        const hiddenSave = waitForSettingsSave();
        await visibilityButton.evaluate((button) => button.click());
        await hiddenSave;
        assert.equal(await visibilityButton.getAttribute('aria-label'), 'Mostrar valores');
        await page.addInitScript(() => {
          window.__financeValueFlash = [];
          const attach = () => {
            if (!document.documentElement) return;
            const observer = new MutationObserver(() => {
              const amounts = [...document.querySelectorAll('.main[data-route="financas"] .money')];
              const visible = amounts.filter((amount) => /\d/.test(amount.textContent || ''));
              if (visible.length) window.__financeValueFlash.push(visible.map((amount) => amount.textContent));
            });
            observer.observe(document.documentElement, {
              childList: true,
              subtree: true,
              characterData: true,
            });
          };
          if (document.documentElement) attach();
          else document.addEventListener('DOMContentLoaded', attach, { once: true });
        });
        await page.reload();
        await visibilityButton.waitFor({ state: 'visible' });
        assert.equal(await visibilityButton.getAttribute('aria-label'), 'Mostrar valores');
        assert.ok(await page.locator('.main[data-route="financas"] .money').evaluateAll((amounts) => (
          amounts.length > 0 && amounts.every((amount) => amount.textContent.includes('••••'))
        )), 'valores ficam ocultos após recarregar');
        assert.deepEqual(await page.evaluate(() => window.__financeValueFlash), [],
          'valores ocultos não aparecem durante a abertura de Finanças');
        const visibleSave = waitForSettingsSave();
        await visibilityButton.evaluate((button) => button.click());
        await visibleSave;
        await page.reload();
        await visibilityButton.waitFor({ state: 'visible' });
        assert.equal(await visibilityButton.getAttribute('aria-label'), 'Esconder valores');
        assert.ok(await page.locator('.main[data-route="financas"] .money').evaluateAll((amounts) => (
          amounts.some((amount) => /\d/.test(amount.textContent || ''))
        )), 'valores continuam visíveis após recarregar');

        await page.locator('[data-action="fin-tab"][data-t="lancamentos"]').evaluate((button) => button.click());
        const results = page.locator('#tx-results');
        assert.equal(await results.locator('.fr').count(), 10, await page.locator('.main').innerText());
        assert.match(await results.innerText(), /Mostrando 10 de 23 lançamentos/);
        assert.match(await results.locator('.gsum').innerText(), /23,00/,
          'O total diário deve incluir também os lançamentos ainda não exibidos');
        await results.getByRole('button', { name: 'Mostrar mais lançamentos' }).evaluate((button) => button.click());
        assert.equal(await results.locator('.fr').count(), 20);
        await results.getByRole('button', { name: 'Mostrar mais lançamentos' }).evaluate((button) => button.click());
        assert.equal(await results.locator('.fr').count(), 23);
        await page.locator('#fq').evaluate((input) => {
          input.value = 'teste 01';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        assert.equal(await results.locator('.fr').count(), 1);
        await page.locator('#fq').evaluate((input) => {
          input.value = '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        assert.equal(await results.locator('.fr').count(), 10);
      } else {
        const habit = page.locator('.habit-row').filter({ hasText: 'Hábito teste' });
        await habit.waitFor();
        if (await page.locator('#dlg[data-dialog-type="release-notes"]').count()) {
          await page.locator('#dlg [data-action="dlg-close"]').first().click();
          await page.locator('#dlg[data-dialog-type="release-notes"]').waitFor({ state: 'detached' });
        }
        // Desde 11/12, "Hoje" fica sem abas; o Histórico abre pelo botão no fim da tela.
        await page.locator('[data-action="habit-tab"][data-t="historico"]').first().click();
        const month = page.locator('.habit-month');
        await month.waitFor();
        const before = await month.locator('.mnav b').textContent();
        await month.locator('[data-action="habit-month"][data-n="-1"]').click();
        assert.notEqual(await month.locator('.mnav b').textContent(), before,
          'Histórico mensal deve mudar de mês');
        assert.equal(await page.locator('.habit-year').count(), 1, 'Calendário anual visível no Histórico');
      }
    }
    assert.equal(pkceRequests, 5);
    for (const storageName of ['sessionStorage', 'localStorage']) {
      await page.evaluate((target) => {
        const key = 'sb-cltymialatksylhzsitz-auth-token';
        const session = sessionStorage.getItem(key) || localStorage.getItem(key);
        if (!session) throw new Error('Sessão de teste ausente.');
        sessionStorage.removeItem(key);
        localStorage.removeItem(key);
        window[target].setItem(key, session);
      }, storageName);
      await page.goto(BASE);
      await page.waitForURL('**/inicio');
      await page.locator('.main').waitFor({ state: 'visible' });
    }
    await page.evaluate(() => sessionStorage.removeItem('sb-cltymialatksylhzsitz-auth-token'));
    await page.evaluate(() => localStorage.removeItem('sb-cltymialatksylhzsitz-auth-token'));
    simulateRelational = false;
    user = null;
    await page.goto(`${BASE}/?error=access_denied`);
    await page.getByRole('heading', { name: 'Entrar na sua conta' }).waitFor();
    assert.match(await page.locator('.account-form').innerText(), /Não foi possível concluir o link de acesso/);
    assert.equal(new URL(page.url()).searchParams.has('error'), false);
    await page.goto(BASE);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.locator('.public-topbar [data-public-action="login"]').click();
    await page.getByRole('heading', { name: 'Entrar na sua conta' }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/entrar', 'link de login deve abrir sua rota própria');
    assert.match(await page.title(), /Entrar na sua conta \| aurora\./);
    assert.equal(await page.locator('.account-form input[name="email"]').getAttribute('autocomplete'), 'email');
    assert.equal(await page.locator('.account-form input[name="password"]').getAttribute('autocomplete'), 'current-password');
    assert.equal(await page.locator('.account-site-header .public-brand-link').count(), 1, 'login iniciado pela landing deve manter a marca no header');
    assert.equal(await page.locator('.account-site-header .public-header-nav a').count(), 1, 'login deve exibir a navegação pública (Perguntas)');
    assert.equal(await page.locator('.account-auth-header-actions').count(), 1, 'login deve manter os controles de autenticação e aparência');
    assert.equal(await page.locator('.account-auth-header-actions [data-public-control="refresh"]').count(), 0, 'cabeçalho de autenticação deve manter os controles da landing');
    await assertAccountCardDoesNotScrollInternally('login em desktop');
    await assertAuthLayout('login em desktop');
    await assertAuthHeaderSpacing('login em desktop');
    await page.setViewportSize({ width: 390, height: 844 });
    await assertAuthLayout('login no celular');
    await assertAuthHeaderSpacing('login no celular');
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.locator('.account-auth-header-actions [data-account-mode="signup"]').click();
    await page.getByRole('heading', { name: 'O que você quer acompanhar?' }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/criar-conta', 'cadastro deve abrir sua rota própria');
    await assertAuthHeaderSpacing('cadastro em desktop');
    await page.goBack();
    await page.getByRole('heading', { name: 'Entrar na sua conta' }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/entrar', 'voltar no navegador retorna ao login');
    await page.goForward();
    await page.getByRole('heading', { name: 'O que você quer acompanhar?' }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/criar-conta', 'avançar no navegador retorna ao cadastro');
    await page.goto(`${BASE}/criar-conta?etapa=acesso`);
    await page.getByRole('heading', { name: 'Qual é o seu e-mail?' }).waitFor();
    assert.equal(await page.title(), 'Crie seu acesso | aurora.');
    assert.equal(await page.locator('.account-form input[name="email"]').getAttribute('autocomplete'), 'email');
    assert.equal(await page.locator('.account-form input[name="password"]').getAttribute('autocomplete'), 'new-password');
    await page.goto(`${BASE}/esqueci-senha`);
    await page.getByRole('heading', { name: 'Recuperar acesso' }).waitFor();
    assert.equal(await page.title(), 'Recuperar acesso | aurora.');
    await page.goto(`${BASE}/nova-senha`);
    await page.getByRole('heading', { name: 'Atualizar senha' }).waitFor();
    assert.equal(await page.title(), 'Atualizar senha | aurora.');
    await page.goto(`${BASE}/demonstracao`);
    await page.locator('.public-hero').waitFor();
    assert.equal(new URL(page.url()).pathname, '/', 'o endereço antigo da demonstração deve levar à landing');
    await page.goto(`${BASE}/planejar`);
    await page.getByRole('heading', { name: 'Entrar na sua conta' }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/entrar', 'rota protegida sem sessão deve redirecionar ao login');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('aurora:return-to')), '/planejar', 'rota pedida deve ser guardada para depois do login');
    await page.goto(BASE);

    await page.evaluate(async () => {
      await import('/src/css/pages/account-auth.css');
      const { requireAccount } = await import('/src/js/services/account-auth.js');
      window.startAuthFlow = (mode) => {
        window.authFlowDone = false;
        window.authFlowError = '';
        window.authFlowResult = null;
        window.authFlowPromise = requireAccount(document.querySelector('#app'), mode, {
          allowPublicReturn: true,
        }).then((result) => {
          window.authFlowResult = result;
          window.authFlowDone = true;
          return result;
        }).catch((error) => {
          window.authFlowError = error instanceof Error ? error.message : String(error);
          window.authFlowDone = true;
          return null;
        });
        return window.authFlowPromise;
      };
      window.startAuthFlow('signup');
    });

    await page.getByRole('heading', { name: 'O que você quer acompanhar?' }).waitFor();
    assert.equal(await page.locator('.account-site-header .public-brand-link').count(), 1, 'cadastro deve manter a marca no header');
    assert.equal(await page.locator('.account-progress-label').textContent(), 'Pergunta 1 de 6');
    await page.setViewportSize({ width: 1280, height: 720 });
    await assertAccountCardDoesNotScrollInternally('perfil do cadastro em desktop');
    await assertAuthLayout('perfil do cadastro em desktop');
    await page.setViewportSize({ width: 390, height: 844 });
    await assertAuthLayout('perfil do cadastro no celular');
    await page.getByText('Hábitos', { exact: true }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('heading', { name: 'Como podemos te chamar?' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Criar conta com Google' }).isVisible(), false,
      'o Google aparece só na primeira pergunta');
    await page.getByLabel('Nome', { exact: true }).fill('Pessoa de teste');
    const preferredName = page.getByLabel('Nome de preferência (opcional)', { exact: true });
    assert.equal(await preferredName.evaluate((input) => input.required), false, 'nome de preferência deve ser opcional');
    await preferredName.fill('');
    assert.equal(await page.locator('input[type="date"]').count(), 0, 'cadastro não solicita data de nascimento');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('heading', { name: 'Você tem pelo menos 16 anos?' }).waitFor();
    const ageConfirmation = page.getByLabel('Confirmo que tenho pelo menos 16 anos.');
    const profileContinue = page.getByRole('button', { name: 'Continuar' });
    assert.equal(await profileContinue.isDisabled(), true, 'o cadastro exige confirmação da idade mínima');
    await ageConfirmation.check();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('heading', { name: 'Qual é o seu e-mail?' }).waitFor();
    assert.equal(await page.title(), 'Crie seu acesso | aurora.');
    const signupPassword = page.getByLabel('Senha', { exact: true });
    assert.equal(await signupPassword.getAttribute('minlength'), '12');
    assert.equal(await signupPassword.getAttribute('maxlength'), '72');
    assert.equal(await page.locator('.account-password-strength, .account-password-checklist').count(), 0,
      'senha nova não exige composição de caracteres');
    assert.equal(await page.locator('.account-auth-header-actions').count(), 1, 'etapa de acesso deve manter os controles de aparência');
    await page.setViewportSize({ width: 1280, height: 720 });
    await assertAccountCardDoesNotScrollInternally('cadastro em desktop');
    await assertAuthLayout('cadastro em desktop');
    await page.setViewportSize({ width: 390, height: 844 });
    await assertAuthLayout('cadastro no celular');
    await page.setViewportSize({ width: 320, height: 780 });
    await assertNoHorizontalOverflow('a etapa de acesso deve caber em 320 px');
    await page.setViewportSize({ width: 390, height: 844 });
    const email = page.getByLabel('E-mail', { exact: true });
    const signupButton = page.locator('.account-form button[type="submit"]');
    await email.fill('pessoa@example.com');
    await signupButton.click();
    await page.getByRole('heading', { name: 'Crie uma senha' }).waitFor();
    await signupPassword.fill('longpass');
    await page.getByLabel('Confirmar senha', { exact: true }).fill('longpass');
    assert.equal(await signupButton.isDisabled(), true, 'senha abaixo de 12 caracteres deve ser bloqueada');
    await signupPassword.fill('longpassword');
    await page.getByLabel('Confirmar senha', { exact: true }).fill('longpassword');
    assert.equal(await signupButton.isEnabled(), true,
      'senha de 12 caracteres sem maiúscula, dígito ou símbolo pode ser usada');
    await signupButton.click();
    await page.getByRole('heading', { name: 'Últimos detalhes' }).waitFor();
    assert.equal(await signupButton.textContent(), 'Criar conta');
    await page.locator('.account-form input[name="termsAccepted"]').check();
    assert.equal(await page.getByLabel('Confirmar e-mail', { exact: true }).count(), 0,
      'cadastro solicita o endereço de e-mail apenas uma vez');
    await signupButton.click();
    await page.waitForFunction(() => window.authFlowDone);
    assert.equal(await page.evaluate(() => window.authFlowError), '');
    assert.equal(await page.evaluate(() => window.authFlowResult?.user.email), 'pessoa@example.com');
    assert.equal(user.user_metadata.preferred_name, 'Pessoa', 'nome de preferência vazio deve usar o primeiro nome como padrão');
    assert.equal(signupRequests, 1, 'cadastro válido deve chamar o provedor uma vez');
    assert.deepEqual(await page.evaluate(() => window.authFlowResult?.signupTracking), ['habits'],
      'o que a pessoa quer acompanhar segue para a conta');

    await page.evaluate(async () => {
      await window.authFlowResult.client.auth.signOut({ scope: 'local' });
      window.startAuthFlow('signup');
    });
    await page.getByRole('heading', { name: 'O que você quer acompanhar?' }).waitFor();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByLabel('Nome', { exact: true }).fill('Segunda tentativa');
    await page.getByLabel('Nome de preferência (opcional)', { exact: true }).fill('');
    await page.getByLabel('Nome', { exact: true }).press('Enter');
    await page.getByRole('heading', { name: 'Você tem pelo menos 16 anos?' }).waitFor();
    await page.getByLabel('Confirmo que tenho pelo menos 16 anos.').check();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('heading', { name: 'Qual é o seu e-mail?' }).waitFor();
    await page.getByLabel('E-mail', { exact: true }).fill('PESSOA@example.com');
    await page.getByLabel('E-mail', { exact: true }).press('Enter');
    await page.getByRole('heading', { name: 'Crie uma senha' }).waitFor();
    await page.getByLabel('Senha', { exact: true }).fill('longpassword');
    await page.getByLabel('Confirmar senha', { exact: true }).fill('longpassword');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('heading', { name: 'Últimos detalhes' }).waitFor();
    await page.locator('.account-form input[name="termsAccepted"]').check();
    await page.locator('.account-form button[type="submit"]').click();
    await page.getByText(/já está vinculado a uma conta, então não criamos outra/i).waitFor();
    assert.equal(signupRequests, 2, 'o segundo cadastro deve consultar o servidor e ser recusado');
    await page.locator('.account-link-switch[data-account-mode="login"]').click();
    await page.getByRole('heading', { name: 'Entrar na sua conta' }).waitFor();
    assert.equal(await page.locator('.account-auth-header-actions').count(), 1, 'login deve manter os controles de aparência');
    await page.getByLabel('E-mail', { exact: true }).fill('pessoa@example.com');
    const loginPassword = page.getByLabel('Senha', { exact: true });
    await loginPassword.fill('SenhaErrada123!');
    await loginPassword.press('Enter');
    await page.getByText('E-mail ou senha incorretos. Confira os dados e tente novamente.').waitFor();
    await page.getByLabel('Senha', { exact: true }).fill('longpassword');
    delayNextLogin = true;
    await page.getByLabel('Senha', { exact: true }).press('Enter');
    const loginSubmit = page.locator('.account-form button[type="submit"]');
    await loginSubmit.waitFor({ state: 'visible' });
    await page.locator('.account-form button.is-loading').waitFor();
    assert.equal(await loginSubmit.getAttribute('aria-busy'), 'true', 'login deve expor estado de carregamento');
    assert.match(await loginSubmit.textContent(), /aguarde/i, 'botão informa que o envio está em andamento');
    await page.waitForFunction(() => window.authFlowDone);
    assert.equal(await page.evaluate(() => window.authFlowError), '');
    assert.equal(await page.evaluate(() => window.authFlowResult?.user.email), 'pessoa@example.com');

    const savedAuthKeyCount = await page.evaluate(
      () => Object.keys(localStorage).filter((key) => key.endsWith('-auth-token')).length,
    );
    assert.equal(savedAuthKeyCount, 1, 'a sessão de login marcada para persistir deve ficar no armazenamento local');
    const logoutRequestsBeforeRestoreFailure = logoutRequests;
    failNextUserLookup = true;
    await page.evaluate(() => window.startAuthFlow('login'));
    await page.waitForFunction(() => window.authFlowDone);
    assert.equal(await page.evaluate(() => window.authFlowResult), null);
    await page.getByText(/a sessão salva foi mantida/i).waitFor();
    assert.equal(logoutRequests, logoutRequestsBeforeRestoreFailure, 'uma falha temporária ao validar a sessão não deve encerrar o login');
    assert.equal(
      await page.evaluate(() => Object.keys(localStorage).filter((key) => key.endsWith('-auth-token')).length),
      1,
      'a sessão persistente deve continuar salva após uma falha temporária',
    );
    await page.evaluate(() => window.startAuthFlow('login'));
    await page.waitForFunction(() => window.authFlowDone);
    assert.equal(await page.evaluate(() => window.authFlowError), '');
    assert.equal(await page.evaluate(() => window.authFlowResult?.user.email), 'pessoa@example.com');

    await page.evaluate(async () => {
      await window.authFlowResult.client.auth.signOut({ scope: 'local' });
      window.startAuthFlow('login');
    });
    await page.getByRole('heading', { name: 'Entrar na sua conta' }).waitFor();
    await page.getByRole('button', { name: 'Esqueci minha senha' }).click();
    await page.getByRole('heading', { name: 'Recuperar acesso' }).waitFor();
    assert.equal(await page.locator('.account-auth-header-actions').count(), 1, 'recuperação deve manter os controles de aparência');
    await page.setViewportSize({ width: 1280, height: 720 });
    await assertAccountCardDoesNotScrollInternally('recuperação em desktop');
    await assertAuthLayout('recuperação em desktop');
    await page.setViewportSize({ width: 390, height: 844 });
    await assertAuthLayout('recuperação no celular');
    await page.getByLabel('E-mail', { exact: true }).fill('pessoa@example.com');
    await page.getByRole('button', { name: 'Enviar instruções' }).click();
    await page.getByText('Se houver uma conta vinculada a esse e-mail, você receberá instruções para redefinir a senha. Confira também o spam e aguarde alguns minutos.').waitFor();
    await page.locator('.account-success-hero', { hasText: 'Link enviado' }).waitFor();
    await page.getByRole('button', { name: 'Enviar instruções' }).click();
    await page.getByText(/aguarde alguns minutos/i).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Enviar instruções' }).isEnabled(), true, 'a pessoa pode tentar novamente após o limite');
    assert.equal(recoveryRequests, 2, 'solicitações de recuperação simuladas');

    await page.evaluate(() => {
      window.startAuthFlow('login');
    });
    await page.getByRole('heading', { name: 'Entrar na sua conta' }).waitFor();
    await page.getByLabel('E-mail', { exact: true }).fill('pessoa@example.com');
    await page.getByLabel('Senha', { exact: true }).fill('longpassword');
    await page.locator('.account-form button[type="submit"]').click();
    await page.waitForFunction(() => window.authFlowDone);
    assert.equal(await page.evaluate(() => window.authFlowError), '');

    await page.evaluate(() => {
      history.replaceState(null, '', '/?type=recovery');
      window.startAuthFlow('login');
    });
    await page.getByRole('heading', { name: 'Atualizar senha' }).waitFor();
    assert.equal(await page.locator('.account-auth-header-actions').count(), 1, 'atualização da senha deve manter os controles de aparência');
    await page.setViewportSize({ width: 1280, height: 720 });
    await assertAccountCardDoesNotScrollInternally('atualização de senha em desktop');
    await assertAuthLayout('atualização de senha em desktop');
    await page.setViewportSize({ width: 320, height: 780 });
    await assertAuthLayout('atualização de senha em celular estreito');
    await assertNoHorizontalOverflow('a confirmação da nova senha deve caber em 320 px');
    await page.setViewportSize({ width: 390, height: 844 });
    const updatePasswordButton = page.locator('.account-form button[type="submit"]');
    const newPassword = page.getByLabel('Nova senha', { exact: true });
    const confirmNewPassword = page.getByLabel('Confirmar nova senha', { exact: true });
    assert.equal(await newPassword.getAttribute('minlength'), '12');
    assert.equal(await newPassword.getAttribute('maxlength'), '72');
    await newPassword.fill('Aa1!x');
    await confirmNewPassword.fill('Aa1!x');
    assert.equal(await updatePasswordButton.isDisabled(), true, 'a redefinição deve bloquear senhas abaixo do mínimo');
    await newPassword.fill('longpassword');
    await confirmNewPassword.fill('Diferente456!');
    assert.equal(await updatePasswordButton.isDisabled(), true, 'a redefinição deve bloquear senhas divergentes');
    await confirmNewPassword.fill('longpassword');
    assert.equal(await updatePasswordButton.isEnabled(), true, 'frase de acesso correspondente libera a redefinição');
    await updatePasswordButton.click();
    await page.getByRole('heading', { name: 'Entrar na sua conta' }).waitFor();
    await page.getByText('Senha atualizada. Entre usando sua nova senha.').waitFor();
    await page.locator('.account-success-hero', { hasText: 'Senha atualizada' }).waitFor();
    assert.equal(await page.evaluate(() => location.search), '', 'callback de redefinição é removido da URL');
    assert.equal(await page.locator('.account-message[data-tone="success"]').count(), 1);
    await page.getByLabel('E-mail', { exact: true }).fill('pessoa@example.com');
    await page.getByLabel('Senha', { exact: true }).fill('longpassword');
    await page.locator('.account-form button[type="submit"]').click();
    await page.waitForFunction(() => window.authFlowDone);
    assert.equal(await page.evaluate(() => window.authFlowError), '');
    assert.equal(await page.evaluate(() => window.authFlowResult?.user.email), 'pessoa@example.com');
    rejectNextUserLookup = true;
    await page.evaluate(() => window.startAuthFlow('login'));
    await page.waitForFunction(() => window.authFlowDone);
    await page.getByText('Sua sessão expirou. Entre novamente para continuar.').waitFor();
    assert.equal(
      await page.evaluate(() => Object.keys(localStorage).filter((key) => key.endsWith('-auth-token')).length),
      0,
      'uma sessão recusada pelo serviço deve ser removida',
    );
    assert.deepEqual(loginPasswords, ['SenhaErrada123!', 'longpassword', 'longpassword', 'longpassword']);
    assert.deepEqual(externalRequests, [], 'nenhuma requisição real fora do servidor local e do mock deve ocorrer');
    assert.deepEqual(unexpectedAuthRequests, [], 'somente endpoints de autenticação esperados devem ser chamados');
    assert.deepEqual(errors, [], 'o fluxo não deve gerar erros no console');
    console.log('auth-flows: callback Google, cadastro, login, recuperação e redefinição passaram com Supabase simulado');
  } finally {
    await page.close();
    await browser.close();
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    if (server && server.exitCode === null) server.kill();
  });
