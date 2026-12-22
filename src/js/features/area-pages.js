// Páginas de Planejar e Cuidados, no mesmo formato de Finanças: uma fileira de abas e, para o que é detalhe,
// página própria com o voltar no alto. O estado (ui) diz qual página está aberta; `areaPageOf` e
// `openAreaPage` traduzem estado e endereço (?tela=...), para o Voltar do celular funcionar.
const page = (id, title, tab, state) => ({ id, title, tab, state });
const ROUTES = {
  planejar: [
    page('semana', 'Semana', '', { planView: 'hoje' }),
    page('mes', 'Mês', '', { planView: 'mes' }),
    page('ano', 'Ano', '', { planView: 'anual' }),
    page('listas', 'Listas', '', { planView: 'listas', listsTab: 'minhas' }),
    page('um-dia', 'Sem data', 'semana', { planView: 'algum-dia' }),
    page('rotinas', 'Rotinas', 'semana', { planView: 'rotinas' }),
    page('revisao', 'Retrospectiva', 'semana', { planView: 'historico' }),
    // Preparar a semana: um endereço por passo, para o Voltar do celular ir de passo em passo.
    page('preparar', 'Preparar a semana', 'semana', { planView: 'preparar', prepStep: 1 }),
    page('preparar-2', 'Preparar a semana', 'semana', { planView: 'preparar', prepStep: 2 }),
    page('preparar-3', 'Preparar a semana', 'semana', { planView: 'preparar', prepStep: 3 }),
    page('preparar-4', 'Preparar a semana', 'semana', { planView: 'preparar', prepStep: 4 }),
    page('semana-pronta', 'Semana pronta', 'semana', { planView: 'preparar', prepStep: 5 }),
    page('modelos', 'Modelos prontos', 'listas', { planView: 'listas', listsTab: 'modelos' }),
    page('compartilhadas', 'Listas compartilhadas', 'listas', { planView: 'listas', listsTab: 'compartilhadas' }),
  ],
  habitos: [
    page('habitos', 'Hábitos', '', { habitTab: 'hoje' }),
    page('semana', 'Semana', 'habitos', { habitTab: 'semana' }),
    page('constancia', 'Constância', 'habitos', { habitTab: 'constancia' }),
    page('conquistas', 'Conquistas', 'habitos', { habitTab: 'conquistas' }),
    page('pausados', 'Pausados', 'habitos', { habitTab: 'pausados' }),
    page('sugestoes', 'Sugestões', 'habitos', { habitTab: 'explorar' }),
  ],
  ciclo: [
    page('diario', 'Diário', '', { bemTab: 'diario', bemDiarioSub: 'escrever' }),
    page('ciclo', 'Ciclo', '', { bemTab: 'ciclo', bemCicloSub: 'resumo' }),
    page('historico', 'Páginas do diário', 'diario', { bemTab: 'diario', bemDiarioSub: 'historico' }),
    page('calendario', 'Calendário do ciclo', 'ciclo', { bemTab: 'ciclo', bemCicloSub: 'calendario' }),
    page('registros', 'Registros do ciclo', 'ciclo', { bemTab: 'ciclo', bemCicloSub: 'registros' }),
  ],
};
export const AREA_PAGES = ROUTES;

export const areaPage = (route, id) => (ROUTES[route] || []).find((item) => item.id === id) || null;

// Página aberta agora, lida do estado. Fora de Planejar e Cuidados, null.
export function areaPageOf(route, ui) {
  const pages = ROUTES[route];
  if (!pages) return null;
  return pages.find(({ state }) => Object.entries(state).every(([key, value]) => ui[key] === value)) || pages[0];
}

export function openAreaPage(route, ui, id) {
  const target = areaPage(route, id) || ROUTES[route]?.[0];
  if (target) Object.assign(ui, target.state);
}

export const areaPagePath = (route, id) => `${route}?tela=${id}`;
