// Cor do ícone do app: as opções de Ajustes, os arquivos gerados e a cor padrão andam juntos.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  APP_ICONS,
  appIconOk,
  LOOK_DEFAULT,
} from "../src/js/features/appearance/palettes.js";
import { BRAND_ICON_COLORS } from "../src/js/utils/brand-mark.js";

const ids = APP_ICONS.map(([id]) => id);
assert.deepEqual(
  ids,
  Object.keys(BRAND_ICON_COLORS),
  "cada cor de Ajustes tem as cores do desenho da marca",
);
assert.equal(LOOK_DEFAULT.appIcon, "creme");
assert.equal(appIconOk("caramelo"), true);
assert.equal(appIconOk("rosa"), false);
assert.equal(appIconOk(undefined), false);

for (const id of ids) {
  const file = new URL(`../icons/apple-touch-icon-${id}.png`, import.meta.url);
  assert.ok(
    existsSync(file),
    `falta o ícone ${id}; rode node scripts/generate-brand-icons.mjs`,
  );
  const png = readFileSync(file);
  assert.equal(
    png.readUInt32BE(16),
    180,
    `o ícone ${id} tem 180 px de largura`,
  );
  assert.equal(png.readUInt32BE(20), 180, `o ícone ${id} tem 180 px de altura`);
}

const view = readFileSync(
  new URL("../src/js/app/settings-appearance.js", import.meta.url),
  "utf8",
);
assert.match(view, /data-action="set-app-icon"/);
assert.match(view, /role="radiogroup" aria-label="Cor do ícone do app"/);
const actions = readFileSync(
  new URL("../src/js/app/actions-settings.js", import.meta.url),
  "utf8",
);
assert.match(actions, /'set-app-icon': \(el\) =>/);
assert.match(actions, /appIcon: LOOK_DEFAULT\.appIcon/);
const validation = readFileSync(
  new URL("../src/js/app/state-validation.js", import.meta.url),
  "utf8",
);
assert.match(
  validation,
  /appIcon: appIconOk\(sourceLook\.appIcon\) \? sourceLook\.appIcon : LOOK_DEFAULT\.appIcon/,
);
console.log(
  "Ícone do app: quatro cores, arquivos de 180 px e escolha salva em look.appIcon.",
);
