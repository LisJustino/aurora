import { formatMoneyInput, parseMoney } from '../../utils/currency.js';
import { h, raw } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import { pk, shiftMonth, shortDate, ymLabel } from '../../utils/dates.js';
import { accountBalance, cardInfo, creditPurchaseLimitImpact, invoiceDueDate } from './calculations.js';
import { bulkRowCount, bulkRowInstallmentCents, MAX_BULK_LINES } from './bulk-entry.js';
import { extractFinanceTags, parseTagsInput } from './quick-entry.js';
import { splitBack } from './extras.js';

// Categorias em ordem alfabética; "Outros" fica sempre por último.
const isOthersName = (name) => /^outros?$/i.test(String(name).trim());
function sortCategoryNames(items, nameOf = (item) => item) {
  return [...items].sort((a, b) => {
    const aLast = isOthersName(nameOf(a));
    const bLast = isOthersName(nameOf(b));
    if (aLast !== bLast) return aLast ? 1 : -1;
    return String(nameOf(a)).localeCompare(String(nameOf(b)), 'pt-BR', { sensitivity: 'base' });
  });
}

// Texto de "Dividir": quanto cada pessoa paga e quanto volta para quem pagou.
export function renderSplitPreview(d, money) {
  const total = parseMoney(d.amount),
    people = Number(d.backPeople);
  if (!(total > 0) || !Number.isInteger(people) || people < 2 || people > 20)
    return h`<p class="fine">Informe o valor e quantas pessoas, contando você (de 2 a 20).</p>`;
  const back = splitBack(total, people);
  return h`<p class="fine">Cada pessoa paga ${money(Math.floor(total / people))}. Voltam ${money(back)} para você.</p>`;
}

export function renderCreditCardLimitPreview(card, finance, d, { todayIso, money }) {
  if (!card || card.type !== 'credit' || d.id || d.kind !== 'out') return h``;
  const info = cardInfo(finance, card, todayIso, {
    shiftMonth,
    parseDate: pk,
    accountBalance: (account) => accountBalance(account, finance.tx),
  });
  const amountCents = parseMoney(d.amount || '');
  const impact = creditPurchaseLimitImpact(card, info, {
    amountCents,
    repeat: d.repeat,
    times: Number(d.times),
    currentInstallment: Number(d.currentInstallment),
    amountMode: d.installmentAmountMode || 'total',
    date: d.date,
    shiftMonth,
    parseDate: pk,
  });
  if (!impact) {
    if (!card.limitCents) return h``;
    return h`<div id="tx-card-limit-preview" class="tx-card-limit-preview full" aria-live="polite">
      <b>Limite disponível: ${money(info.avail ?? 0)} de ${money(card.limitCents)}</b>
      <small>Compras parceladas comprometem o valor total restante no limite agora e entram mês a mês na fatura.</small>
    </div>`;
  }
  const invoiceDue = invoiceDueDate(card, impact.firstInvoiceMonth, shiftMonth);
  // A data de pagamento ajuda a escolher o melhor dia de compra.
  const invoiceLabel = `${ymLabel(impact.firstInvoiceMonth)}${invoiceDue ? `, que vence em ${shortDate(invoiceDue)}` : ''}`;
  const headline = impact.isParcel
    ? h`Consome ${money(impact.committedCents)} do limite agora (${impact.installmentsToCreate}× de ${money(impact.firstParcelCents)})`
    : h`Entra na fatura de ${invoiceLabel} (${money(impact.committedCents)})`;
  const detail = impact.exceedsLimit
    ? h`${impact.isParcel ? `1ª parcela na fatura de ${invoiceLabel} · ` : ''}Ultrapassa o limite disponível (${money(info.avail ?? 0)}) em ${money(impact.overLimitCents)}.`
    : impact.hasLimit
      ? h`${impact.isParcel ? `1ª parcela na fatura de ${invoiceLabel} · ` : ''}Restará ${money(impact.nextAvailCents)} de limite disponível.`
      : impact.isParcel
        ? h`1ª parcela na fatura de ${invoiceLabel} · total em aberto no cartão passa a ${money(impact.nextUsedCents)}.`
        : h`Total em aberto no cartão passa a ${money(impact.nextUsedCents)}.`;
  return h`<div id="tx-card-limit-preview" class="tx-card-limit-preview full${impact.exceedsLimit ? ' is-over' : ''}"
    role="${impact.exceedsLimit ? 'alert' : 'status'}" aria-live="polite">
    <b>${headline}</b>
    <small>${detail}</small>
  </div>`;
}

