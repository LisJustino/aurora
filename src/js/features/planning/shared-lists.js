// Listas compartilhadas por convite: regras puras (link, código e limpeza do que vem da nuvem).
export const LIST_INVITE_PARAM = 'convite';
export const LIST_INVITE_STORAGE_KEY = 'aurora-list-invite';
const CODE = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export const isListInviteCode = (value) => typeof value === 'string' && CODE.test(value);

export function listInviteLink(origin, code) {
  if (!isListInviteCode(code)) return '';
  return `${String(origin || '').replace(/\/+$/, '')}/planejar?${LIST_INVITE_PARAM}=${code}`;
}

// Lê o código do convite de um endereço (?convite=...). Devolve '' quando não há um código válido.
export function listInviteFromSearch(search) {
  try {
    const code = new URLSearchParams(String(search || '')).get(LIST_INVITE_PARAM) || '';
    return isListInviteCode(code.toLowerCase()) ? code.toLowerCase() : '';
  } catch {
    return '';
  }
}

const cleanText = (value, max, fallback = '') => {
  const text = typeof value === 'string' ? value.trim().slice(0, max) : '';
  return text || fallback;
};
const role = (value) => (value === 'view' ? 'view' : 'edit');

// O que vem de load_shared_lists, conferido campo a campo (nada estranho chega à tela).
export function normalizeSharedLists(data) {
  const source = data && typeof data === 'object' ? data : {};
  const memberOf = (Array.isArray(source.member_of) ? source.member_of : [])
    .filter((list) => list && UUID.test(String(list.list_id)))
    .slice(0, 100)
    .map((list) => ({
      listId: String(list.list_id),
      name: cleanText(list.name, 30, 'Lista'),
      color: HEX_COLOR.test(String(list.color)) ? list.color : '#c97994',
      role: role(list.role),
      ownerName: cleanText(list.owner_name, 60, 'Alguém'),
      items: (Array.isArray(list.items) ? list.items : [])
        .filter((item) => item && UUID.test(String(item.id)))
        .slice(0, 500)
        .map((item) => ({ id: String(item.id), title: cleanText(item.title, 500, '—'), done: item.done === true })),
    }));
  const owned = new Map();
  (Array.isArray(source.owned) ? source.owned : [])
    .filter((list) => list && UUID.test(String(list.list_id)))
    .forEach((list) => {
      owned.set(cleanText(list.name, 30), {
        listId: String(list.list_id),
        members: (Array.isArray(list.members) ? list.members : [])
          .filter((member) => member && UUID.test(String(member.member_id)))
          .slice(0, 20)
          .map((member) => ({
            memberId: String(member.member_id),
            role: role(member.role),
            name: cleanText(member.name, 60, 'Pessoa convidada'),
          })),
      });
    });
  return { memberOf, owned };
}

// "Com Ana e Bia", "Com Ana, Bia e mais 2".
export function sharedWithLabel(members) {
  const names = (members || []).map((member) => member.name).filter(Boolean);
  if (!names.length) return '';
  if (names.length === 1) return `Com ${names[0]}`;
  if (names.length === 2) return `Com ${names[0]} e ${names[1]}`;
  if (names.length === 3) return `Com ${names[0]}, ${names[1]} e ${names[2]}`;
  return `Com ${names[0]}, ${names[1]} e mais ${names.length - 2}`;
}
