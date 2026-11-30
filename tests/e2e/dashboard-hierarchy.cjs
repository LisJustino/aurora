const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const base = process.argv[2] || 'http://127.0.0.1:5173';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.goto(`${base}/?preview#inicio`);
    await page.locator('.home-today-card').waitFor();
    const home = await page.evaluate(() => {
      const nav = [...document.querySelectorAll('.nav > a:not(.nav-enable-areas)')];
      const visibleNav = nav.filter((item) => getComputedStyle(item).display !== 'none');
      const row = document.querySelector('.home-today-card .task:not(.home-next-task)')
        || document.querySelector('.home-today-card .task');
      return {
        labels: visibleNav.map((item) => (item.querySelector('.tab-label') || item).textContent.trim()),
        targets: visibleNav.map((item) => [item.getBoundingClientRect().width, item.getBoundingClientRect().height, parseFloat(getComputedStyle(item.querySelector('.tab-label') || item).fontSize)]),
        card: document.querySelector('.home-today-card').classList.contains('card'),
        radius: getComputedStyle(row).borderRadius,
        hasProgressRing: Boolean(document.querySelector('.home-head .ringw')),
        planLink: document.querySelector('.home-head a.home-action') !== null,
        heroHeight: document.querySelector('.home-head').getBoundingClientRect().height,
        quickIsVisible: Boolean(document.querySelector('.home-quick-card')
          && !document.querySelector('.home-quick-card').closest('.home-extras')),
        hierarchy: ['.home-today-block', '.home-day-summary', '.home-quick-card', '.home-habits-block']
          .map((selector) => [...document.querySelectorAll(selector)]
            .find((element) => element.offsetParent !== null)?.getBoundingClientRect().top ?? -1),
        todayTop: document.querySelector('.home-today-card').getBoundingClientRect().top,
        sampleBannerHeight: document.querySelector('.sample-banner')?.getBoundingClientRect().height ?? 0,
        viewportHeight: innerHeight,
      };
    });
    assert.deepEqual(home.labels, ['Início', 'Planejar', 'Finanças', 'Ciclo', 'Hábitos']);
    assert(home.targets.every(([width, height, font]) => width >= 44 && height >= 44 && font >= 12));
    assert.equal(home.card, false);
    assert.equal(home.radius, '0px');
    assert.equal(home.hasProgressRing, false);
    assert.equal(home.planLink, false, 'o topo do Início não repete o atalho para Planejar da navegação');
    assert.equal(home.quickIsVisible, true);
    const visibleBlockTops = home.hierarchy.filter((top) => top >= 0);
    assert(home.hierarchy[0] >= 0
      && home.hierarchy[1] >= 0
      && home.hierarchy[2] >= 0
      && visibleBlockTops.every((top, index) => !index || visibleBlockTops[index - 1] < top));
    assert(home.sampleBannerHeight < 100, `aviso compacto em mobile (${home.sampleBannerHeight}px)`);
    assert(home.todayTop < home.viewportHeight, 'Hoje aparece na primeira tela do celular');
    assert(home.heroHeight < 210, `cabeçalho compacto em mobile (${home.heroHeight}px)`);
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const firstScreen = await page.evaluate(() => ({
        todayTop: document.querySelector('.home-today-card').getBoundingClientRect().top,
        viewportHeight: innerHeight,
        overflow: document.documentElement.scrollWidth > innerWidth,
      }));
      assert(firstScreen.todayTop < firstScreen.viewportHeight, `Hoje aparece sem rolagem em ${width}px`);
      assert.equal(firstScreen.overflow, false);
    }
    await page.setViewportSize({ width: 320, height: 900 });
    const narrowHome = await page.evaluate(() => ({
      height: document.querySelector('.home-head').getBoundingClientRect().height,
      overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    assert(narrowHome.height < 210, `cabeçalho compacto em 320px (${narrowHome.height}px)`);
    assert.equal(narrowHome.overflow, false);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator('.nav-more-trigger').count(), 0);
    assert.equal(await page.locator('.header-account-trigger:visible').count(), 1);
    await page.locator('.nav > a[href="/planejar"]').click();
    assert.equal(await page.locator('[role="tab"][data-action="plan-view"][data-v="lista"]').getAttribute('aria-selected'), 'true');
    await page.locator('[data-action="plan-view"][data-v="calendario"]').click();
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false,
        `${width}px Planejar sem overflow`);
    }
    await page.locator('.profile-menu-trigger:visible').click();
    assert.equal(await page.locator('#profile-menu a[href="/ajustes"]').isVisible(), true);
    const profileMenuBounds = await page.locator('#profile-menu').evaluate((menu) => {
      const { left, right } = menu.getBoundingClientRect();
      return { left, right, viewport: innerWidth };
    });
    assert(profileMenuBounds.left >= 0 && profileMenuBounds.right <= profileMenuBounds.viewport);
    await page.keyboard.press('Escape');
    await page.locator('[data-action="plan-view"][data-v="lista"]').click();
    await page.locator('[aria-label="Filtrar tarefas"] [data-f="atrasadas"]').click();
    assert.equal(await page.locator('[aria-label="Filtrar tarefas"] [data-f="atrasadas"]').getAttribute('aria-pressed'), 'true');
    await page.locator('[role="tab"][data-action="plan-view"][data-v="anual"]').click();
    const annualYear = Number(await page.locator('[data-change="annual-plan-year"]').inputValue());
    assert.equal(annualYear, new Date().getFullYear() + 1);
    const annualYears = await page.locator('[data-change="annual-plan-year"] option').evaluateAll((options) => options.map((option) => Number(option.value)));
    assert(annualYears.includes(2026));
    assert(annualYears.every((year) => year >= 2026));
    await page.locator('#annual-intention').fill('Abrir espaço para o que importa.');
    await page.locator('.annual-intention-form button[type="submit"]').click();
    assert.equal(await page.locator('#annual-intention').inputValue(), 'Abrir espaço para o que importa.');
    assert.equal(await page.locator('.annual-quarter').count(), 5);
    assert.equal(await page.locator('.annual-ideas').getAttribute('open'), null);
    assert.equal(await page.locator('[data-annual-idea]:visible').count(), 0);
    await page.locator('.annual-ideas-summary').click();
    assert.notEqual(await page.locator('.annual-ideas').getAttribute('open'), null);
    assert.equal(await page.locator('[data-annual-idea]').count(), 24);
    assert.equal(await page.locator('.annual-ideas-categories [data-action="annual-idea-category"]').count(), 7);
    const annualIdeaSearch = page.locator('[data-input="annual-ideas-search"]');
    await annualIdeaSearch.fill('viagem');
    assert.equal(await page.locator('[data-annual-idea]:visible').count(), 1);
    await page.locator('[data-annual-idea="plan-trip"]').click();
    assert.equal(await page.locator('.annual-goal-title-field input').inputValue(), 'Fazer uma viagem especial');
    assert.equal(await page.locator('.annual-goal-action-field input').inputValue(), 'Pesquisar destinos e custos sem pressa.');
    assert.equal(await page.locator('.annual-goal').count(), 0);
    assert.notEqual(await page.locator('.annual-ideas').getAttribute('open'), null);
    await page.locator('.annual-goal-quarter-field select').selectOption('q2');
    await page.locator('.annual-goal-form button[type="submit"]').click();
    const annualGoal = page.locator('.annual-goal').filter({ hasText: 'Fazer uma viagem especial' });
    assert.equal(await annualGoal.count(), 1);
    assert.equal(await annualGoal.evaluate((goal) => goal.closest('.annual-quarter').dataset.quarter), 'q2');
    await annualIdeaSearch.fill('');
    await page.locator('[data-action="annual-idea-category"][data-category="dinheiro"]').click();
    assert.equal(await page.locator('[data-annual-idea]:visible').count(), 4);
    await page.locator('[data-action="annual-ideas-clear"]').first().click();
    assert.equal(await page.locator('[data-annual-idea]:visible').count(), 24);
    await page.locator('.annual-ideas-summary').click();
    assert.equal(await page.locator('[data-annual-idea]:visible').count(), 0);
    await page.locator('.annual-ideas-summary').click();
    assert.equal(await page.locator('[data-annual-idea]:visible').count(), 24);
    await annualGoal.locator('[data-action="annual-goal-edit"]').click();
    await page.locator('.annual-goal-title-field input').fill('Fazer uma viagem marcante');
    await page.locator('.annual-goal-form button[type="submit"]').click();
    const editedGoal = page.locator('.annual-goal').filter({ hasText: 'Fazer uma viagem marcante' });
    await editedGoal.locator('[data-action="annual-goal-toggle"]').click();
    assert.equal(await editedGoal.locator('[data-action="annual-goal-toggle"]').getAttribute('aria-pressed'), 'true');
    await editedGoal.locator('[data-action="annual-goal-delete"]').click();
    await page.locator('[data-action="action-confirm-accept"]').click();
    assert.equal(await page.locator('.annual-goal').count(), 0);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      const roadmapColumns = await page.locator('.annual-roadmap').evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
      assert.equal(roadmapColumns, width < 480 ? 1 : width >= 1050 ? 4 : 2);
    }
    await page.goto(`${base}/?preview#financas`);
    await page.locator('.fin-section-option[data-t="planejamento"]').click();
    await page.locator('#fin-plan-tab-objetivos').click();
    const goal = page.locator('.goal-item').first();
    await goal.waitFor();
    await goal.locator('[data-action="goal-edit"]').click();
    assert.equal(await page.locator('#dt').innerText(), 'Editar objetivo');
    await page.locator('#dlg [data-dlg="name"]').fill('');
    await page.locator('#dlg button[form="dlgform"][type="submit"]').click();
    assert.equal(await page.locator('#dlg [data-dlg="name"]').getAttribute('aria-invalid'), 'true');
    await page.locator('#dlg [data-dlg="name"]').fill('Reserva de teste');
    await page.locator('#dlg [data-dlg="target"]').fill('0');
    await page.locator('#dlg button[form="dlgform"][type="submit"]').click();
    assert.equal(await page.locator('#dlg [data-dlg="target"]').getAttribute('aria-invalid'), 'true');
    await page.locator('#dlg [data-dlg="target"]').fill('100000');
    await page.locator('#dlg [data-dlg="saved"]').fill('-100');
    await page.locator('#dlg button[form="dlgform"][type="submit"]').click();
    assert.equal(await page.locator('#dlg [data-dlg="saved"]').getAttribute('aria-invalid'), 'true');
    await page.locator('#dlg [data-dlg="saved"]').fill('4.000,00');
    await page.locator('#dlg button[form="dlgform"][type="submit"]').click();
    assert.equal(await page.locator('.goal-item.is-complete .badge.ok').textContent(), 'Concluído');
    assert.equal(await page.locator('.goal-item .goal-percent').first().textContent(), '100%');
    await page.locator('.goal-item [data-action="goal-edit"]').first().click();
    assert.equal(await page.locator('#dlg [data-dlg="saved"]').inputValue(), '4.000,00');
    await page.locator('#dlg [data-action="dlg-close"]').first().click();
    await page.locator('.goal-item [data-action="goal-dep"]').first().click();
    assert.match(await page.locator('#dlg').innerText(), /não altera o saldo de uma conta nem cria um lançamento/);
    await page.locator('#dlg button[form="dlgform"][type="submit"]').click();
    assert.equal(await page.locator('#dlg [data-dlg="amount"]').getAttribute('aria-invalid'), 'true');
    await page.locator('#dlg [data-dlg="amount"]').fill('-100');
    await page.locator('#dlg button[form="dlgform"][type="submit"]').click();
    await page.locator('.goal-item [data-action="goal-edit"]').first().click();
    assert.equal(await page.locator('#dlg [data-dlg="saved"]').inputValue(), '3.999,00');
    await page.locator('#dlg [data-action="dlg-close"]').first().click();
    await page.locator('[data-action="goal-new"]').click();
    await page.locator('#dlg [data-dlg="name"]').fill('Novo objetivo de teste');
    await page.locator('#dlg [data-dlg="target"]').fill('10000');
    await page.locator('#dlg button[form="dlgform"][type="submit"]').click();
    assert.equal(await page.locator('.goal-item').filter({ hasText: 'Novo objetivo de teste' }).count(), 1);
    await page.locator('[data-t="planejamento"].fin-section-option').click();
    await page.locator('#fin-plan-tab-compromissos').click();
    await page.locator('[data-action="rec-list"]').first().click();
    const recurringEmpty = page.locator('#dlg .empty[role="status"]').filter({ hasText: 'Nenhum lançamento fixo ainda' });
    await recurringEmpty.getByRole('button', { name: 'Criar lançamento fixo' }).click();
    assert.equal(await page.locator('#dlg [data-form="dlg-tx"]').count(), 1);
    await page.locator('#dlg [data-action="dlg-close"]').first().click();
    await page.locator('[data-t="planejamento"].fin-section-option').click();
    await page.locator('#fin-plan-tab-objetivos').click();
    for (const theme of ['light', 'dark']) {
      await page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), theme);
      assert.equal(await page.locator('.goal-item.is-complete').isVisible(), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
    assert.deepEqual(errors, []);
    console.log('OK — hierarquia, dock, semana, filtros, roteiro anual por trimestre e objetivos financeiros');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
