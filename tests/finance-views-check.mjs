// Monta cada aba de Finanças com cartão e vários vencimentos, para pegar import faltando.
import assert from "node:assert/strict";
// O app lê window e document já na carga dos módulos; um objeto que aceita tudo basta para montar o HTML.
const any = new Proxy(function () {}, {
  get: (_, key) =>
    key === Symbol.toPrimitive ? () => "" : key === "then" ? undefined : any,
  apply: () => any,
  construct: () => any,
});
for (const name of [
  "window",
  "document",
  "localStorage",
  "location",
  "history",
  "matchMedia",
]) {
  Object.defineProperty(globalThis, name, {
    value: any,
    configurable: true,
    writable: true,
  });
}

const { S, ui, setFinancePanelViews } = await import("../src/js/app/state.js");
const { finResumo } = await import("../src/js/app/finance-view-summary.js");
const { finLanc } = await import("../src/js/app/finance-view-transactions.js");
const { finCartoes, finContas, finMeiEntry, finCardsSummary } =
  await import("../src/js/app/finance-view-accounts.js");
const { finOrcamento, finLimites, finObjetivos, finFixos } =
  await import("../src/js/app/finance-view-planning.js");
const { finRel } = await import("../src/js/app/finance-view-reports.js");
const { today, MESES_L } = await import("../src/js/utils/dates.js");

const day = today();
S.finance.accounts = [
  { id: "b", name: "Conta", type: "checking", initialCents: 100000 },
  {
    id: "c",
    name: "Cartão",
    type: "credit",
    initialCents: -5000,
    limitCents: 200000,
    closingDay: 3,
    dueDay: 10,
  },
  {
    id: "n",
    name: "Roxinho",
    bank: "nubank",
    type: "credit",
    initialCents: 0,
    limitCents: 100000,
    closingDay: 5,
    dueDay: 12,
  },
];
S.finance.tx = [
  ...Array.from({ length: 6 }, (_, i) => ({
    id: `p${i}`,
    type: "out",
    accountId: "b",
    category: "Moradia",
    cents: 1000,
    date: day,
    paid: false,
  })),
  {
    id: "card-purchase",
    type: "out",
    accountId: "c",
    category: "Compras",
    cents: 1500,
    date: day,
    paid: false,
  },
];
setFinancePanelViews({
  contas: finContas,
  cartoes: finCartoes,
  cardsSummary: finCardsSummary,
  meiEntry: finMeiEntry,
  orcamento: finOrcamento,
  limites: finLimites,
  objetivos: finObjetivos,
  fixos: finFixos,
  relatorios: finRel,
});
ui.finMonth = day.slice(0, 7);

