import assert from 'node:assert/strict';
import {
  canAccessCycle,
  hiddenMenuIdsFor,
  isAreaAvailable,
  isAreaOn,
  PROFILE_SEX_WITHOUT_CYCLE,
} from '../src/js/features/cycle/access.js';
import { moveMenuItem, orderMenuItems } from '../src/js/features/navigation/menu.js';
import { PROFILE_SEX } from '../src/js/features/profile/model.js';
import { readAppSource } from './app-source.mjs';

// "Homem" é a única opção que esconde o Ciclo; vazio e as outras opções mantêm a área.
assert.equal(PROFILE_SEX[PROFILE_SEX_WITHOUT_CYCLE], 'Homem');
assert.equal(canAccessCycle({ sex: 'm' }), false);
for (const sex of ['', 'f', 'nb', 'o', 'n', undefined]) {
  assert.equal(canAccessCycle({ sex }), true, `sexo "${sex}" deve manter o Ciclo`);
}
assert.equal(canAccessCycle(null), true);
assert.equal(canAccessCycle(undefined), true);

// Só o Ciclo depende do perfil.
const man = { sex: 'm' };
const woman = { sex: 'f' };
const empty = { sex: '' };
for (const area of ['finances', 'habits', 'water']) assert.equal(isAreaAvailable(area, man), true);
assert.equal(isAreaAvailable('cycle', man), false);
assert.equal(isAreaAvailable('cycle', woman), true);
assert.equal(isAreaAvailable('cycle', empty), true);

// Feminino, outro ou vazio: o Ciclo continua desligado até a pessoa ativar.
const off = { finances: false, cycle: false, habits: true };
assert.equal(isAreaOn(off, 'cycle', woman), false);
assert.equal(isAreaOn(off, 'cycle', empty), false);
assert.equal(isAreaOn({ ...off, cycle: true }, 'cycle', woman), true);
assert.equal(isAreaOn({ ...off, cycle: true }, 'cycle', empty), true);
assert.equal(isAreaOn({ ...off, cycle: true }, 'cycle', { sex: 'nb' }), true);

// Quem usava o Ciclo e troca para "Homem": a escolha salva não muda, só a área some.
const areas = { finances: true, cycle: true, habits: true };
assert.equal(isAreaOn(areas, 'cycle', man), false);
assert.equal(areas.cycle, true, 'a escolha de ativar fica guardada');
assert.equal(isAreaOn(areas, 'finances', man), true);
// Voltando para outra opção, tudo aparece de novo.
assert.equal(isAreaOn(areas, 'cycle', woman), true);
assert.equal(isAreaOn(areas, 'cycle', empty), true);

// Menu (barra e menu lateral): o Ciclo some para "Homem" mesmo ligado e marcado como visível.
const menuAreasFor = (profile) =>
  Object.fromEntries(Object.keys(areas).map((area) => [area, isAreaOn(areas, area, profile)]));
const menuIds = (profile) =>
  orderMenuItems(undefined, menuAreasFor(profile), false, undefined, hiddenMenuIdsFor(profile)).map(({ id }) => id);
assert.ok(!menuIds(man).includes('ciclo'));
assert.ok(menuIds(woman).includes('ciclo'));
assert.ok(menuIds(empty).includes('ciclo'));

// Áreas e menu (Ajustes): o Ciclo nem aparece na lista para "Homem"; continua para os outros perfis.
assert.deepEqual(hiddenMenuIdsFor(man), ['agua', 'ciclo']);
assert.deepEqual(hiddenMenuIdsFor(woman), ['agua']);
assert.deepEqual(hiddenMenuIdsFor(empty), ['agua']);
const settingsList = (profile) =>
  orderMenuItems(undefined, {}, true, undefined, hiddenMenuIdsFor(profile)).map(({ id }) => id);
assert.ok(!settingsList(man).includes('ciclo'));
assert.ok(settingsList(empty).includes('ciclo'));

// Reordenar com o Ciclo escondido pula o Ciclo, em vez de trocar de lugar com ele sem mostrar nada.
const order = ['inicio', 'planejar', 'financas', 'habitos', 'ciclo', 'agua'];
assert.deepEqual(moveMenuItem(order, 'habitos', 1, hiddenMenuIdsFor(man)), order);
assert.deepEqual(moveMenuItem(order, 'habitos', 1, hiddenMenuIdsFor(woman)), [
  'inicio',
  'planejar',
  'financas',
  'ciclo',
  'habitos',
  'agua',
]);

// As telas usam essa regra: barra/menu, Áreas e menu, Início, ativar, onboarding e o link direto /ciclo.
const app = readAppSource();
const has = (snippet, why) => assert.ok(app.includes(snippet), why);
has("export const areaOn = (a) => isAreaOn(S.settings.areas, a, S.settings.profile);", 'areaOn respeita o perfil');
has('if (enabled && !areaAvailable(area)) return false;', 'ativar o Ciclo não funciona para "Homem"');
has('const menuAreas = { ...S.settings.areas, cycle: areaOn(\'cycle\') };', 'o menu usa areaOn para o Ciclo');
has('    hiddenMenuIds(),\n  );', 'o menu esconde as áreas que não existem no perfil');
has('const hiddenIds = hiddenMenuIds();', 'Áreas e menu esconde o Ciclo para "Homem"');
has('moveMenuItem(current, id, direction, hiddenMenuIds())', 'reordenar pula o Ciclo escondido');
has(".filter(([a]) => areaAvailable(a) && !areaOn(a));", 'Áreas opcionais do Início não oferecem o Ciclo');
has("if (ui.route === 'ciclo' && !areaAvailable('cycle')) {", 'o link /ciclo cai no Início');
has('ONBOARDING_AREAS.filter((area) => areaAvailable(area.id))', 'a personalização não oferece o Ciclo');
has('HOW_IT_WORKS.filter(({ area }) => !area || areaOn(area))', 'a Ajuda não explica o Ciclo escondido');
