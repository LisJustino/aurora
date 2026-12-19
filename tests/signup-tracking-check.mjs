// Cadastro em página única (como no protótipo): gênero e menstruação entram no perfil
// e ligam o Ciclo na abertura da conta; o código por e-mail tem exatamente 6 números.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  SIGNUP_TRACKING_OPTIONS,
  applySignupTracking,
  normalizeSignupTracking,
} from "../src/js/features/onboarding/signup-tracking.js";

const newSettings = () => ({
  onboardingComplete: false,
  introSeen: false,
  areas: {
    finances: false,
    gym: false,
    water: false,
    cycle: false,
    habits: false,
  },
  prefs: { visibleMenuItems: ["inicio", "planejar"] },
});

assert.deepEqual(
  SIGNUP_TRACKING_OPTIONS.map((option) => option.id),
  ["habits", "finances", "cycle"],
);
assert.equal(normalizeSignupTracking("habits"), null);
assert.deepEqual(normalizeSignupTracking(["cycle", "cycle", "gym", "nada"]), [
  "cycle",
]);

const chosen = newSettings();
assert.deepEqual(applySignupTracking(chosen, ["finances", "habits"]), [
  "finances",
  "habits",
]);
assert.equal(chosen.areas.finances, true);
assert.equal(chosen.areas.habits, true);
assert.equal(chosen.areas.cycle, false);
// A personalização ainda abre (na escolha da cor), então ela não é marcada como feita aqui.
assert.equal(chosen.onboardingComplete, false);
assert.ok(chosen.prefs.visibleMenuItems.includes("financas"));
assert.ok(chosen.prefs.visibleMenuItems.includes("habitos"));

// Nenhuma área também é resposta: só tarefas e o dia.
const onlyTasks = newSettings();
assert.deepEqual(applySignupTracking(onlyTasks, []), []);
assert.ok(Object.values(onlyTasks.areas).every((enabled) => enabled === false));

// Conta que já passou pela personalização não muda.
const existing = { ...newSettings(), onboardingComplete: true };
assert.equal(applySignupTracking(existing, ["cycle"]), null);
assert.equal(existing.areas.cycle, false);
assert.equal(applySignupTracking(newSettings(), undefined), null);

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const accountForm = read("../src/js/services/account-form.js");
const authPage = read("../src/js/services/auth-page.js");
const authFlows = read("../src/js/services/auth-flows.js");
const startup = read("../src/js/app/startup.js");

assert.doesNotMatch(accountForm, /createTrackingQuestion/);
assert.doesNotMatch(accountForm, /'O que você quer acompanhar\?'/);
assert.match(accountForm, /codeInput\.pattern = '\[0-9\]\{6\}'/);
assert.match(accountForm, /codeInput\.maxLength = 6/);
assert.match(accountForm, /sunriseArtSvg\(/);
assert.match(authPage, /input\[name="tracking"\]:checked/);
assert.match(authFlows, /signupTracking = profileDraft/);
assert.match(startup, /applySignupTracking\(S\.settings, tracking\)/);
assert.match(
  startup,
  /openProfileSetup\(signupAreas \? \{ recommendedAreas: signupAreas \}/,
);
// A resposta não fica guardada no aparelho (Política de Privacidade 2.4).
for (const source of [accountForm, authPage, authFlows]) {
  assert.doesNotMatch(
    source,
    /(local|session)Storage\.setItem\([^)]*tracking/i,
  );
}
