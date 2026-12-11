// Listas compartilhadas por convite (Etapa 4).
// As listas de outras pessoas ficam só em ui.sharedLists: nunca entram em S nem no salvamento da conta.
// Cada ação chama uma função do banco que confere se a pessoa participa da lista.
import { h } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import {
  isListInviteCode,
  LIST_INVITE_STORAGE_KEY,
  listInviteFromSearch,
  listInviteLink,
  normalizeSharedLists,
  sharedWithLabel,
} from '../features/planning/shared-lists.js';
import { Persist } from './persistence.js';
import { requestRender as render, showToast as toast, ui } from './state.js';

// Moldura das folhas, igual à de dialogs.js (sem importar de lá, para não fechar ciclo de módulos).
const dlgWrap = (body, foot) => h`<div class="dlg-body">${body}</div><div class="dlg-foot">${foot}</div>`;
const closeBtn = h`<button type="button" class="ibtn dlg-close" data-action="dlg-close"
  aria-label="Fechar">${icon('close', 20)}</button>`;

// Ações que pedem confirmação usam um segundo toque no mesmo botão ("Sair" vira "Sair mesmo?").
function confirmedByTap(key) {
  if (ui.sharedConfirm === key) {
    ui.sharedConfirm = '';
    return true;
  }
  ui.sharedConfirm = key;
  render();
  return false;
}

const FRESH_MS = 30000;
const INVITE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
let api = null;

// A nuvem de verdade é o store da conta; os testes no navegador trocam por uma imitação.
const sharedApi = () => api || Persist.store;
export function setSharedListsApiForTest(fake) {
  api = fake || null;
  ui.sharedLists = null;
}

function state() {
  ui.sharedLists ??= { status: 'idle', memberOf: [], owned: new Map(), loadedAt: 0, error: '' };
  return ui.sharedLists;
}

export const sharedListsAvailable = () => Boolean(sharedApi()?.loadSharedLists);

export async function refreshSharedLists({ force = false } = {}) {
  const current = state();
  const cloud = sharedApi();
  if (!cloud?.loadSharedLists) return;
  if (current.status === 'loading') return;
  if (!force && current.status === 'ready' && Date.now() - current.loadedAt < FRESH_MS) return;
  current.status = 'loading';
  try {
    const data = normalizeSharedLists(await cloud.loadSharedLists());
    Object.assign(current, data, { status: 'ready', loadedAt: Date.now(), error: '' });
  } catch (error) {
    current.status = error?.code === 'shared-lists-unavailable' ? 'unavailable' : 'error';
    current.error = error?.message || 'Não foi possível carregar as listas compartilhadas.';
  }
  render();
}

