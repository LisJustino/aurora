// Monta a janela do "+" em cada tela, com as áreas ligadas e desligadas: um atalho sem ícone impede a janela de abrir.
import assert from 'node:assert/strict';
import test from 'node:test';

// O app lê window e document já na carga dos módulos; um objeto que aceita tudo basta para montar o HTML.
const any = new Proxy(function () {}, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => '' : key === 'then' ? undefined : any),
  apply: () => any,
  construct: () => any,
});
for (const name of ['window', 'document', 'localStorage', 'location', 'history', 'matchMedia', 'focus']) {
  Object.defineProperty(globalThis, name, { value: any, configurable: true, writable: true });
}

const { S, ui } = await import('../src/js/app/state.js');
const { dlgCapture } = await import('../src/js/app/dialogs-search.js');

const ROUTES = ['inicio', 'planejar', 'financas', 'habitos', 'agua', 'ciclo', 'perfil', 'config'];

for (const on of [true, false]) {
  for (const route of ROUTES) {
    test(`"+" abre em ${route} com as áreas ${on ? 'ligadas' : 'desligadas'}`, () => {
      for (const area of ['finances', 'habits', 'water', 'cycle']) S.settings.areas[area] = on;
      ui.route = route;
      const html = dlgCapture().s;
      assert.ok(html.includes('id="capture-input"'), 'tem o campo de escrever');
      const actions = html.match(/class="capture-action"[^>]*>/g) || [];
      assert.ok(actions.length > 0, 'tem ao menos um atalho');
      for (const action of actions) assert.match(action, /data-action="[a-z][a-z-]*"/);
    });
  }
}
