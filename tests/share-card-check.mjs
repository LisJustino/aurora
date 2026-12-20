import assert from "node:assert/strict";
import { shareCardModel } from "../src/js/features/planning/share-card.js";

const model = shareCardModel({
  title: "Dezembro de 2026",
  highlights: [
    ["12", "tarefas feitas"],
    ["80%", "dos hábitos cumpridos"],
    null,
    ["3 de 5", "dias"],
    ["1", "a"],
    ["2", "b"],
  ],
});
assert.equal(model.title, "Dezembro de 2026");
assert.equal(model.rows.length, 4);
assert.deepEqual(model.rows[0], { value: "12", text: "tarefas feitas" });
assert.equal(shareCardModel().rows.length, 0);