async function run(task, success) {
  ui.sharedConfirm = '';
  const cloud = sharedApi();
  if (!cloud) return toast('Entre na sua conta para usar listas compartilhadas.', 'info');
  try {
    const result = await task(cloud);
    if (success) toast(success, 'success');
    await refreshSharedLists({ force: true });
    return result;
  } catch (error) {
    toast(error?.message || 'Não foi possível concluir agora. Tente de novo.', 'error');
    return undefined;
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// --- Convite recebido -------------------------------------------------------------------------------------

// Guarda o código do endereço (?convite=...) e limpa o endereço, para ele sobreviver ao login.
export function captureListInvite() {
  const code = listInviteFromSearch(location.search);
  if (!code) return;
  try {
    localStorage.setItem(LIST_INVITE_STORAGE_KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    /* sem armazenamento: o convite ainda abre agora, se houver conta */
  }
  const url = new URL(location.href);
  url.searchParams.delete('convite');
  history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

function pendingInvite() {
  try {
    const saved = JSON.parse(localStorage.getItem(LIST_INVITE_STORAGE_KEY) || 'null');
    if (!saved || !isListInviteCode(saved.code) || Date.now() - Number(saved.at) > INVITE_MAX_AGE_MS) {
      localStorage.removeItem(LIST_INVITE_STORAGE_KEY);
      return '';
    }
    return saved.code;
  } catch {
    return '';
  }
}

function forgetInvite() {
  try {
    localStorage.removeItem(LIST_INVITE_STORAGE_KEY);
  } catch {
    /* ok */
  }
}

// Depois que a conta abre: pergunta se a pessoa quer entrar na lista do convite.
export function openPendingListInvite() {
  const code = pendingInvite();
  if (!code || ui.dlg) return;
  if (!sharedApi()) return;
  ui.dlg = { type: 'list-invite', d: { code }, dirty: false, initial: '{}' };
  render();
}

export function dlgListInvite() {
  return dlgWrap(
    h`<div class="head"><h2 id="dt">Convite para uma lista</h2>${closeBtn}</div>
    <p>Alguém compartilhou uma lista com você. Ao entrar, ela aparece em Planejar › Listas › Compartilhadas, e
      quem convidou vê seu nome na lista.</p>`,
    h`<button type="button" class="btn ghost" data-action="list-invite-dismiss">Agora não</button><button
      type="button" class="btn primary" data-action="list-invite-accept">Entrar na lista</button>`,
  );
}

// --- Compartilhar uma lista sua ----------------------------------------------------------------------------

export function dlgListShare() {
  const d = ui.dlg?.d || {};
  const owned = state().owned.get(d.name);
  const members = owned?.members || [];
  return dlgWrap(
    h`<div class="head"><div><h2 id="dt">Compartilhar “${d.name}”</h2><p class="small muted">Quem entrar pelo
      link vê os itens desta lista e, se puder editar, marca, inclui e tira itens.</p></div>${closeBtn}</div>
    <fieldset class="share-role"><legend>Quem entrar pode</legend><div class="seg" role="group"
      aria-label="O que a pessoa pode fazer">${[
        ['edit', 'Editar'],
        ['view', 'Só ver'],
      ].map(
        ([value, label]) => h`<button type="button" data-action="list-share-role" data-v="${value}"
          aria-pressed="${String((d.role || 'edit') === value)}">${label}</button>`,
      )}</div></fieldset>
    ${
      d.link
        ? h`<div class="share-link"><input type="text" readonly value="${d.link}" aria-label="Link do convite"
          data-select-all><p class="small muted">${d.copied ? 'Link copiado. ' : ''}Vale por 7 dias e para uma pessoa.
          Mande por onde preferir.</p></div>`
        : ''
    }
    <section class="share-members" aria-labelledby="share-members-title"><h3 id="share-members-title">Pessoas na
      lista</h3>${
        members.length
          ? h`<ul>${members.map(
              (
                member,
              ) => h`<li><span><b>${member.name}</b><small>${member.role === 'view' ? 'Só vê' : 'Edita'}</small></span><button
                type="button" class="btn ghost sm${ui.sharedConfirm === `member:${owned.listId}:${member.memberId}` ? ' is-danger' : ''}"
                data-action="list-member-remove" data-list="${owned.listId}" data-member="${member.memberId}"
                data-name="${member.name}">${
                  ui.sharedConfirm === `member:${owned.listId}:${member.memberId}` ? 'Tirar mesmo?' : 'Tirar'
                }</button></li>`,
            )}</ul>`
          : h`<p class="small muted">Ninguém ainda.</p>`
      }</section>`,
    h`<button type="button" class="btn primary" data-action="list-invite-create">${icon('copy', 16)}${
      d.link ? 'Gerar outro link' : 'Gerar link de convite'
    }</button>`,
  );
}

// Linha embaixo do nome da sua lista: "Com Ana e Bia".
export function ownedShareLine(name) {
  const members = state().owned.get(name)?.members || [];
  return members.length
    ? h`<p class="list-shared-line">${icon('user', 14)}<span>${sharedWithLabel(members)}</span></p>`
    : h``;
}

// --- Listas de outras pessoas -------------------------------------------------------------------------------

export function sharedListsView() {
  const current = state();
  if (current.status === 'idle') void refreshSharedLists();
  if (current.status === 'unavailable') {
    return h`<section class="card shared-lists-empty"><p>O compartilhamento de listas ainda não está ativo.</p></section>`;
  }
  if (current.status === 'error') {
    return h`<section class="card shared-lists-empty" role="alert"><p>${current.error}</p><button type="button"
      class="btn sm" data-action="shared-lists-refresh">Tentar de novo</button></section>`;
  }
  if (current.status === 'loading' && !current.memberOf.length) {
    return h`<section class="card shared-lists-empty" role="status"><p>Carregando listas compartilhadas…</p></section>`;
  }
  if (!current.memberOf.length) {
    return h`<section class="card shared-lists-empty"><h2>Nenhuma lista compartilhada com você</h2><p>Quando alguém
      mandar um convite, a lista aparece aqui. Para compartilhar uma lista sua, abra a lista e toque em
      Compartilhar.</p></section>`;
  }
  return h`<div class="shared-lists">${current.memberOf.map((list) => sharedListCard(list))}</div>`;
}

function sharedListCard(list) {
  const canEdit = list.role === 'edit';
  const done = list.items.filter((item) => item.done).length;
  return h`<section class="card shared-list" style="--list-c:${list.color}" aria-labelledby="shared-${list.listId}">
    <header class="shared-list-head"><div><h2 id="shared-${list.listId}">${list.name}</h2><p class="small muted">De
      ${list.ownerName} · ${list.items.length ? `${done} de ${list.items.length} marcados` : 'sem itens'}${
        canEdit ? '' : ' · só para ver'
      }</p></div><button type="button" class="btn ghost sm${ui.sharedConfirm === `leave:${list.listId}` ? ' is-danger' : ''}"
      data-action="shared-list-leave" data-list="${list.listId}" data-name="${list.name}">${
        ui.sharedConfirm === `leave:${list.listId}` ? 'Sair mesmo?' : 'Sair'
      }</button></header>
    ${
      canEdit
        ? h`<form class="list-add shared-list-add" data-form="shared-list-item" data-list="${list.listId}">
        <label class="sr" for="shared-add-${list.listId}">Adicionar item em ${list.name}</label>
        <span class="list-add-icon" aria-hidden="true">${icon('plus', 16)}</span>
        <input id="shared-add-${list.listId}" name="title" type="text" maxlength="500" autocomplete="off"
          enterkeyhint="done" placeholder="Adicionar item" required>
        <button type="submit" class="ibtn list-add-submit" aria-label="Adicionar">${icon('arrowUp', 18)}</button>
      </form>`
        : ''
    }
    <ul class="shared-list-items">${list.items.map(
      (item) => h`<li class="${item.done ? 'is-done' : ''}"><button type="button" class="shared-item-check"
        data-action="shared-item-toggle" data-id="${item.id}" data-done="${String(!item.done)}"
        aria-pressed="${String(item.done)}" aria-label="${item.done ? 'Desmarcar' : 'Marcar'}: ${item.title}"
        ${canEdit ? '' : 'disabled'}>${item.done ? icon('check', 14) : ''}</button><span class="shared-item-title">${item.title}</span>${
          canEdit
            ? h`<button type="button" class="ibtn shared-item-remove" data-action="shared-item-remove"
          data-id="${item.id}" aria-label="Tirar ${item.title}">${icon('close', 14)}</button>`
            : ''
        }</li>`,
    )}</ul>
  </section>`;
}

// --- Ações --------------------------------------------------------------------------------------------------

export const SHARED_LIST_ACTIONS = {
  'shared-lists-refresh': () => refreshSharedLists({ force: true }),
  'list-share-open': (el) => {
    const name = el.dataset.name;
    if (!name) return;
    if (!sharedApi()) return toast('Entre na sua conta para compartilhar listas.', 'info');
    ui.dlg = { type: 'list-share', d: { name, role: 'edit', link: '', copied: false }, dirty: false, initial: '{}' };
    render();
    void refreshSharedLists({ force: true });
  },
  'list-share-role': (el) => {
    if (ui.dlg?.type !== 'list-share') return;
    ui.dlg.d = { ...ui.dlg.d, role: el.dataset.v === 'view' ? 'view' : 'edit', link: '', copied: false };
    render();
  },
  'list-invite-create': async () => {
    if (ui.dlg?.type !== 'list-share') return;
    const { name, role } = ui.dlg.d;
    const code = await run((cloud) => cloud.createListInvite(name, role || 'edit'));
    if (!code || ui.dlg?.type !== 'list-share') return;
    const link = listInviteLink(location.origin, String(code));
    const copied = link ? await copyText(link) : false;
    ui.dlg.d = { ...ui.dlg.d, link, copied };
    render();
    toast(copied ? 'Link do convite copiado.' : 'Link do convite pronto.', 'success');
  },
  'list-member-remove': async (el) => {
    const { list, member } = el.dataset;
    if (!confirmedByTap(`member:${list}:${member}`)) return;
    await run((cloud) => cloud.removeListMember(list, member), 'Pessoa tirada da lista.');
  },
  'list-invite-accept': async () => {
    const code = ui.dlg?.type === 'list-invite' ? ui.dlg.d.code : '';
    ui.dlg = null;
    forgetInvite();
    render();
    const result = await run((cloud) => cloud.acceptListInvite(code));
    if (!result) return;
    toast(`Você entrou na lista “${result.name || 'compartilhada'}”.`, 'success');
    ui.listsTab = 'compartilhadas';
    ui.planView = 'listas';
    render();
  },
  'list-invite-dismiss': () => {
    forgetInvite();
    ui.dlg = null;
    render();
  },
  'shared-item-toggle': (el) => run((cloud) => cloud.setSharedListItem(el.dataset.id, el.dataset.done === 'true')),
  'shared-item-remove': (el) => run((cloud) => cloud.removeSharedListItem(el.dataset.id)),
  'shared-list-leave': async (el) => {
    const { list } = el.dataset;
    if (!confirmedByTap(`leave:${list}`)) return;
    await run((cloud) => cloud.leaveSharedList(list), 'Você saiu da lista.');
  },
};

export const SHARED_LIST_FORMS = {
  'shared-list-item': async (form, data) => {
    const title = String(data.get('title') || '').trim();
    if (!title) return;
    const listId = form.dataset.list;
    const ok = await run((cloud) => cloud.addSharedListItem(listId, title));
    if (ok !== undefined) document.getElementById(`shared-add-${listId}`)?.focus();
  },
};
