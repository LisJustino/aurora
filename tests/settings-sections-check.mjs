// Cada item da lista de Ajustes abre a própria tela: título, voltar e conteúdo da seção certa.
import assert from "node:assert/strict";
import { renderSettingsView } from "../src/js/features/settings/view.js";
import { raw } from "../src/js/utils/dom.js";

const ids = [
  "profile",
  "personalization",
  "routine",
  "notifications",
  "home",
  "calendars",
  "data",
  "support",
  "help",
];
const sections = [...ids, "mental-health"].map((id) => [
  id,
  `Seção ${id}`,
  "info",
  "descrição",
  "",
]);
const mark = (id) => () => raw(`<i data-r="${id}"></i>`);
const renderers = {
  appearance: mark("personalization"),
  routine: mark("routine"),
  notifications: mark("notifications"),
  home: mark("home"),
  calendars: mark("calendars"),
  data: mark("data"),
  support: mark("support"),
  help: mark("help"),
  profile: mark("profile"),
};
const html = (value) => (typeof value === "string" ? value : value?.s || "");
const render = (tab) =>
  html(
    renderSettingsView({
      S: { settings: { prefs: {} } },
      ui: { settingsTab: tab, settingsQuery: "" },
      sections,
      options: [],
      settingsTabId: (id) => id,
      tabLabel: (label) => label,
      pageTitle: (title) => raw(`<h1 class="page">${title}</h1>`),
      renderers,
    }),
  );

for (const id of ids) {
  const html = render(id);
  const content = html.slice(html.indexOf('id="settings-content"'));
  assert.match(
    content,
    new RegExp(`<h1\\s+class="settings-screen-title">Seção ${id}</h1>`),
    `${id}: título da seção`,
  );
  assert.match(
    content,
    /data-action="settings-back"/,
    `${id}: voltar para Ajustes`,
  );
  assert.ok(
    content.includes(`data-r="${id}"`),
    `${id}: abre o conteúdo da própria seção`,
  );
  const others = ids.filter(
    (other) => other !== id && content.includes(`data-r="${other}"`),
  );
  assert.deepEqual(others, [], `${id}: não mostra conteúdo de outra seção`);
}
const mental = render("mental-health");
assert.ok(
  mental.includes("mental-health-title"),
  "Apoio psicológico abre a própria tela",
);
assert.ok(
  !mental.includes('data-r="profile"'),
  "Apoio psicológico não abre o perfil",
);
console.log("settings-sections-check: ok");
