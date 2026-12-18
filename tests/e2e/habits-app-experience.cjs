const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://127.0.0.1:5173";

async function createHabit(page, name) {
  await page.locator('[data-action="habit-new"]').first().click();
  await page.locator('#dlgform [data-dlg="name"]').fill(name);
  for (const day of await page.locator('#dlgform [name="days"]').all()) {
    if (!(await day.isChecked())) await day.check();
  }
  await page.locator('button[form="dlgform"][type="submit"]').click();
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto(`${BASE}/?preview#habitos`);
  await page.locator('.main[data-route="habitos"]').waitFor();

  const waterShortcut = page
    .locator(
      '[data-action="water-new"], [data-action="habit-new"][data-kind="water"]',
    )
    .first();
  if (await waterShortcut.count()) {
    await waterShortcut.click();
  }
  await page.locator('.main[data-route="habitos"]').waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );

  await createHabit(page, "Alongar por cinco minutos");
  await page.locator(".habit-row[data-habit-id]").first().waitFor();

  assert.equal(
    (await page.locator(".habit-row[data-habit-id]").count()) > 0,
    true,
  );
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );

  const tabs = page.locator('.habit-tabs [role="tab"]');
  assert.deepEqual(
    (await tabs.allTextContents()).map((label) => label.trim()),
    ["Hoje", "Histórico", "Gerenciar"],
  );
  await page.locator('.habit-tab[data-t="gerenciar"]').click();
  assert.equal(await page.locator(".habit-management-view").count(), 1);
  assert.equal((await page.locator(".habit-management-row").count()) > 0, true);
  assert.equal(await page.locator(".habit-utility-bar").count(), 1);
  assert.equal((await page.locator(".habit-ideas").count()) > 0, true);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );

  if ((await page.locator(".habit-management-row").count()) < 2) {
    await createHabit(page, "Ler por cinco minutos");
    await page.locator(".habit-management-row").nth(1).waitFor();
  }
  assert.equal(
    (await page.locator(".habit-management-row").count()) >= 2,
    true,
  );
  const firstHabitMenu = page
    .locator(".habit-management-row")
    .first()
    .locator(".habit-menu");
  await firstHabitMenu.locator(".habit-menu-trigger").click();
  await firstHabitMenu.locator('[data-action="habit-history-open"]').waitFor();
  await firstHabitMenu.locator(".habit-menu-trigger").click();
  await page
    .locator('.habit-utility-bar [data-action="habit-reorder-toggle"]')
    .click();
  await page.locator(".habit-manage-list").waitFor();
  assert.equal(
    await page
      .locator('.habit-tab[data-t="gerenciar"]')
      .getAttribute("aria-selected"),
    "true",
  );
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page
    .locator('.habit-manage [data-action="habit-reorder-toggle"]')
    .click();
  await page.locator(".habit-management-view").waitFor();
  await page.locator('.habit-tab[data-t="hoje"]').click();
  await page.locator(".habit-today").waitFor();
  assert.equal(await page.locator(".habit-utility-bar").count(), 0);
  assert.equal(await page.locator(".habit-management-view").count(), 0);
  assert.equal(await page.locator(".habit-ideas").count(), 0);
  assert.deepEqual(errors, []);

  await browser.close();
  console.log(
    "Hábitos: criação, hidratação, organização das abas, reordenação, responsividade e erros verificados.",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
