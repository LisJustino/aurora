const assert = require("node:assert/strict");
const { chromium, devices } = require("playwright");

const BASE = process.argv[2] || "http://127.0.0.1:5173";

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices["iPhone 13"] });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  const openItems = () =>
    page
      .locator("[data-list-sortable] .list-item-input")
      .evaluateAll((fields) => fields.map((field) => field.value));
  const item = (index) =>
    page.locator("[data-list-sortable] .list-item-input").nth(index);

  try {
    await page.goto(`${BASE}/?preview#planejar`);
    await page.locator(".app").waitFor();
    await page.locator('[data-action="plan-view"][data-v="listas"]').tap();
    await page.locator(".lists-view").waitFor();

    // começa vazia, sem listas pré-criadas indesejadas
    assert.equal(await page.locator('[data-action="planning-list-select"]').count(), 0);

    // criar duas listas (Pessoal e Feira) e adicionar vários itens de uma vez
    await page.locator('[data-action="planning-list-create-mode"]').tap();
    await page.locator("#planning-new-list").fill("Pessoal");
    await page.locator('#planning-list-create button[type="submit"]').tap();
    await page.locator('[data-list-title-input][data-name="Pessoal"]').waitFor();

    await page.locator('[data-action="planning-list-create-mode"]').tap();
    await page.locator("#planning-new-list").fill("Feira");
    await page.locator('#planning-list-create button[type="submit"]').tap();
    await page.locator('[data-list-title-input][data-name="Feira"]').waitFor();
    await page
      .locator("#planning-list-item-title")
      .fill("- Café\n2. Leite\nfrutas\nOvos");
    await page.locator(".list-add-submit").tap();
    await page.locator(".list-item").nth(3).waitFor();
    assert.deepEqual(await openItems(), ["Café", "Leite", "frutas", "Ovos"]);

    // editar o item direto, tocando no texto
    await item(1).tap();
    await page.keyboard.press("End");
    await page.keyboard.type(" sem lactose");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    assert.equal((await openItems())[1], "Leite sem lactose");

    // Esc desfaz o que foi digitado
    await item(2).tap();
    await page.keyboard.type(" vermelhas");
    await page.keyboard.press("Escape");
    assert.equal((await openItems())[2], "frutas");

    // observação aparece ao editar o item e fica salva
    await item(0).tap();
    const note = page.locator("[data-list-sortable] .list-item-note").nth(0);
    await note.waitFor({ state: "visible" });
    await note.tap();
    await page.keyboard.type("500 g");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    assert.equal(await note.inputValue(), "500 g");
    assert.equal(await note.isVisible(), true);
    assert.equal(
      await page
        .locator("[data-list-sortable] .list-item-note")
        .nth(3)
        .isVisible(),
      false,
    );

    // apagar o texto sem querer devolve o nome anterior
    const beforeClear = await openItems();
    await item(3).fill("");
    await item(3).press("Enter");
    await page.waitForTimeout(200);
    assert.deepEqual(await openItems(), beforeClear);

    // apagar o item é pelo menu de opções, com desfazer
    const row = page.locator("[data-list-sortable] .list-item").nth(3);
    await row.locator(".task-menu-trigger").tap();
    await row.locator('[data-action="planning-list-item-delete"]').tap();
    await page.getByRole("button", { name: "Desfazer" }).waitFor();
    assert.deepEqual(await openItems(), [
      "Café",
      "Leite sem lactose",
      "frutas",
    ]);
    await page.getByRole("button", { name: "Desfazer" }).tap();
    await page.waitForTimeout(300);
    assert.equal((await openItems()).includes("Ovos"), true);

    // reordenar pelo teclado e arrastando a alça
    await page.locator(".list-item-handle").nth(0).focus();
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(200);
    assert.deepEqual((await openItems()).slice(0, 2), [
      "Leite sem lactose",
      "Café",
    ]);
    const last = (await openItems()).length - 1;
    // centraliza a alça na tela sem animação, para o toque não cair na barra de baixo
    await page
      .locator(".list-item-handle")
      .nth(last)
      .evaluate((handle) =>
        handle.scrollIntoView({ block: "center", behavior: "instant" }),
      );
    await page.waitForTimeout(150);
    const from = await page
      .locator(".list-item-handle")
      .nth(last)
      .boundingBox();
    const to = await page.locator(".list-item-handle").nth(0).boundingBox();
    const cdp = await context.newCDPSession(page);
    const x = from.x + from.width / 2;
    const y = from.y + from.height / 2;
    const targetY = to.y + 4;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 1 }],
    });
    for (let step = 1; step <= 10; step += 1) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y + ((targetY - y) * step) / 10, id: 1 }],
      });
      await page.waitForTimeout(25);
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await page.waitForTimeout(300);
    assert.equal((await openItems())[0], "Ovos");

    // marcar e desmarcar
    await page.getByRole("checkbox", { name: "Marcar: Café" }).tap();
    await page.getByRole("checkbox", { name: "Desmarcar: Café" }).waitFor();

    // renomear a lista tocando no título
    const title = page.locator("[data-list-title-input]");
    await title.tap();
    await title.fill("Mercado");
    await page.keyboard.press("Enter");
    await page
      .locator('[data-list-title-input][data-name="Mercado"]')
      .waitFor();
    await page.getByRole("checkbox", { name: "Desmarcar: Café" }).waitFor();

    // mover um item para outra lista
    await page
      .locator("[data-list-sortable] .list-item-menu summary")
      .nth(0)
      .tap();
    await page
      .locator(
        '.list-item-menu[open] [data-action="planning-list-item-move"][data-list="Pessoal"]',
      )
      .tap();
    await page.getByText("Item movido para “Pessoal”.").waitFor();
    assert.equal((await openItems()).includes("Ovos"), false);

    // o topo da lista continua visível ao rolar
    await page
      .locator("#planning-list-item-title")
      .fill("A\nB\nC\nD\nE\nF\nG\nH\nI");
    await page.locator(".list-add-submit").tap();
    await page
      .locator("[data-list-sortable] .list-item")
      .last()
      .scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 60));
    const head = await page.locator(".list-detail-head").boundingBox();
    const topbar = await page.locator(".topbar").boundingBox();
    assert.ok(
      head.y >= topbar.y + topbar.height - 1 &&
        head.y < topbar.y + topbar.height + 8,
      `cabeçalho da lista em ${head.y}, barra termina em ${topbar.y + topbar.height}`,
    );

    // larguras sem rolagem lateral
    await page.setViewportSize({ width: 320, height: 720 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= 320),
      true,
    );
    await page.setViewportSize({ width: 1440, height: 900 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );

    // excluir a lista com confirmação
    await page.locator(".list-detail-menu summary").click();
    await page.locator('[data-action="planning-list-delete"]').click();
    await page
      .getByRole("button", { name: "Excluir lista", exact: true })
      .click();
    await page.getByText("Lista “Mercado” excluída.").waitFor();
    assert.equal(
      await page
        .locator('[data-action="planning-list-select"][data-name="Mercado"]')
        .count(),
      0,
    );

    // excluir também a última lista restante e voltar ao estado vazio
    await page.locator(".list-detail-menu summary").click();
    await page.locator('[data-action="planning-list-delete"]').click();
    await page
      .getByRole("button", { name: "Excluir lista", exact: true })
      .click();
    await page.getByText("Lista “Pessoal” excluída.").waitFor();
    await page.locator(".lists-empty-card").waitFor();

    assert.deepEqual(errors, []);
    console.log(
      "planning-lists: criar, adicionar em lote, editar direto, observação, apagar e desfazer, reordenar, renomear, mover, topo fixo e exclusão passaram.",
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