const BULK_EXAMPLE = [
  { label: 'Despesa única', text: 'Mercado - 230,50 - dia 15/12 - categoria alimentação' },
  {
    label: 'Despesa fixa mensal',
    text: 'iCloud - 50,00 - fixa mensal - dia 04/12 - categoria assinaturas - subcategoria nuvem',
  },
  {
    label: 'Compra parcelada',
    text: 'Casas Bahia - 87,76 - parcelado - parcela 2/90 - dia 07/12 - categoria compras - valor da parcela',
  },
];

function bulkRowSummary(row) {
  if (row.repeat === 'fixed')
    return `Fixa mensal · todo dia ${Number(row.date.slice(8, 10))}, a partir de ${shortDate(row.date)}`;
  if (row.repeat === 'parcel') {
    const count = bulkRowCount(row);
    return `Parcelada ${row.currentInstallment}/${row.totalInstallments} · ${count} ${count === 1 ? 'parcela' : 'parcelas'} a partir de ${shortDate(row.date)}`;
  }
  return shortDate(row.date);
}

export function createFinanceDialogViews(dependencies) {
  const {
    ui,
    S,
    topCategoryNames,
    categoryMatch,
    accountOptionLabel,
    accById,
    isCredit,
    expenseTitle,
    categoryInfo,
    recById,
    today,
    dlgWrap,
    dlgField,
    closeBtn,
    anticipationCandidates,
    money,
    accName,
  } = dependencies;
  return { transaction, bulk };

  function transaction() {
    const d = ui.dlg.d,
      accs = S.finance.accounts,
      edit = !!d.id,
      tr = d.kind === 'tr',
      acc = accById(d.accountId);
    const canContinue = !edit && ['out', 'in', 'tr'].includes(d.kind);
    const categoryKind = d.kind === 'in' ? 'in' : 'out';
    const categorySelection = categoryMatch(categoryKind, d.category);
    const categoryParent = categorySelection?.category.name || d.category || topCategoryNames(categoryKind)[0] || '';
    const categoryParents = topCategoryNames(categoryKind);
    const parentOptions = sortCategoryNames(
      categoryParents.includes(categoryParent) ? categoryParents : [categoryParent, ...categoryParents],
    );
    const selectedParent = categoryMatch(categoryKind, categoryParent)?.category;
    const subcategories = sortCategoryNames(selectedParent?.subcategories || [], (item) => item.name);
    const selectedSubcategory = categorySelection?.subcategory?.name || '';
    const originalDate = S.finance.tx.find((item) => item.id === d.id)?.date;
    const canAnticipate = !!d.groupId && anticipationCandidates(d.groupId, originalDate).length > 0;
    const seriesSize = d.groupId ? S.finance.tx.filter((item) => item.groupId === d.groupId).length : 0;
    const hasInstallmentInterest = d.kind === 'out' && (edit ? !!d.groupId : d.repeat === 'parcel');
    const amountLabel =
      d.repeat === 'parcel'
        ? d.installmentAmountMode === 'installment'
          ? 'Valor de cada parcela'
          : 'Valor total da compra'
        : 'Valor';
    const kinds = [
      ['out', 'Despesa'],
      ['in', 'Receita'],
      ['tr', 'Transferência'],
    ];
    const cards = accs.filter(isCredit);
    const wallets = accs.filter((account) => !isCredit(account));
    const accountOption = (account) =>
      h`<option class="user-value" value="${account.id}" ${account.id === d.accountId ? raw('selected') : ''}>${accountOptionLabel(account)}</option>`;
    const formSection = (label) => h`<h3 class="finance-form-section full">${label}</h3>`;
    return dlgWrap(
      h`<div class="head head-nowrap"><h2
        id="dt">${edit ? 'Editar lançamento' : 'Novo lançamento'}</h2>${closeBtn}</div>
    ${
      d.recId && recById(d.recId)
        ? h`<div class="notice">${icon('repeat', 18)}<span
      class="small grow">Faz parte de uma fixa mensal. Mudar aqui afeta só este mês.</span><button type="button"
      class="btn sm" data-action="rec-edit" data-id="${d.recId}">Editar fixa</button></div>`
        : ''
    }
    <div class="seg finance-transaction-type" role="group"
      aria-label="Tipo de lançamento">${kinds.map(
        ([k, l]) => h`<button type="button" aria-pressed="${d.kind === k}"
      data-action="tx-kind" data-k="${k}">${l}</button>`,
      )}</div>
    ${
      edit
        ? ''
        : h`<button type="button" class="btn ghost sm" data-action="tx-bulk">${icon('list', 15)}Cadastrar vários</button>`
    }
    <form id="dlgform" class="form" data-form="dlg-tx">
      ${formSection('Detalhes do lançamento')}
      ${dlgField(
        h`${amountLabel} (<span class="money">R$</span>)`,
        h`<input id="f0" class="amt-in money-input"
        type="text" inputmode="decimal" data-dlg="amount" value="${formatMoneyInput(d.amount)}" placeholder="00,00"
        required autocomplete="off">`,
        'full',
      )}
      ${
        hasInstallmentInterest
          ? dlgField(
              h`Juros desta parcela (<span class="money">R$</span>)`,
              h`<input
        class="money-input" type="text" inputmode="decimal" data-dlg="interest"
        value="${formatMoneyInput(d.interest || '')}" placeholder="00,00" autocomplete="off">`,
              'full',
            )
          : ''
      }
      ${
        !edit && hasInstallmentInterest
          ? h`<p
        class="fine full">Informe zero se não houver juros. O valor é informativo e já está incluído na parcela; as demais podem ser editadas individualmente.</p>`
          : ''
      }
      ${dlgField(
        'Descrição',
        h`<input type="text" data-dlg="desc" value="${d.desc}" maxlength="80"
        placeholder="${tr ? 'Ex.: Reserva do mês' : 'Ex.: Mercado'}" autocomplete="off">`,
        'full',
      )}
      ${
        tr
          ? ''
          : h`${dlgField(
              'Categoria',
              h`<select data-dlg="category">${parentOptions.map((name) => {
                const meta = categoryInfo(categoryKind, name);
                return h`<option class="expense-name" data-icon="${meta.i}" data-color="${meta.c}"
                  value="${name}" ${name === categoryParent ? raw('selected') : ''}>${expenseTitle(name)}</option>`;
              })}<option value="__new">Criar nova categoria…</option></select>`,
              'full',
            )}
        ${dlgField(
          'Subcategoria (opcional)',
          h`<select data-dlg="subcategory"><option
            value="" ${selectedSubcategory ? '' : raw('selected')}>Sem subcategoria</option>${subcategories.map(
              (subcategory) => {
                const meta = categoryInfo(categoryKind, `${categoryParent} > ${subcategory.name}`);
                return h`<option class="expense-name" data-icon="${meta.i}" data-color="${meta.c}"
                value="${subcategory.name}" ${subcategory.name === selectedSubcategory ? raw('selected') : ''}>${expenseTitle(subcategory.name)}</option>`;
              },
            )}<option value="__new">Criar subcategoria…</option></select>`,
          'full',
        )}`
      }
      ${
        tr
          ? h`<p class="small muted full">Use para mover dinheiro entre as suas próprias contas. Para pagar ou enviar a outra pessoa, escolha Despesa.</p>`
          : ''
      }
      ${formSection(tr ? 'Suas contas' : 'Onde e quando')}
      ${dlgField(
        tr ? 'Sai de' : d.kind === 'in' ? 'Entra em' : cards.length ? 'Conta ou cartão' : 'Conta',
        h`<select data-dlg="accountId">${
          tr || !cards.length || !wallets.length
            ? accs.map(accountOption)
            : h`<optgroup label="Contas">${wallets.map(accountOption)}</optgroup><optgroup label="Cartões">${cards.map(accountOption)}</optgroup>`
        }</select>`,
      )}
      ${
        tr
          ? dlgField(
              'Vai para',
              h`<select
        data-dlg="toAccountId">${accs
          .filter((a) => a.id !== d.accountId)
          .map(
            (a) => h`<option class="user-value"
        value="${a.id}" ${a.id === d.toAccountId ? raw('selected') : ''}>${accountOptionLabel(a)}</option>`,
          )}</select>`,
            )
          : dlgField(
              'Data do lançamento',
              h`<input
        type="date" data-dlg="date" value="${d.date}">`,
            )
      }
      ${
        tr
          ? dlgField('Data da transferência', h`<input type="date" data-dlg="date" value="${d.date}">`, 'full')
          : h`<p
        class="fine full">${
          isCredit(acc)
            ? 'No cartão, a data define em qual fatura a compra entra conforme o dia de fechamento.'
            : 'Esta data organiza o lançamento no mês. Se não for hoje, ele começa como pendente.'
        }</p>`
      }
      ${
        !tr && !isCredit(acc)
          ? h`${formSection('Situação do pagamento')}<label
        class="row full tx-settlement-toggle"><input type="checkbox"
        data-dlg="paid" ${d.paid ? raw('checked') : ''}><span
        class="small tx-settlement-toggle-copy"><b>${d.kind === 'in' ? 'Já recebi' : 'Já paguei'}</b><span
        class="muted">${d.kind === 'in' ? 'Desmarque para deixar como "a receber".' : 'Desmarque para deixar como "a pagar".'} Outra data desmarca esta opção automaticamente.</span></span></label>`
          : ''
      }
      ${
        !tr && !isCredit(acc) && d.paid
          ? h`${dlgField(
              d.kind === 'in' ? 'Data do recebimento' : 'Data do pagamento',
              h`<input
        type="date" data-dlg="settledDate" value="${d.settledDate || d.date}" max="${today()}" required>`,
              'full',
            )}<p
        class="fine full">Quando o valor entrou ou saiu da conta. Os relatórios por caixa usam esta data.</p>`
          : ''
      }
      ${
        d.kind === 'out' && (edit ? !d.groupId && !d.recId : d.repeat === 'none')
          ? h`${formSection('Alguém vai te devolver?')}${dlgField(
              'Devolução',
              h`<select data-dlg="backMode"><option
            value="" ${!d.backMode ? raw('selected') : ''}>Ninguém, a despesa é só minha</option><option
            value="back" ${d.backMode === 'back' ? raw('selected') : ''}>Vai voltar uma parte</option><option
            value="split" ${d.backMode === 'split' ? raw('selected') : ''}>Dividir em partes iguais</option></select>`,
              'full',
            )}${
              d.backMode === 'back'
                ? dlgField(
                    h`Quanto volta (<span class="money">R$</span>)`,
                    h`<input type="text" class="amt-in money-input" inputmode="decimal" data-dlg="backAmount"
              value="${formatMoneyInput(d.backAmount || '')}" placeholder="00,00">`,
                  )
                : ''
            }${
              d.backMode === 'split'
                ? dlgField(
                    'Pessoas, contando você',
                    h`<input type="number" min="2" max="20" data-dlg="backPeople" value="${d.backPeople || '2'}"
              inputmode="numeric">`,
                  )
                : ''
            }${
              d.backMode
                ? h`${dlgField(
                    d.backMode === 'split' ? 'Com quem (opcional)' : 'De quem (opcional)',
                    h`<input type="text" data-dlg="backFrom" value="${d.backFrom || ''}" maxlength="60"
              autocomplete="off" class="user-value">`,
                  )}${
                    d.backMode === 'split'
                      ? h`<div id="tx-split-slot" class="full">${renderSplitPreview(d, money)}</div>`
                      : ''
                  }${
                    edit
                      ? h`<label class="row full form-choice-row"><input type="checkbox" data-dlg="backDone" ${
                          d.backDone ? raw('checked') : ''
                        }><span class="small"><b>Já voltou</b></span></label>`
                      : ''
                  }`
                : ''
            }`
          : ''
      }
      ${
        canAnticipate
          ? h`<div class="notice full"><span
        class="small grow">Você pode marcar as parcelas futuras desta série como antecipadas.</span><button
        type="button" class="btn sm" data-action="tx-anticipate-open">Antecipar parcelas</button></div>`
          : ''
      }
      ${
        edit && d.groupId
          ? h`${formSection('Parcelamento')}${dlgField(
              'Número desta parcela',
              h`<input type="number" data-dlg="currentInstallment" name="currentInstallment" min="1" max="60" value="${d.currentInstallment || '1'}" inputmode="numeric">`,
            )}${dlgField(
              'Total de parcelas da compra',
              h`<input type="number" data-dlg="times" name="times" min="2" max="60" value="${d.times}"
          inputmode="numeric">`,
            )}<p class="fine full finance-installment-help">Esta série tem ${seriesSize} ${seriesSize === 1 ? 'parcela lançada' : 'parcelas lançadas'}. Mudar o número desta parcela renumera todas em volta dela, e a última não pode passar do total. Aumentar o total acrescenta parcelas no fim; diminuir tira as últimas, se ainda estiverem em aberto.</p>`
          : ''
      }
      ${
        !edit && !tr
          ? h`${formSection('Repetição')}${dlgField(
              'Repetir',
              h`<select data-dlg="repeat"><option
            value="none" ${d.repeat === 'none' ? raw('selected') : ''}>Não repetir</option><option
            value="parcel" ${d.repeat === 'parcel' ? raw('selected') : ''}>Parcelado</option><option
            value="fixed" ${d.repeat === 'fixed' ? raw('selected') : ''}>Fixa mensal</option></select>`,
              'full',
            )}${
              d.repeat === 'parcel'
                ? h`<fieldset class="finance-installment-fields full">
        <legend>Configuração das parcelas</legend>
        <p class="fine full finance-installment-help">A data do lançamento acima corresponde à parcela atual. Parcelas anteriores não serão criadas.</p>
        ${dlgField(
          'Número desta parcela',
          h`<input type="number" data-dlg="currentInstallment" min="1" max="60"
          value="${d.currentInstallment || '1'}" inputmode="numeric">`,
        )}
        ${dlgField(
          'Total de parcelas',
          h`<input type="number" data-dlg="times" min="2" max="60" value="${d.times}"
          inputmode="numeric">`,
        )}
        ${dlgField(
          'O valor acima representa',
          h`<select data-dlg="installmentAmountMode"><option
          value="total" ${d.installmentAmountMode !== 'installment' ? raw('selected') : ''}>Valor total da compra</option><option
          value="installment" ${d.installmentAmountMode === 'installment' ? raw('selected') : ''}>Valor de cada parcela</option></select>`,
          'full',
        )}
        <p class="fine full finance-installment-help">${
          d.installmentAmountMode === 'installment'
            ? 'Esse valor será usado em cada parcela.'
            : 'O total será dividido igualmente; eventuais centavos restantes ficam na primeira parcela da série.'
        }</p>
      </fieldset>`
                : ''
            }${
              d.repeat === 'fixed'
                ? h`<p
              class="fine full">Criada todo mês automaticamente, no mesmo dia. Edite ou pause em Fixas, na aba Lançamentos.</p>`
                : ''
            }`
          : ''
      }
      ${(() => {
        const existingTags = [...new Set(S.finance.tx.flatMap((item) => extractFinanceTags(item.desc)))].slice(0, 8);
        const currentTags = new Set(parseTagsInput(d.tags || ''));
        return dlgField(
          'Etiquetas (opcional)',
          h`<input type="text" data-dlg="tags" value="${d.tags || ''}" maxlength="80"
            placeholder="Ex.: #viagem #reembolso" autocomplete="off">${
              existingTags.length
                ? h`<div class="finance-tag-suggestions" role="group" aria-label="Etiquetas existentes">${existingTags.map(
                    (tag) =>
                      h`<button type="button" class="chip finance-tag-chip" data-action="tx-tag-toggle"
                        data-tag="${tag}" aria-pressed="${String(currentTags.has(tag))}">#${tag}</button>`,
                  )}</div>`
                : ''
            }`,
          'full',
        );
      })()}
      ${
        !edit && !tr && isCredit(acc)
          ? h`<div id="tx-card-limit-slot" class="full">${renderCreditCardLimitPreview(acc, S.finance, d, {
              todayIso: today(),
              money,
            })}</div>`
          : ''
      }
    </form>`,
      h`${
        edit
          ? h`<button class="btn danger back" data-action="tx-del-dlg">${icon('trash', 18)}Excluir</button>`
          : canContinue
            ? h`<button class="btn"
        type="submit" form="dlgform" data-action="tx-save-and-another">Salvar e lançar outro</button>`
            : h`<button class="btn back" data-action="dlg-close">Cancelar</button>`
      }<button
        class="btn primary" type="submit" form="dlgform"
        data-action="tx-save">${edit ? 'Salvar' : 'Adicionar'}</button>`,
    );
  }

  function bulk() {
    const d = ui.dlg.d,
      accs = S.finance.accounts;
    if (d.step === 'review') {
      const valid = d.rows.filter((row) => !row.error),
        invalid = d.rows.length - valid.length;
      const chosen = valid.filter((row) => row.on),
        created = chosen.reduce((sum, row) => sum + bulkRowCount(row), 0);
      return dlgWrap(
        h`<div class="head head-nowrap"><h2 id="dt">Confira antes de salvar</h2>${closeBtn}</div>
      <p class="small muted" role="status"
        aria-live="polite">${valid.length} ${valid.length === 1 ? 'linha entendida' : 'linhas entendidas'}${invalid ? h` · <b>${invalid} ${invalid === 1 ? 'precisa' : 'precisam'} de ajuste</b>` : ''}. Marcados: ${chosen.length}${created > chosen.length ? ` (${created} lançamentos ao todo, contando as parcelas)` : ''}.</p>
      <ul class="list imp bulk-entry-list">${d.rows.map((row, index) =>
        row.error
          ? h`<li class="bulk-entry-error"><span class="grow"><b class="ellip user-value">${row.source}</b><span
            class="small bulk-entry-error-text">${icon('alert', 14)} Linha ${row.line}: ${row.error}</span></span></li>`
          : h`<li><label class="row import-row-label"><input type="checkbox"
            data-dlg="rows.${index}.on" ${row.on ? raw('checked') : ''} aria-label="Cadastrar ${row.name}"><span
            class="grow"><b
            class="ellip ${row.kind === 'out' ? 'expense-name' : 'user-value'}">${row.kind === 'out' ? expenseTitle(row.name) : row.name}</b><span
            class="small muted">${bulkRowSummary(row)}</span><span
            class="small muted">${row.categoryPath ? h`${row.kind === 'out' ? expenseTitle(row.categoryPath) : row.categoryPath}${row.createParent ? ' · categoria nova' : row.createChild ? ' · subcategoria nova' : ''}` : 'Sem categoria'}${row.accountId !== d.accountId ? ` · ${accName(row.accountId)}` : ''}${row.dup ? ' · parece já cadastrado (desmarcado)' : ''}</span></span><span
            class="amt ${row.kind}">${row.kind === 'in' ? '+' : '−'}${money(bulkRowInstallmentCents(row))}</span></label></li>`,
      )}</ul>`,
        h`<button type="button" class="btn back" data-action="txbulk-back">Voltar e editar</button><button type="button"
          class="btn primary"
          data-action="txbulk-apply" ${chosen.length ? '' : raw('disabled')}>Cadastrar ${chosen.length ? `(${created})` : ''}</button>`,
      );
    }
    return dlgWrap(
      h`<div class="head head-nowrap"><h2 id="dt">Cadastrar vários de uma vez</h2>${closeBtn}</div>
    <p class="small muted">Escreva um lançamento por linha. Depois, confira as informações antes de salvar.</p>
    <form id="dlgform" class="form" data-form="dlg-txbulk" novalidate>
      ${dlgField(
        'Conta',
        h`<select data-dlg="accountId">${accs.map(
          (a) => h`<option class="user-value"
        value="${a.id}" ${a.id === d.accountId ? raw('selected') : ''}>${accountOptionLabel(a)}</option>`,
        )}</select>`,
        'full',
      )}
      ${dlgField(
        'Lançamentos',
        h`<textarea id="f0" class="bulk-entry-text" data-dlg="text" rows="9" spellcheck="false"
        autocomplete="off" autocapitalize="sentences">${d.text || ''}</textarea>`,
        'full',
      )}
    </form>
    <section class="bulk-entry-examples" aria-label="Exemplos">
      <p class="fine"><b>Exemplos — copie o modelo que precisar e ajuste os dados:</b></p>
      ${BULK_EXAMPLE.map(
        (example) => h`<div class="bulk-entry-example"><span
        class="fine muted">${example.label}</span><code
        class="bulk-entry-example-text user-value">${example.text}</code></div>`,
      )}
    </section>
    <details class="bulk-entry-help">
      <summary>Como montar cada linha</summary>
      <p class="fine">Comece pelo nome e separe os campos com " - ":</p>
      <ul class="fine">
        <li><b>Nome:</b> descreva o lançamento, por exemplo "Mercado".</li>
        <li><b>Valor:</b> use vírgula nos centavos, por exemplo 230,50.</li>
        <li><b>Data:</b> use dia 15/12 ou dia 15. Sem mês, usa o mês atual.</li>
        <li><b>Tipo:</b> escreva "fixa mensal" ou "parcelado" só quando necessário.</li>
        <li><b>Parcelas:</b> use "parcela 2/90" ou "12x". Informe "valor da parcela" ou "valor total".</li>
        <li><b>Categoria:</b> use "categoria alimentação" e, se quiser, "subcategoria mercado". Categorias novas serão criadas.</li>
        <li><b>Conta:</b> use "conta nubank" em uma linha que deve usar outra conta.</li>
        <li><b>Receita:</b> acrescente "receita" quando o lançamento for uma entrada.</li>
      </ul>
      <p class="fine muted">Você pode usar até ${MAX_BULK_LINES} linhas por vez.</p>
    </details>`,
      h`<button type="button" class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary"
        type="submit" form="dlgform">Revisar</button>`,
    );
  }
}
