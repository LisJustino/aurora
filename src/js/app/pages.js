// O que dá para achar na busca além do que a pessoa guardou. `title` troca o nome da tela pelo que se procura.
import { isAreaOn } from '../features/cycle/access.js';
import { hrefOf, screenOf } from './navigation.js';

const YEARS = '2026 2027';

/** `id` é a tela que abre. O resto troca o que ela diz de si. `words` são outros nomes para ela, sem acento. */
const PAGES = [
  { id: 'calendario', words: 'mes semana dia agenda' },
  { id: 'listas', words: 'compras' },
  { id: 'ano', words: `metas promessas ${YEARS}` },
  { id: 'mes', words: 'financas dinheiro sobra' },
  { id: 'gastos', words: 'relatorio categorias limite' },
  { id: 'lancamentos', words: 'extrato movimentacoes', area: 'finances' },
  { id: 'contas', words: 'banco saldo' },
  { id: 'extrato', words: 'ofx csv importar banco', area: 'finances' },
  { id: 'fatura', title: 'Fatura do cartão', words: 'limite parcelas', area: 'finances' },
  { id: 'planos', words: 'objetivos fixos todo mes orcamento limite' },
  { id: 'mei', words: 'das teto declaracao empresa faturamento' },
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
  PAGES.map((page) => ({ ...screenOf(page.id), ...page, href: hrefOf(page.id) })).filter(
    ({ area }) => !area || isAreaOn(areas, area, profile),
  );
