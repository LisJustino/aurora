// O relógio dos testes que entram na conta: começa numa terça-feira e anda normalmente.
// No domingo e no último dia do ano entra mais uma coisa no dia, e o "Faltam 6 coisas" que os testes esperam mudaria.
const START = '2026-12-22T09:41:00';

/** Vai também para dentro da página, então não usa nada de fora. */
function shiftClock(offset) {
  const RealDate = Date;
  globalThis.Date = /** @type {any} */ (
    class extends RealDate {
      constructor(...parts) {
        if (parts.length) super(...parts);
        else super(RealDate.now() + offset);
      }
      static now() {
        return RealDate.now() + offset;
      }
    }
  );
}

const offset = new Date(START).getTime() - Date.now();
// O banco de mentira roda aqui, no Node, e precisa estar no mesmo dia que a página.
shiftClock(offset);

/** Chamar antes de abrir a página. Vale para todas as abas do mesmo contexto. */
const useTestClock = (context) => context.addInitScript(shiftClock, offset);

module.exports = { useTestClock };
