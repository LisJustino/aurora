import assert from 'node:assert/strict';
import test from 'node:test';
import { hasNews, markNewsSeen } from '../src/js/features/latest-news.js';
import { RELEASE_HISTORY } from '../src/js/features/release-history.js';
import { markReleaseNotesSeen, shouldShowReleaseNotes } from '../src/js/features/release-notes.js';

const latest = '2026-12-23T12:00:00-03:00';

test('avisa até a pessoa ver a última novidade', () => {
  assert.equal(hasNews({ prefs: {} }, latest), true);
  assert.equal(hasNews({ prefs: { releaseNotesSeenAt: '2026-12-22T17:40:00.000Z' } }, latest), true);
  assert.equal(hasNews({ prefs: { releaseNotesSeenAt: '2026-12-23T15:00:00.000Z' } }, latest), false);
});

test('sem conta aberta não há aviso', () => {
  assert.equal(hasNews({}, latest), false);
});

test('concorda com a tela de Novidades sobre o que já foi visto', () => {
  const last = RELEASE_HISTORY.at(-1).at;
  for (const { id, at } of RELEASE_HISTORY) {
    const settings = { prefs: { releaseNotesSeen: id, releaseNotesSeenAt: new Date(at).toISOString() } };
    assert.equal(hasNews(settings, last), shouldShowReleaseNotes(settings), id);
  }
  const settings = { prefs: {} };
  markReleaseNotesSeen(settings);
  assert.equal(hasNews(settings, last), false);
});

test('ver a lista apaga o ponto mesmo com a entrega à frente do relógio', () => {
  const settings = { prefs: {} };
  markNewsSeen({ settings }, new Date(Date.parse(latest) - 60_000), latest);
  assert.equal(hasNews(settings, latest), false);
});

test('a última novidade da lista é a mais nova', () => {
  const times = RELEASE_HISTORY.map(({ at }) => Date.parse(at));
  assert.equal(Math.max(...times), times.at(-1));
});
