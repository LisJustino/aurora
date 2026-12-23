// Novidades. A lista inteira é pesada, então só é lida quando a tela abre.
import { dateLabel } from '../../features/day/labels.js';
import { hasNews, markNewsSeen } from '../../features/latest-news.js';
import { newsIcon } from '../../ui/icons.js';
import { block, list, listRow } from '../../ui/lists.js';
import { sun } from '../../ui/sun.js';
import { dk, shortDate } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { settingsPage } from './settings-page.js';

const FIRST_PAGE = 6;

/** @param {import('../app.js').App} app */
export function newsScreen(app) {
  /** @type {any[]} */
  let releases = [];
  let shown = FIRST_PAGE;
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

  const items = (release) =>
    list(
      release.items.map(({ icon, title, description }) => listRow({ lead: newsIcon(icon), title, note: description })),
    );

  function content() {
    if (hasFailed) return h`<p class="lead" role="alert">Não deu para abrir as novidades. Confira a internet.</p>`;
    if (!releases.length) return h`<p class="muted" role="status">Abrindo…</p>`;
    const [latest, ...others] = releases;
    return h`<section class="news-latest"><div><p class="muted">${dateLabel(dk(new Date(latest.at)))}</p><h2>${latest.intro}</h2></div>${sun(6, 6)}</section>
      ${items(latest)}<div class="settings-group">${others
        .slice(0, shown)
        .map((release) => block(shortDate(dk(new Date(release.at))), items(release)))}</div>${
        others.length > shown &&
        h`<div class="actions"><button class="btn btn-light" type="button" data-action="more">Ver mais</button></div>`
      }`;
  }

  return {
    onShow() {
      shown = FIRST_PAGE;
      if (hasNews(app.account.settings)) app.change((draft) => markNewsSeen(draft, new Date()));
      if (!releases.length) load();
    },
    draw: () => settingsPage('Novidades', content(), { back: 'Hoje', href: hrefOf('hoje') }),
    actions: {
      more() {
        shown += FIRST_PAGE;
        app.draw();
      },
    },
  };
}
