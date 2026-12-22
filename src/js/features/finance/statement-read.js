// O que o extrato quer dizer: nome limpo do lugar, categoria provável, banco do arquivo e pagamento de fatura.
const plain = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

// Arquivo de banco brasileiro costuma vir em Windows-1252; lido como UTF-8, "CARTÃO" viraria "CART�O".
export function decodeStatement(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

const PERSON_PREFIX =
  /^(?:transfer[eê]ncia|transf|pix|ted|doc)(?:\s*[-:]?\s*(?:pix|enviad[ao]|recebid[ao]|transf|transfer[eê]ncia|pel[ao]|por|qr\s*code|qrs|des|rem|est[aá]tico|din[aâ]mico))*(?=[\s:-]|$)[\s:-]*/i;
const STORE_PREFIX =
  /^(?:(?:compra|pagamento|pagto|pgto|pag)(?:\s+(?:com|no|na|de|do|em|via))*\s*(?:cart[aã]o|d[eé]bito|cr[eé]dito|deb|boleto|t[ií]tulo|conta|conv[eê]nio|nupay|elo|visa|master(?:card)?|mc|efetuad[oa]|aprovad[oa]|nacional)(?:\s+(?:com|no|na|de|do|em|via|cart[aã]o|d[eé]bito|cr[eé]dito|deb|elo|visa|master(?:card)?|mc|nupay|efetuad[oa]|aprovad[oa]|nacional))*(?=[\s:-]|$)[\s:-]*|(?:rshop|pay|int pag tit|debito automatico|d[eé]b(?:ito)?\.? aut(?:om[aá]tico)?\.?)[\s:-]+)/i;
const PROCESSOR =
  /^(?:pag\s*\*|mp\s*\*|mercadopago\s*\*|picpay\s*\*|ifd\s*\*|ec\s*\*|pg\s*\*|sumup\s*\*|stone\s*\*|dl\s*\*)\s*/i;
const SMALL_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na']);

const tidy = (text) =>
  text
    .replace(/["']/g, ' ')
    .replace(/\bcp\s*:?\s*\d+\s*-\s*/i, '')
    .replace(/^\s*(?:no\s+)?estabelecimento\s+/i, '')
    // Datas, horas, documentos e números compridos não fazem parte do nome.
    .replace(/\b\d{2}\/\d{2}(?:\/\d{2,4})?\b/g, ' ')
    .replace(/\b\d{2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/\b\d{6,}\b/g, ' ')
    .replace(/\s\*|\*\s/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:*-]+|[\s:*-]+$/g, '');
const titleCase = (text) =>
  /\p{Ll}/u.test(text)
    ? text
    : text
        .toLocaleLowerCase('pt-BR')
        .split(' ')
        .map((word, index) =>
          index && SMALL_WORDS.has(word)
            ? word
            : word.replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase('pt-BR')),
        )
        .join(' ');

// "Compra no débito - PADARIA PAO QUENTE" vira "Padaria Pao Quente"; "Pix enviado - MARIA" vira "Pix: Maria".
export function cleanStatementName(raw) {
  // Depois do nome alguns bancos põem CPF, banco, agência e conta.
  const source = String(raw || '')
    .split(/\s-\s(?=[•*\d.]{3,}|ag[eê]ncia)/i)[0]
    .replace(/\s+/g, ' ')
    .trim();
  if (isCardPayment(source)) return titleCase(tidy(source)) || source;
  const person = source.replace(PERSON_PREFIX, '');
  if (person !== source) {
    const name = titleCase(tidy(person));
    return name ? `Pix: ${name}`.replace(/^Pix/, /^\s*(?:ted|doc)\b/i.test(source) ? 'Transferência' : 'Pix') : source;
  }
  const store = titleCase(tidy(tidy(source).replace(STORE_PREFIX, '').replace(PROCESSOR, '')));
  return store.length >= 2 ? store : source;
}
// Mesmo lugar em dias diferentes: sem números de loja, parcela ou acento.
export const statementPlaceKey = (name) =>
  plain(name)
    .replace(/\bparcela\b/g, ' ')
    .replace(/[^a-z\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const isCardPayment = (text) =>
  /\b(?:pagamento|pagto|pgto|pag|deb(?:ito)?)\b.*\bfatura\b|\bfatura\b.*\b(?:paga|cartao)\b|\bpagamento (?:de |do )?cartao(?: de credito)?$/.test(
    plain(text).trim(),
  );
// Na fatura, a linha que diz que a fatura anterior foi paga.
export const isPaymentReceived = (text) =>
  /\bpagamento (?:recebido|efetuado|de fatura|em )|\bpagamento$|\bpgto\b|\bdebito automatico\b/.test(
    plain(text).trim(),
  );

// [frase, categoria, subcategoria]. A ordem importa: o mais específico vem antes.
const OUT = [
  ['ifood|ifd|rappi|ze delivery|aiqfome|delivery', 'Alimentação', 'Delivery'],
  ['uber eats', 'Alimentação', 'Delivery'],
  ['uber|99 ?app|99 ?pop|99 ?tecnologia|cabify|indrive', 'Transporte', ''],
  ['posto|auto ?posto|ipiranga|petrobras|combustivel|gasolina|abastec\\w*', 'Transporte', 'Combustível'],
  ['estacionamento|estapar|zona azul|indigo', 'Transporte', 'Estacionamento'],
  ['metro|cptm|sptrans|bilhete unico|onibus|brt|metrorio|supervia', 'Transporte', 'Transporte público'],
  ['pedagio|sem parar|veloe|conectcar|taggy|ipva|detran|licenciamento', 'Transporte', ''],
  ['oficina|autopecas|auto pecas|borracharia|lava ?jato|lava ?rapido', 'Transporte', 'Manutenção'],
  ['farmac\\w*|drogaria|drogasil|droga ?raia|raia|pague menos|panvel|drog\\w*', 'Saúde', 'Medicamentos'],
  ['unimed|hapvida|amil|sulamerica saude|notredame|plano de saude', 'Saúde', 'Plano de saúde'],
  ['laboratorio|fleury|dasa|exame\\w*', 'Saúde', 'Exames'],
  ['clinica|hospital|medic\\w*|consulta\\w*|dentista|odonto\\w*|psicolog\\w*|consultorio', 'Saúde', 'Consultas'],
  [
    'netflix|spotify|disney|hbo ?max|hbo|globoplay|prime video|primevideo|deezer|paramount|youtube|crunchyroll',
    'Assinaturas',
    'Streaming',
  ],
  [
    'apple com bill|google|icloud|microsoft|adobe|canva|dropbox|playstation|xbox|nintendo',
    'Assinaturas',
    'Aplicativos',
  ],
  ['aluguel|quintoandar|imobiliaria', 'Moradia', 'Aluguel'],
  ['condominio', 'Moradia', 'Condomínio'],
  [
    'energia|enel|cemig|copel|cpfl|light servicos|equatorial|energisa|celesc|coelba|neoenergia|sabesp|copasa|sanepar|cedae|embasa|saneamento|comgas|ultragaz|liquigas|internet|vivo|claro|tim|oi|telefonica|net servicos|iptu',
    'Moradia',
    'Contas da casa',
  ],
  ['leroy|telhanorte|material de construcao|materiais de construcao|c ?& ?c', 'Moradia', 'Manutenção'],
  ['academia|smart ?fit|bluefit|bio ritmo|gympass|wellhub|totalpass|crossfit|pilates', 'Cuidados pessoais', 'Academia'],
  ['salao|cabeleirei\\w*|barbearia|manicure|estetica|boticario|natura|sephora|avon', 'Cuidados pessoais', 'Beleza'],
  ['escola|faculdade|universidade|colegio|mensalidade', 'Educação', 'Mensalidade'],
  ['curso\\w*|udemy|alura|hotmart|coursera|wizard|cna', 'Educação', 'Cursos'],
  ['papelaria|kalunga|livraria|livro\\w*', 'Educação', 'Material escolar'],
  ['airbnb|booking|decolar|latam|gol linhas|azul linhas|hotel|pousada|hoteis|123milhas|passagem', 'Lazer', 'Viagens'],
  ['cinema|cinemark|cinepolis|ingresso\\w*|sympla|eventim|ticketmaster|teatro|show', 'Lazer', 'Eventos'],
  ['steam|parque|clube', 'Lazer', ''],
  ['renner|riachuelo|c ?& ?a|zara|shein|marisa|hering|calcados|centauro|netshoes|dafiti|roupas?', 'Compras', 'Roupas'],
  ['kabum|fast ?shop|casas bahia|ponto frio|apple', 'Compras', 'Eletrônicos'],
  ['tok ?stok|madeira ?madeira|mobly|camicado|ikea', 'Compras', 'Casa'],
  [
    'amazon|mercado ?livre|mercadolivre|shopee|aliexpress|magalu|magazine luiza|americanas|havan|temu|shopping|daiso',
    'Compras',
    '',
  ],
  ['hortifruti\\w*|feira|sacolao|quitanda', 'Alimentação', 'Feira'],
  [
    'super\\s?mercad\\w*|hipermercado|mercado(?! ?pago)|mercadinho|mercearia|carrefour|assai|atacad\\w*|pao de acucar|extra|dia brasil|sams club|zaffari|bistek|angeloni|condor|muffato|guanabara|prezunic|bretas|st marche|acougue|emporio',
    'Alimentação',
    'Mercado',
  ],
  [
    'padaria|panificadora|confeitaria|restaurante|lanchonete|lanches?|pizz\\w*|burg\\w*|cafe|cafeteria|cafeteira|bar|churrascaria|sushi|sorvete\\w*|acai|mc ?donald\\w*|mcdonalds|bk|subway|starbucks|outback|habibs|espetinho|bistro',
    'Alimentação',
    'Restaurante',
  ],
];
const IN = [
  ['salario\\w*|folha|proventos|remuneracao|vencimentos', 'Salário', 'Salário mensal'],
  ['rendimento\\w*|juros|dividendo\\w*|resgate|remuneracao aplic\\w*|cashback', 'Rendimentos', ''],
  ['reembolso|estorno|devolucao|restituicao', 'Reembolso', ''],
];
const compile = (rules) =>
  rules.map(([words, ...target]) => [new RegExp(`(?:^|[^a-z0-9])(?:${words})(?![a-z0-9])`), ...target]);
const RULES = { out: compile(OUT), in: compile(IN) };

// Só responde quando reconhece o lugar; quem chama decide o que fazer com o resto.
export function keywordCategory(text, kind, names) {
  const source = plain(text);
  for (const [pattern, category, subcategory] of RULES[kind] || []) {
    if (!pattern.test(source)) continue;
    const find = (name) => names.find((item) => plain(item) === plain(name));
    const found = (subcategory && find(`${category} > ${subcategory}`)) || find(category);
    if (found) return found;
  }
  return '';
}

const BANK_CODES = {
  '0260': 'nubank',
  '0341': 'itau',
  '0237': 'bradesco',
  '0001': 'banco_do_brasil',
  '0033': 'santander',
  '0104': 'caixa',
  '0077': 'inter',
  '0336': 'c6',
  '0380': 'picpay',
  '0323': 'mercado_pago',
  '0748': 'sicredi',
  '0756': 'sicoob',
};
// De qual banco é o OFX e se é conta ou fatura. CSV não diz: volta vazio.
export function statementOrigin(text) {
  const source = String(text || '');
  const code = /<(?:BANKID|FID)>\s*(\d{1,4})\s*(?=[<\r\n]|$)/i.exec(source)?.[1];
  return {
    bank: (code && BANK_CODES[code.padStart(4, '0')]) || '',
    card: /<(?:CREDITCARDMSGSRSV1|CCSTMTRS|CCACCTFROM)>/i.test(source),
  };
}
export function pickStatementAccount(accounts, { bank, card }, isCredit) {
  const sameKind = accounts.filter((account) => isCredit(account) === card);
  return (
    (bank && sameKind.find((account) => account.bank === bank)) ||
    (bank && accounts.find((a) => a.bank === bank && !card)) ||
    sameKind[0] ||
    accounts[0]
  );
}
