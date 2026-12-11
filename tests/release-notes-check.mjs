import assert from 'node:assert/strict';
import {
  releaseDateLabel,
  releaseDescriptionFromCommit,
  releaseIdFromItems,
  releaseItemsFromCommit,
  releaseMetadataFromCommits,
  releaseTitleFromCommit,
} from '../scripts/release-metadata.mjs';

const {
  CURATED_RELEASE,
  getPendingReleaseNotes,
  getReleaseNotes,
  markReleaseNotesSeen,
  MAX_PENDING_ITEMS,
  pendingReleases,
  RELEASE_VERSION,
  shouldShowReleaseNotes,
} = await import('../src/js/features/release-notes.js');
const { RELEASE_HISTORY } = await import('../src/js/features/release-history.js');

// O histórico fica em ordem de entrega, cada entrada com data e hora, sem jargão técnico.
const LAST = RELEASE_HISTORY[RELEASE_HISTORY.length - 1];
assert.equal(RELEASE_VERSION, LAST.id, 'a versão é a última entrega do histórico');
assert.equal(new Set(RELEASE_HISTORY.map((release) => release.id)).size, RELEASE_HISTORY.length, 'ids únicos');
for (let index = 0; index < RELEASE_HISTORY.length; index += 1) {
  const release = RELEASE_HISTORY[index];
  assert.ok(Number.isFinite(Date.parse(release.at)), `${release.id}: data e hora válidas`);
  if (index) assert.ok(Date.parse(release.at) > Date.parse(RELEASE_HISTORY[index - 1].at), `${release.id}: depois da anterior`);
  assert.ok(release.items.length > 0);
  for (const item of release.items) {
    assert.ok(['Novidade', 'Melhoria', 'Correção'].includes(item.badge), `${item.title}: tipo conhecido`);
    assert.equal(
      /(?:main\.js|prettier|refactor|feat\(|fix\(|csp|supabase|migra[çc][ãa]o|\.js\b|claude)/i.test(`${item.title} ${item.description}`),
      false,
      `${item.title}: novidades exibidas ao usuário não devem conter jargão técnico de código`,
    );
  }
}
const latest = getReleaseNotes(RELEASE_VERSION);
assert.ok(latest);
assert.equal(latest.dateLabel, '11 de dezembro');
assert.ok(getReleaseNotes(CURATED_RELEASE.id).items.length >= 3);
assert.equal(getReleaseNotes('0.0.0'), null);

// Quem viu as de 5 de dezembro vê, numa janela só, tudo o que saiu depois, do mais novo para o mais antigo.
const sinceDec5 = getPendingReleaseNotes({ prefs: { releaseNotesSeen: CURATED_RELEASE.id } });
assert.equal(sinceDec5.groups[0].id, LAST.id);
assert.equal(sinceDec5.groups.some((group) => group.id === CURATED_RELEASE.id), false);
assert.equal(
  sinceDec5.total,
  RELEASE_HISTORY.slice(1).reduce((sum, release) => sum + release.items.length, 0),
);
assert.ok(sinceDec5.groups.reduce((sum, group) => sum + group.items.length, 0) <= MAX_PENDING_ITEMS);
assert.equal(sinceDec5.groups.reduce((sum, group) => sum + group.items.length, 0) + sinceDec5.hidden, sinceDec5.total);
assert.match(sinceDec5.intro, /desde a sua última visita/);
assert.equal(new Set(sinceDec5.groups.map((group) => group.dateLabel)).size, sinceDec5.groups.length, 'um grupo por dia');

// Sem id conhecido, vale a data guardada: só o que saiu depois dela.
const lastVisit = { prefs: { releaseNotesSeenAt: RELEASE_HISTORY[RELEASE_HISTORY.length - 2].at } };
assert.deepEqual(pendingReleases(lastVisit).map((release) => release.id), [LAST.id]);
assert.equal(shouldShowReleaseNotes({ prefs: { releaseNotesSeenAt: '2099-01-01T00:00:00Z' } }), false);
// Com o id de uma entrega do histórico, vale a hora atual dela, mesmo que a data guardada seja de antes
// de a hora mudar: quem viu a penúltima vê só a última, e quem viu a última não vê nada de novo.
const PREVIOUS = RELEASE_HISTORY[RELEASE_HISTORY.length - 2];
assert.deepEqual(
  pendingReleases({ prefs: { releaseNotesSeen: PREVIOUS.id, releaseNotesSeenAt: '2099-01-01T00:00:00Z' } }).map(
    (release) => release.id,
  ),
  [LAST.id],
);
assert.deepEqual(
  pendingReleases({ prefs: { releaseNotesSeen: LAST.id, releaseNotesSeenAt: '2000-01-01T00:00:00Z' } }),
  [],
);
// Conta nova ou id desconhecido: só a última entrega, sem despejar o histórico.
assert.deepEqual(pendingReleases({ prefs: {} }).map((release) => release.id), [LAST.id]);
assert.deepEqual(pendingReleases({ prefs: { releaseNotesSeen: 'release-older' } }).map((release) => release.id), [LAST.id]);

assert.equal(releaseTitleFromCommit('feat(financas): filtrar lançamentos por conta'), 'Novidade: Filtrar lançamentos por conta');
assert.equal(releaseTitleFromCommit('fix(auth): corrigir retorno ao login'), 'Correção: Corrigir retorno ao login');
assert.equal(releaseTitleFromCommit('perf(home): acelerar abertura do início'), 'Melhoria: Acelerar abertura do início');
assert.equal(releaseTitleFromCommit('refactor(app): dividir main.js em módulos'), '');
assert.equal(releaseTitleFromCommit('docs: atualizar instruções'), '');
assert.equal(releaseTitleFromCommit('test: cobrir fluxo'), '');
assert.equal(releaseTitleFromCommit('Merge pull request #123 from aurora/feature'), '');
assert.equal(releaseTitleFromCommit(''), '');

assert.deepEqual(
  releaseItemsFromCommit(`Novidades no Aurora:
- Painel atualizado: Agora você acompanha suas tarefas com mais facilidade.
- Novo guia rápido
Reviewed-by: Example`),
  [
    { title: 'Painel atualizado', description: 'Agora você acompanha suas tarefas com mais facilidade.' },
    { title: 'Novo guia rápido', description: '' },
  ],
);
assert.equal(
  releaseDescriptionFromCommit(`Novidades no Aurora:
- Agora você pode acompanhar suas tarefas com mais facilidade.
Reviewed-by: Example`),
  'Agora você pode acompanhar suas tarefas com mais facilidade.',
);
assert.equal(releaseDescriptionFromCommit('Detalhes técnicos sem seção pública.'), '');

// Commits sem seção pública "Novidades no Aurora:" não vazam texto técnico
assert.equal(
  releaseMetadataFromCommits([
    { id: 'refactor-commit', subject: 'refactor(app): dividir main.js', body: '' },
    { id: 'raw-feat', subject: 'feat(ux): ajustar css e submenus', body: '- Ajustar css' },
  ]),
  null,
);
assert.deepEqual(
  releaseMetadataFromCommits([
    { id: 'docs-commit', subject: 'docs: atualizar instruções', body: '' },
    {
      id: 'feature-commit',
      subject: 'feat: criar painel de novidades',
      body: 'Novidades no Aurora:\n- Novo painel: Agora você acompanha as atualizações em um só lugar.',
    },
  ]),
  {
    id: releaseIdFromItems([{ title: 'Novo painel', description: 'Agora você acompanha as atualizações em um só lugar.' }]),
    title: 'Novidade: Criar painel de novidades',
    items: [{ title: 'Novo painel', description: 'Agora você acompanha as atualizações em um só lugar.' }],
    description: 'Novo painel: Agora você acompanha as atualizações em um só lugar.',
  },
);

// Emendar o commit do dia sem mudar o texto mantém o mesmo id (a faixa não volta);
// mudar o texto gera outro id (a faixa aparece de novo, uma vez).
const dayNotes = 'Novidades no Aurora:\n- (Correção) E-mail inteiro: O e-mail do evento aparece completo.\n- (Melhoria) Início mais rápido\n- Grade de hábitos: Ideias em cartões.';
const firstPush = releaseMetadataFromCommits([
  { id: 'sha-1', date: '2026-12-11T14:30:20+00:00', subject: 'feat(app): dia de trabalho', body: dayNotes },
]);
const amended = releaseMetadataFromCommits([
  { id: 'sha-2', date: '2026-12-11T14:30:20+00:00', subject: 'fix(app): outro assunto', body: dayNotes },
]);
assert.equal(firstPush.id, amended.id);
assert.match(firstPush.id, /^novidades-[a-f0-9]{12}$/);
assert.equal(firstPush.dateLabel, '11 de dezembro');
assert.deepEqual(firstPush.items, [
  { title: 'E-mail inteiro', description: 'O e-mail do evento aparece completo.', badge: 'Correção', tone: 'fix', icon: 'check' },
  { title: 'Início mais rápido', description: '', badge: 'Melhoria', tone: 'improvement', icon: 'sparkles' },
  { title: 'Grade de hábitos', description: 'Ideias em cartões.' },
]);
const edited = releaseMetadataFromCommits([
  { id: 'sha-3', date: '2026-12-11T14:30:20+00:00', subject: 'feat(app): dia', body: `${dayNotes}\n- Mais uma: Novo item.` },
]);
assert.notEqual(edited.id, firstPush.id);
assert.equal(releaseDateLabel('2026-12-12T01:00:00+00:00'), '11 de dezembro', 'a data segue o horário de Brasília');
assert.equal(releaseDateLabel(''), '');

const settings = { prefs: {} };
assert.equal(shouldShowReleaseNotes(settings), true);
assert.equal(markReleaseNotesSeen(settings), true);
assert.equal(settings.prefs.releaseNotesSeen, LAST.id);
assert.equal(Date.parse(settings.prefs.releaseNotesSeenAt), Date.parse(LAST.at));
assert.equal(shouldShowReleaseNotes(settings), false);
assert.equal(shouldShowReleaseNotes({ prefs: { releaseNotesSeen: 'release-older' } }), true);
assert.equal(markReleaseNotesSeen({}), false);

// Com novidades no commit, a janela usa o título fixo, a data do dia e os tipos de cada item.
globalThis.__AURORA_RELEASE_METADATA__ = firstPush;
const fromCommit = await import('../src/js/features/release-notes.js?com-commit');
delete globalThis.__AURORA_RELEASE_METADATA__;
assert.equal(firstPush.date, '2026-12-11T14:30:20+00:00');
// O commit de 11:30 (Brasília) entra no histórico pela hora: antes das entregas da tarde.
assert.equal(fromCommit.RELEASE_VERSION, LAST.id);
assert.ok(fromCommit.pendingReleases({ prefs: { releaseNotesSeen: CURATED_RELEASE.id } }).some((release) => release.id === firstPush.id));
const commitNotes = fromCommit.getReleaseNotes(firstPush.id);
assert.equal(commitNotes.title, 'O que há de novo no Aurora');
assert.equal(commitNotes.dateLabel, '11 de dezembro');
assert.deepEqual(
  commitNotes.items.map(({ badge, tone, icon }) => [badge, tone, icon]),
  [
    ['Correção', 'fix', 'check'],
    ['Melhoria', 'improvement', 'sparkles'],
    ['Novidade', 'new', 'sparkles'],
  ],
);
assert.equal(fromCommit.shouldShowReleaseNotes({ prefs: { releaseNotesSeen: CURATED_RELEASE.id } }), true, 'quem viu as de 5 de dezembro vê as novas');
assert.equal(fromCommit.shouldShowReleaseNotes({ prefs: { releaseNotesSeen: LAST.id } }), false);

// Novidades só contam como vistas quando a pessoa abre ou fecha o aviso, não ao abrir o app:
// a atualização automática recarrega a página logo depois e o aviso sumiria sem ser visto.
{
  const { readFileSync } = await import('node:fs');
  const startup = readFileSync(new URL('../src/js/app/startup.js', import.meta.url), 'utf8');
  const openFn = startup.slice(
    startup.indexOf('export async function maybeOpenReleaseNotes'),
    startup.indexOf('const RETURN_TO_KEY'),
  );
  assert.ok(openFn.includes('ui.releaseStrip = true'), 'abrir o app mostra o aviso de novidades');
  assert.ok(!openFn.includes('markReleaseNotesSeen'), 'abrir o app não marca as novidades como vistas');
  const actions = readFileSync(new URL('../src/js/app/actions-general.js', import.meta.url), 'utf8');
  for (const action of ["'release-strip-dismiss'", "'release-notes-open'", "if (id === 'release')"]) {
    const start = actions.indexOf(action);
    assert.ok(start >= 0, `${action} existe`);
    assert.ok(actions.slice(start, start + 200).includes('confirmReleaseNotesSeen()'), `${action} marca como visto`);
  }
}

console.log('release-notes-check: ok');
