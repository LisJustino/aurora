// O Início só é desenhado com a conta carregada, e "Sair da conta" fica no menu do avatar e em Perfil e ajustes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const persistence = read("src/js/app/persistence.js");
assert.match(persistence, /export function accountDataReady\(\)/);
assert.match(
  persistence,
  /ui\.preview \|\| \(Persist\.store && Persist\.confirmedState\)/,
);

const render = read("src/js/app/render.js");
assert.match(
  render,
  /export function render\(\) \{\n {2}if \(!accountDataReady\(\)\) return;/,
);
assert.match(
  render,
  /export function onRoute\(\) \{\n {2}if \(!accountDataReady\(\)\) return;/,
);

const shell = read("src/js/app/shell.js");
assert.ok(
  (shell.match(/data-account-signout/g) || []).length >= 2,
  "menu do avatar com Sair da conta",
);

const profile = read("src/js/app/settings-profile.js");
assert.match(
  profile,
  /data-account-signout>\$\{icon\('logout', 16\)\}Sair da conta/,
);

console.log("account-ready: ok");