const renders = (view) => assert.ok(String(view().s).length > 100);
renders(finResumo);
const monthlySummary = finResumo().s;
// Resumo da direção A: o valor livre do mês em destaque, próximos dias e Para onde foi.
// O saldo nas contas mora em Contas; lançar fica no "+"; Metas tem aba própria.
assert.doesNotMatch(monthlySummary, /Saldo nas contas/);
assert.match(monthlySummary, /Para onde foi/);
assert.match(monthlySummary, /Definir orçamento/);
assert.match(monthlySummary, /Próximos dias/);
// O app não manda notificações, então o Resumo não promete aviso de vencimento.
assert.doesNotMatch(monthlySummary, /Lembrete de vencimento|Te aviso/);
assert.doesNotMatch(monthlySummary, /Lançar num toque/);
assert.match(monthlySummary, /Vários de uma vez/);
// O total abre os gastos; "Definir orçamento" abre o orçamento, não a lista de gastos.
assert.match(monthlySummary, /data-action="fin-go" data-t="gastos"/);
assert.match(monthlySummary, /data-t="limites">Definir orçamento/);
assert.doesNotMatch(monthlySummary, /fin-wallet-list/);
assert.doesNotMatch(monthlySummary, /Últimos lançamentos/);
assert.doesNotMatch(monthlySummary, /Vai voltar/);
assert.doesNotMatch(monthlySummary, /data-t="lancamentos"/);
assert.doesNotMatch(monthlySummary, /data-t="planejamento"/);
assert.match(monthlySummary, /tela=relatorios"/);
ui.finResumoTab = "proximos";
const proximosSummary = finResumo().s;
assert.match(proximosSummary, /Próximo vencimento/);
assert.match(proximosSummary, /Saldo previsto/);
ui.finResumoTab = "geral";
// Uma fileira de quatro abas; as outras páginas são detalhe e voltam para a aba de origem.
const { financeTabs } = await import("../src/js/app/finance-view-parts.js");
const {
  financePage,
  financePagePath,
  financePageUsesMonth,
  financeParent,
  FINANCE_TABS,
  FINANCE_DETAILS,
} = await import("../src/js/features/finance/pages.js");
assert.deepEqual(
  FINANCE_TABS.map(([, name]) => name),
  ["Resumo", "Extrato", "Orçamento", "Contas"],
);
for (const [id] of FINANCE_TABS) {
  const tabs = financeTabs(id).s;
  assert.equal(financePage(id), id);
  assert.equal(financeParent(id), null);
  assert.equal(tabs.match(/data-area-tab/g).length, 4);
  assert.equal(tabs.match(/aria-current/g).length, 1);
  assert.match(tabs, new RegExp(`data-area-tab="${id}"\\s+aria-current="page"`));
}
for (const id of FINANCE_DETAILS) {
  assert.equal(financePagePath(id), `financas?tela=${id}`);
  assert.ok(FINANCE_TABS.some(([tab]) => tab === financeParent(id)[0]));
}
// Nomes antigos de aba continuam levando ao lugar certo; endereço desconhecido cai no Resumo.
assert.equal(financePage("metas"), "objetivos");
assert.equal(financePage("cartoes"), "cartoes");
assert.equal(financePage("qualquer"), "resumo");
assert.equal(financePagePath("resumo"), "financas");
assert.equal(financePageUsesMonth("relatorios", "ano"), false);
assert.equal(financePageUsesMonth("extrato"), true);
assert.doesNotMatch(monthlySummary, /\[object Object\]/);
for (const mode of ["lista", "calendario"]) {
  ui.finViewMode = mode;
  ui.finAcc = "b";
  renders(finLanc);
}
renders(finContas);
renders(finCartoes);
// Cartões e MEI aparecem no Resumo e em Contas; a tela completa de Cartões abre a partir deles.
assert.match(finCardsSummary().s, /data-t="cartoes"[\s\S]*Roxinho/);
assert.match(monthlySummary, /fin-cards-title/);
assert.match(finContas().s, /tela=cartoes/);
assert.match(finContas().s, /Saldo em contas/);
assert.match(finCartoes().s, /Em aberto nos cartões/);
assert.equal(finMeiEntry([{ id: "x" }]), "");
assert.match(finMeiEntry([{ id: "x", pj: true, name: "PJ" }]).s, /Acompanhar o MEI/);
assert.match(finMeiEntry([{ id: "x", pj: true, mei: [] }]).s, /tela=mei/);
assert.deepEqual(financeParent("mei"), ["resumo", "Resumo"]);
assert.deepEqual(financeParent("cartoes"), ["resumo", "Resumo"]);
assert.match(
  finCartoes().s,
  /cc-face fin-wallet-card" style="--cc-from:/,
);
for (const page of [finOrcamento, finLimites, finObjetivos, finFixos]) renders(page);
for (const tab of [
  "resumo",
  "projecao",
  "categorias",
  "comparar",
  "ano",
  "simular",
]) {
  ui.finReportTab = tab;
  renders(finRel);
}
// Simulações, reserva, assinaturas, ano e MEI montam com o que já existe, sem guardar nada.
ui.finReportTab = "simular";
assert.match(finRel().s, /Parcelar a fatura ou rotativo/);
assert.match(finObjetivos().s, /Reserva de emergência/);
S.finance.accounts.push({
  id: "pj",
  name: "Empresa",
  type: "checking",
  initialCents: 0,
  pj: true,
  mei: ["revenue", "das"],
});
S.finance.recurring = [
  ...(S.finance.recurring || []),
  {
    id: "sub",
    type: "out",
    accountId: "c",
    category: "Assinaturas > Streaming",
    desc: "Filmes",
    cents: 3990,
    day: 5,
  },
];
assert.match(finFixos().s, /Assinaturas/);
ui.finReportTab = "ano";
assert.match(finRel().s, /MEI/);
const { DLG } = await import("../src/js/app/onboarding.js");
const { registerFinanceTools } = await import("../src/js/app/finance-tools.js");
registerFinanceTools();
for (const kind of ["fatura", "antecipar", "avista"]) {
  ui.dlg = {
    type: "finsim",
    d: {
      kind,
      invoice: "1.000,00",
      times: "10",
      installment: "120,00",
      rate: "14",
      savings: "1",
      cash: "1.000,00",
    },
  };
  const dialog = DLG.finsim();
  assert.ok(
    String(dialog?.s ?? dialog).length > 100,
    `simulação ${kind} monta`,
  );
}
ui.dlg = null;
// Mês começando no dia do salário: as abas montam, o período aparece e o mês atual segue o dia escolhido.
S.settings.prefs.financeMonthStartDay = 5;
ui.finMonth = "";
const { financeMonthOf } = await import("../src/js/features/finance/period.js");
assert.equal(ui.finMonth, financeMonthOf(day, 5));
ui.finTab = "resumo";
ui.finResumoTab = "geral";
// Sem limites e com mais saída do que entrada, o Resumo diz quanto falta; com a entrada, quanto está livre.
const shortMonth = finResumo().s;
assert.match(shortMonth, /Faltam para fechar o mês/);
assert.doesNotMatch(shortMonth, /ivres até/);
S.finance.tx.push({
  id: "salary",
  type: "in",
  accountId: "b",
  category: "Salário",
  cents: 500000,
  date: day,
  paid: true,
});
const salaryMonth = finResumo().s;
assert.match(salaryMonth, /Livres até 4 de /);
assert.doesNotMatch(salaryMonth, /Faltam para fechar o mês/);
assert.match(finLimites().s, /Quando o seu mês começa/);
for (const tab of ["resumo", "projecao", "categorias", "comparar"]) {
  ui.finReportTab = tab;
  renders(finRel);
}
S.settings.prefs.financeMonthStartDay = 1;
// Código do boleto na fixa: aparece no Resumo, na linha do vencimento. "Vai voltar" saiu do
// Resumo (vai para Gastos, Parte 5); o formulário continua com o modo dividir.
S.finance.recurring = [
  {
    id: "rec-luz",
    type: "out",
    accountId: "b",
    cents: 12000,
    day: 1,
    startYM: day.slice(0, 7),
    category: "Moradia",
    desc: "Luz",
    payCode: "8362 0000",
  },
];
S.finance.tx.push({
  id: "luz",
  type: "out",
  accountId: "b",
  category: "Moradia",
  cents: 12000,
  date: day,
  paid: false,
  recId: "rec-luz",
  desc: "Luz",
});
ui.finMonth = day.slice(0, 7);
const withExtras = finResumo().s;
assert.match(withExtras, /data-action="fin-copy-code"\s+data-id="rec-luz"/);
assert.doesNotMatch(withExtras, /Vai voltar/);
assert.doesNotMatch(withExtras, /fin-back-done/);
// "Vários de uma vez" inline: prévia ao vivo a partir do texto simples (nome + valor, data de hoje).
ui.finBulkOpen = true;
ui.finBulkText = "Padaria 28,50\nTransporte 18,00";
const bulkSummary = finResumo().s;
assert.match(bulkSummary, /2 gastos · R\$\s46,50/);
assert.match(bulkSummary, /Lançar 2 itens/);
assert.match(bulkSummary, /data-action="fin-bulk-apply"/);
ui.finBulkOpen = false;
ui.finBulkText = "";
const { createFinanceDialogViews } =
  await import("../src/js/features/finance/dialogs.js");
const { dlgWrap, dlgField, closeBtn } =
  await import("../src/js/app/dialogs.js");
const financeView = await import("../src/js/app/finance-view.js");
const { categoryMatch, topCategoryNames } =
  await import("../src/js/app/state.js");
const { catInfo } = await import("../src/js/app/state-categories.js");
const { expenseTitle, money } = await import("../src/js/app/shell.js");
const views = createFinanceDialogViews({
  ui,
  S,
  topCategoryNames,
  categoryMatch,
  accountOptionLabel: financeView.accountOptionLabel,
  accById: financeView.accById,
  isCredit: financeView.isCredit,
  expenseTitle,
  categoryInfo: catInfo,
  recById: (id) => S.finance.recurring.find((r) => r.id === id),
  today,
  dlgWrap,
  dlgField,
  closeBtn,
  anticipationCandidates: () => [],
  money,
  accName: financeView.accName,
});
ui.dlg = {
  type: "tx",
  d: {
    kind: "out",
    amount: "90,00",
    desc: "",
    tags: "",
    category: "Alimentação",
    accountId: "b",
    date: day,
    settledDate: day,
    paid: true,
    repeat: "none",
    times: "2",
    backMode: "split",
    backPeople: "3",
    backFrom: "",
  },
};
const splitForm = String(views.transaction().s);
assert.match(splitForm, /Alguém vai te devolver\?/);
assert.match(
  splitForm,
  /Cada pessoa paga <span class="money"[^>]*>R\$\s30,00<\/span>\. Voltam <span class="money"[^>]*>R\$\s60,00<\/span> para você/u,
);
ui.dlg.d.repeat = "parcel";
assert.doesNotMatch(String(views.transaction().s), /Alguém vai te devolver/);
ui.dlg = null;
// O botão de marcar como pago fica na mesma linha do lançamento no celular: a linha .fr não pode quebrar.
const { readFileSync } = await import("node:fs");
const financeCss = readFileSync(
  new URL("../src/css/pages/finance.css", import.meta.url),
  "utf8",
);
for (const rule of financeCss.matchAll(/(?:^|\n)\s*\.fr\s*\{([^}]*)\}/g)) {
  assert.doesNotMatch(
    rule[1],
    /flex-wrap:\s*wrap/,
    "a linha do lançamento não quebra o botão de pago para baixo",
  );
}
console.log("finance views ok");
process.exit(0);
