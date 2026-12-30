import assert from "node:assert/strict";
import { addGoal, goalsOf, setGoalIcon } from "../src/js/features/planning/goals.js";
import { goalIcon } from "../src/js/features/planning/goal-icons.js";

const drawn = (title, link) => goalIcon({ title, link });
assert.equal(drawn("Ler 12 livros"), "book");
assert.equal(drawn("Guardar dinheiro 12 meses"), "piggy-bank");
assert.equal(drawn("Terminar 10 módulos do curso"), "graduation-cap");
assert.equal(drawn("Fazer 3 viagens"), "airplane");
assert.equal(drawn("Aprender inglês"), "languages");
assert.equal(drawn("Fazer o imposto de renda"), "file-earmark-text");
// Um pedaço no meio de outra palavra não conta: "ler" em "tolerar", "casa" em "casaco".
assert.equal(drawn("Tolerar menos"), "flag");
assert.equal(drawn("Comprar um casaco"), "flag");
// Sem palavra conhecida, vale o que faz a meta andar.
assert.equal(drawn("Ficar bem", "habit"), "check-circle");
assert.equal(drawn("Algo meu", "finance-goal"), "piggy-bank");

// O escolhido vale mais que o nome. Tocar nele de novo desfaz, e um nome desconhecido não entra.
const account = { settings: { prefs: {} } };
addGoal(account, "2027", "Ler 12 livros", 0, "star");
addGoal(account, "2027", "Ler mais", 0, "inexistente");
const [chosen, plain] = goalsOf(account, "2027", "2026-12-30");
assert.deepEqual([goalIcon(chosen), goalIcon(plain), plain.icon], ["star", "book", undefined]);
setGoalIcon(account, "2027", chosen.id, "star");
assert.equal(goalIcon(goalsOf(account, "2027", "2026-12-30")[0]), "book");
