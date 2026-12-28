// O Supabase de mentira ligado ao navegador, com uma conta que já tem o dia de exemplo gravado.
const { useTestClock } = require('./clock.cjs');

const DATABASE_URL = 'https://cltymialatksylhzsitz.supabase.co';
const DATABASE_KEY = 'chave-publica-de-teste';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};
const email = 'marina@exemplo.com';
const password = 'cafe com leite';

async function connect(page, supabase) {
  // O app só aceita o endereço do banco de desenvolvimento. Nenhum pedido chega lá: o teste responde a todos.
  await page.context().route(`${DATABASE_URL}/**`, async (route) => {
    const request = route.request();
    if (supabase.down) return route.abort('internetdisconnected');
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (request.url().includes('/auth/v1/authorize'))
      return route.fulfill({ status: 302, headers: { location: supabase.authorize(request.url(), supabase.google) } });
    const { status, body } = await supabase.handle({
      method: request.method(),
      url: request.url(),
      headers: await request.allHeaders(),
      body: request.postData() || '',
    });
    return route.fulfill({
      status,
      headers: CORS,
      contentType: 'application/json',
      body: body === null ? '' : JSON.stringify(body),
    });
  });
}

/** Uma conta com o dia de exemplo já gravado, numa terça-feira. */
async function prepare(page, base) {
  await useTestClock(page.context());
  const { fakeSupabase } = await import('./fake-supabase.mjs');
  const { sampleAccount } = await import('../../src/js/app/sample-account.js');
  const { RelationalAccountStore } = await import('../../src/js/data/relational-account-store.js');
  const { createLegalConsentMetadata } = await import('../../src/js/services/account-consent.js');
  const { today } = await import('../../src/js/utils/dates.js');
  const supabase = fakeSupabase();
  const user = supabase.addUser({
    email,
    password,
    metadata: { ...createLegalConsentMetadata(), age_confirmed: true },
  });
  const store = new RelationalAccountStore(user.database, user.id);
  await store.load();
  await store.save(sampleAccount(today()).account);
  await connect(page, supabase);
  return { base, supabase, user };
}

const title = async (page) => (await page.locator('h1').innerText()).replace(/\s+/g, ' ');
/** Nos dois apps há títulos escondidos. Vale o que tiver o texto. */
const waitTitle = (page, text) =>
  page.waitForFunction(
    (expected) => [...document.querySelectorAll('h1')].some((h1) => h1.innerText.replace(/\s+/g, ' ') === expected),
    text,
    { timeout: 8000 },
  );
/** O título de uma área: ela mesma no celular, com as abas, e a tela no computador. */
const areaTitle = (page, area) => area;
const press = (page, name) => page.getByRole('button', { name, exact: true }).click();
async function enter(page, expected = 'Faltam 6 coisas') {
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await press(page, 'Entrar');
  await waitTitle(page, expected);
}
async function setOnline(page, supabase, online) {
  supabase.down = !online;
  await page.context().setOffline(!online);
}
/** Deixa o app aberto, fica `minutes` minutos fora e volta. */
const comeBack = (page, minutes) =>
  page.evaluate((away) => {
    const turn = (hidden) => {
      Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    const now = Date.now;
    turn(true);
    Date.now = () => now() + away * 60_000;
    turn(false);
    Date.now = now;
  }, minutes);
/** Puxa a tela para baixo com um dedo. `hold` para antes de soltar. */
async function pull(page, distance, { from = [180, 200], hold = false } = {}) {
  const session = await page.context().newCDPSession(page);
  const [x, y] = from;
  const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', [{ x, y }]);
  for (let step = 1; step <= 10; step++) await send('touchMove', [{ x, y: y + (distance * step) / 10 }]);
  if (!hold) await send('touchEnd', []);
}
/** Espera a barra do topo não ter mais nada por salvar. */
const waitSaved = (page) =>
  page.waitForFunction(() => document.querySelector('#save-status').textContent === '', null, { timeout: 5000 });
/** Espera o banco de mentira ficar como o teste quer. @param {() => unknown} check */
async function waitUntil(check) {
  for (let tries = 0; !check(); tries++) {
    if (tries > 100) throw new Error(`esperei à toa: ${check}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
const path = (page) => new URL(page.url()).pathname + new URL(page.url()).search;
/** O que o “+” oferece agora. */
async function addNames(page) {
  await page.locator('#tabs .tab-add').click();
  await page.locator('.sheet.show:not(.hiding)', { hasText: 'O que você quer adicionar?' }).waitFor();
  const names = await page.locator('.add-grid button').allInnerTexts();
  await page.keyboard.press('Escape');
  await page.locator('.sheet').waitFor({ state: 'detached' });
  return names;
}

module.exports = {
  DATABASE_URL,
  DATABASE_KEY,
  email,
  password,
  prepare,
  title,
  waitTitle,
  areaTitle,
  press,
  addNames,
  enter,
  setOnline,
  comeBack,
  pull,
  path,
  waitSaved,
  waitUntil,
};
