// Ciclo (etapa 12, refeita igual ao protótipo): previsão numa frase só, padrões em frases; o aviso sai do cartão e fica abaixo do calendário.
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

test("o cartão do ciclo não traz faixa nem aviso: previsão numa frase, aviso abaixo do calendário", () => {
  const view = readFileSync(
    new URL("../src/js/features/cycle/view.js", import.meta.url),
    "utf8",
  );
  assert.match(view, /cycleSunForecast/);
  assert.doesNotMatch(view, /cycle-sun-forecast-note/);
  assert.doesNotMatch(view, /CYCLE_FORECAST_NOTICE/);
  assert.doesNotMatch(view, /Previsões são estimativas pelo seu histórico/);
  assert.doesNotMatch(view, /Mais provável por volta do dia/);
  assert.match(view, /cycle-calendar-disclaimer/);
  assert.match(view, /não servem como método contraceptivo/);
  assert.doesNotMatch(view, /cycleForecastCard/);
});
