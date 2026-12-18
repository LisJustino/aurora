// Listas de compras: quantidade separada do texto ("queijo 300g") e seções automáticas pelo nome do item.
// Funções puras; a quantidade continua guardada no próprio texto do item.

const UNIT = '(?:kg|g|mg|l|ml|un|unid(?:ades?)?|pct|pacotes?|cx|caixas?|latas?|garrafas?|rolos?|dz|d[úu]zias?|x)';
const NUMBER = '\\d+(?:[.,]\\d+)?';
// Número sem unidade só vale até 99 ("livro 1984" não é quantidade).
const END = new RegExp(`^(.*\\S)\\s+(${NUMBER}\\s*${UNIT}|\\d{1,2}|meia\\s+d[úu]zia|uma\\s+d[úu]zia)$`, 'iu');
const START = new RegExp(`^(${NUMBER}\\s*${UNIT}|\\d{1,2})\\s+(\\D.*)$`, 'iu');

export function splitListQuantity(title) {
  const text = String(title || '')
    .trim()
    .replace(/\s+/g, ' ');
  const end = END.exec(text);
  if (end) return { name: end[1], qty: end[2] };
  const start = START.exec(text);
  if (start) return { name: start[2], qty: start[1] };
  return { name: text, qty: '' };
}

export function joinListQuantity(name, qty) {
  return `${String(name || '').trim()} ${String(qty || '').trim()}`.replace(/\s+/g, ' ').trim();
}

const norm = (value) =>
  String(value || '')
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

// Ordem em que as seções aparecem (a ordem de um mercado comum).
export const LIST_SECTIONS = Object.freeze([
  [
    'Hortifrúti',
    'alface banana batata cebola alho tomate cenoura limao laranja maca mamao uva morango abacate abobrinha brocolis couve pepino pimentao fruta verdura legume salsinha cebolinha manga melancia melao abacaxi mandioca beterraba repolho rucula espinafre gengibre',
  ],
  ['Padaria', 'pao paes bolo torrada bisnaguinha croissant broa rosca'],
  [
    'Carnes e peixes',
    'carne frango peixe file alcatra patinho linguica bacon salsicha costela peito coxa sobrecoxa camarao atum salmao tilapia hamburguer moida',
  ],
  [
    'Frios e laticínios',
    'leite queijo iogurte manteiga requeijao presunto mussarela muçarela peito-de-peru creme nata ovo ovos margarina ricota coalhada',
  ],
  [
    'Mercearia',
    'arroz feijao macarrao azeite oleo acucar sal cafe farinha aveia granola biscoito bolacha molho extrato milho ervilha lentilha grao cereal achocolatado tempero vinagre fuba tapioca chocolate mel geleia amendoim castanha',
  ],
  ['Bebidas', 'agua suco refrigerante cerveja vinho cha energetico kombucha'],
  [
    'Limpeza',
    'detergente sabao amaciante desinfetante agua-sanitaria alvejante esponja vassoura rodo saco lixo multiuso limpador pano',
  ],
  [
    'Higiene',
    'shampoo xampu condicionador sabonete pasta escova fio-dental desodorante absorvente papel-higienico papel algodao cotonete fralda lenco hidratante protetor',
  ],
]);
const SECTION_WORDS = LIST_SECTIONS.map(([section, words]) => [section, new Set(norm(words).split(/\s+/))]);
export const OTHER_SECTION = 'Outros';

export function listItemSection(title) {
  const words = norm(splitListQuantity(title).name)
    .split(/[^a-z0-9-]+/)
    .filter(Boolean);
  const joined = words.join('-');
  for (const [section, set] of SECTION_WORDS) {
    if (
      words.some((word) => set.has(word) || set.has(word.replace(/s$/, ''))) ||
      [...set].some((w) => w.includes('-') && joined.includes(w))
    )
      return section;
  }
  return OTHER_SECTION;
}

// Agrupa os itens por seção só quando a lista tem cara de lista de compras (2 seções conhecidas e 4 itens ou mais).
export function groupListSections(items) {
  const withSection = items.map((item) => ({ item, section: listItemSection(item.title) }));
  const known = new Set(withSection.map(({ section }) => section).filter((section) => section !== OTHER_SECTION));
  if (items.length < 4 || known.size < 2) return null;
  const order = [...LIST_SECTIONS.map(([section]) => section), OTHER_SECTION];
  return order
    .map((section) => ({
      section,
      items: withSection.filter((entry) => entry.section === section).map(({ item }) => item),
    }))
    .filter((group) => group.items.length);
}
