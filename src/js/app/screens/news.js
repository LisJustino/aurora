// Novidades. A lista inteira é pesada, então só é lida quando a tela abre.
import { dateLabel } from '../../features/day/labels.js';
import { hasNews, markNewsSeen } from '../../features/latest-news.js';
import { block } from '../../ui/lists.js';
import { newsPath } from '../../ui/news-path.js';
import { dk, shortDate } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { settingsPage } from './settings-page.js';

const FIRST_ITEMS = 4;

/** Entregas do mesmo dia ficam juntas, embaixo de uma data só. */
function byDay(releases) {
  const days = new Map();
  for (const release of releases) {
    const key = dk(new Date(release.at));
    const day = days.get(key) || { key, headline: '', items: [] };
    day.headline ||= release.headline || '';
    day.items.push(...release.items);
    days.set(key, day);
  }
  return [...days.values()];
}

/** @param {import('../app.js').App} app */
export function newsScreen(app) {
  /** @type {any[]} */
  let releases = [];
  let isAll = false;
  let hasFailed = false;

  async function load() {
    try {
      const { RELEASE_HISTORY } = await import('../../features/release-history.js');
      releases = [...RELEASE_HISTORY].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      hasFailed = false;
    } catch (error) {
      console.error('aurora: as novidades não abriram.', error);
      hasFailed = true;
    }
    app.draw();
  }

  function content() {
    if (hasFailed) return h`<p class="lead" role="alert">Não deu para abrir as novidades. Confira a internet.</p>`;
    if (!releases.length) return h`<p class="muted" role="status">Abrindo…</p>`;
    const [latest, ...others] = byDay(releases);
    const count = latest.items.length;
    const { to } = latest.items[0];
    const hasMore = count > FIRST_ITEMS || others.length > 0;
    return h`<section class="news-latest"><p class="muted">${dateLabel(latest.key)}</p>
      ${newsPath(isAll ? latest.items : latest.items.slice(0, FIRST_ITEMS), true)}</section>
      <div class="actions">${to && h`<a class="btn btn-primary btn-lg" href="${hrefOf(to)}" data-link>Experimentar</a>`}${
        !isAll &&
        hasMore &&
        h`<button class="btn btn-light btn-lg" type="button" data-action="more">Ver anteriores</button>`
      }</div>
      ${isAll && others.map((day) => block(shortDate(day.key), newsPath(day.items)))}`;
  }

  /** A frase do dia mais novo vira o título da tela. */
  const title = () => (releases.length && byDay(releases)[0].headline) || 'Novidades';

  return {
    onShow() {
      isAll = false;
      if (hasNews(app.account.settings)) app.change((draft) => markNewsSeen(draft, new Date()));
      if (!releases.length) load();
    },
    draw: () => settingsPage(title(), content(), { back: 'Hoje', href: hrefOf('hoje') }),
    actions: {
      more() {
        isAll = true;
        app.draw();
      },
    },
  };
}
