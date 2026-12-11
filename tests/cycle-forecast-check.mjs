// Ciclo (Etapa 7): previsão em faixa, padrões em frases e aviso sempre à vista.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  cycleStats,
  nextPeriodForecast,
  patternSentence,
} from "../src/js/features/cycle/calculations.js";

const periods = (starts) => starts.map((start) => ({ start }));

test("ciclos que variam mostram faixa com o dia mais provável", () => {
  const st = cycleStats(
    {},
    periods([
      "2026-08-20",
      "2026-09-15",
      "2026-10-17",
      "2026-11-13",
      "2026-12-09",
    ]),
    "2026-12-11",
  );
  const forecast = nextPeriodForecast(st);
  assert.equal(forecast.band, true);
  assert.equal(forecast.from, "2027-01-04");
  assert.equal(forecast.to, "2027-01-10");
  assert.equal(forecast.likely, st.next);
  assert.ok(forecast.likelyPercent > 0 && forecast.likelyPercent < 100);
  assert.equal(forecast.minLength, 26);
  assert.equal(forecast.maxLength, 32);
});

test("ciclos regulares ficam com uma data só", () => {
  const st = cycleStats(
    {},
    periods(["2026-09-12", "2026-10-10", "2026-11-08", "2026-12-06"]),
    "2026-12-11",
  );
  assert.equal(nextPeriodForecast(st).band, false);
  assert.equal(nextPeriodForecast(cycleStats({}, [], "2026-12-11")), null);
});

test("padrões viram frases que dizem de quê", () => {
  assert.equal(
    patternSentence({ category: "pain", label: "Cólica", bucket: "period" }),
    "Cólica costuma aparecer durante a menstruação.",
  );
  assert.equal(
    patternSentence({ category: "energy", label: "Baixa", bucket: "before" }),
    "Energia baixa costuma aparecer nos 5 dias antes da menstruação.",
  );
  assert.equal(patternSentence(null), "");
});

test("aviso de que não é método para evitar gravidez fica junto da previsão", () => {
  const view = readFileSync(
    new URL("../src/js/features/cycle/view.js", import.meta.url),
    "utf8",
  );
  assert.match(view, /Não servem como método para evitar gravidez\./);
  assert.match(view, /cycleForecastCard\(nextPeriodForecast\(st\)\)/);
});
