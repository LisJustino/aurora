// O que dá para achar na busca além do que a pessoa guardou. `title` troca o nome da tela pelo que se procura.
import { isAreaOn } from '../features/cycle/access.js';
import { hrefOf, screenOf } from './navigation.js';

const YEARS = '2026 2027';

/** `id` é uma tela do menu. O resto diz onde fica. `words` são outros nomes para a mesma coisa, sem acento. */
const PAGES = [
  { id: 'calendario', words: 'mes semana dia agenda' },
  { id: 'listas', words: 'compras' },
  { id: 'ano', words: `metas promessas ${YEARS}` },
  { id: 'mes', words: 'financas dinheiro gastos relatorio sobra' },
  {
    title: 'Lançamentos',
    words: 'extrato movimentacoes',
    icon: 'cash-coin',
    href: '/financas?tela=extrato',
    area: 'finances',
  },
  { id: 'contas', words: 'banco saldo' },
  {
    title: 'Trazer extrato',
    words: 'ofx csv importar banco',
    icon: 'file-earmark-arrow-down',
    href: '/financas?tela=extrato',
    area: 'finances',
  },
  {
    title: 'Fatura do cartão',
    words: 'limite parcelas',
    icon: 'credit-card',
    href: '/financas?tela=cartoes',
    area: 'finances',
  },
  { id: 'planos', words: 'objetivos fixos todo mes orcamento limite' },
  {
    title: 'MEI',
    words: 'das teto declaracao empresa faturamento',
    icon: 'briefcase',
    href: '/financas?tela=mei',
    area: 'finances',
  },
  { id: 'habitos', words: 'rotina' },
  { id: 'diario', words: 'humor' },
  {
    id: 'ciclo',
    words: 'periodo menstruacao sintoma gravidez engravidar menopausa pilula consulta resumo pdf',
  },
  { id: 'ajustes', title: 'Tema claro ou escuro', words: 'aparencia noite cor ajustes', icon: 'moon-stars' },
  { id: 'lembretes', words: 'avisos notificacao' },
  { id: 'agenda', words: 'calendario' },
  {
    id: 'preferencias',
    title: 'Esconder valores',
    words: 'borrar saldo privacidade preferencias semana',
    icon: 'eye-slash',
  },
  { id: 'categorias', words: 'nome limite gasto' },
  { id: 'acessibilidade', words: 'tamanho texto letra fonte maior contraste movimento links espaco leitura vibrar' },
  { id: 'dados', title: 'Baixar meus dados', words: 'exportar backup planilha restaurar' },
  { id: 'lixeira', words: 'apagado' },
  { id: 'novidades', words: 'mudou versao' },
  { id: 'perfil', words: 'nome foto email sair genero peso' },
  { id: 'apagar', words: 'excluir encerrar' },
  { id: 'semana', words: 'revisao retrospectiva preparar' },
  { id: 'ajuda', title: 'Enviar sugestão', words: 'ideia opiniao problema erro ajuda contato pix cvv termos' },
  { id: 'virada', words: `${YEARS} retrospectiva metas promessas` },
];

/** @param {{ areas: any, profile: any }} settings */
export const pagesFor = ({ areas, profile }) =>
  PAGES.map((page) => {
    const screen = page.id ? screenOf(page.id) : page;
    return { ...screen, ...page, href: page.id ? hrefOf(page.id) : page.href };
  }).filter(({ area }) => !area || isAreaOn(areas, area, profile));
