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
  { id: 'acessibilidade', title: 'Tema claro ou escuro', words: 'aparencia noite cor ajustes', icon: 'moon-stars' },
  { id: 'lembretes', title: 'Lembretes', words: 'avisos notificacao' },
  { id: 'lembretes', title: 'Agenda Google', words: 'calendario', icon: 'calendar3' },
  {
    id: 'dados',
    title: 'Esconder valores',
    words: 'borrar saldo privacidade',
    icon: 'eye-slash',
  },
  { id: 'categorias', words: 'nome limite gasto' },
  {
    id: 'acessibilidade',
    title: 'Acessibilidade',
    words: 'tamanho texto letra fonte maior contraste movimento links espaco leitura vibrar',
  },
  { id: 'acessibilidade', title: 'A semana começa', words: 'domingo segunda preferencias', icon: 'calendar3' },
  { id: 'dados', title: 'Bloquear o app', words: 'senha digital face seguranca', icon: 'lock' },
  { id: 'partes', title: 'O que aparece', words: 'areas menu ordem esconder ligar desligar lua' },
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
