import { addDays, today } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import { S } from './state.js';

// A demonstração é o próprio app em memória: nada é salvo e nenhuma conta é acessada.
// O endereço continua em /demonstracao para recarregar a página sem cair no login.
function demoUrl(value) {
  const url = new URL(value, location.href);
  if (url.origin !== location.origin || url.pathname === '/demonstracao') return value;
  const screen = url.pathname.slice(1);
  url.searchParams.delete('tela');
  if (screen && screen !== 'inicio') url.searchParams.set('tela', screen);
  return `/demonstracao${url.search}${url.hash}`;
}

// Sem hábitos de exemplo a área abriria vazia para quem está só conhecendo.
export function addDemoHabits() {
  [
    ['Alongar um pouquinho', [-1, -2, -4]],
    ['Ler 10 páginas', [0, -1, -3]],
  ].forEach(([name, offsets]) =>
    S.habits.push({
      id: newId(),
      name,
      days: [0, 1, 2, 3, 4, 5, 6],
      completions: offsets.map((offset) => addDays(today(), offset)),
      createdAt: Date.now(),
      status: 'active',
    }),
  );
}

export function keepDemoAddress() {
  for (const method of ['pushState', 'replaceState']) {
    const original = history[method].bind(history);
    history[method] = (state, title, url) => original(state, title, url == null ? url : demoUrl(url));
  }
}

// A demonstração abre no mesmo tema que a pessoa estava usando na página inicial.
export function keepPublicTheme() {
  const theme = document.documentElement.dataset.theme;
  if (theme === 'dark' || theme === 'light') S.settings.look.mode = theme;
  try {
    const stored = localStorage.getItem('aurora.theme-mode');
    if (stored === 'auto') S.settings.look.mode = stored;
  } catch {
    // Sem armazenamento local, vale o tema que a página já aplicou.
  }
}
