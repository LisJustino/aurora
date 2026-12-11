import { HIDDEN_MENU_IDS, MENU_ITEMS } from '../navigation/menu.js';

// O Ciclo some para quem marca "Homem" no perfil. Vazio ou qualquer outra opção mantém o Ciclo como
// área opcional, desligada até a pessoa ativar. Os registros e a escolha de ativar ficam guardados:
// voltando para outra opção, tudo aparece de novo.
export const PROFILE_SEX_WITHOUT_CYCLE = 'm';

export function canAccessCycle(profile, _preview = false) {
  return profile?.sex !== PROFILE_SEX_WITHOUT_CYCLE;
}

// A área existe para este perfil? Só o Ciclo depende do perfil; as outras existem sempre.
export function isAreaAvailable(area, profile) {
  return area !== 'cycle' || canAccessCycle(profile);
}

// Ligada e existente: a escolha salva em settings.areas não muda quando o Ciclo some.
export function isAreaOn(areas, area, profile) {
  return Boolean(areas?.[area]) && isAreaAvailable(area, profile);
}

// Menus fora da barra e da lista de Áreas e menu: a Água sempre, e as áreas que não existem no perfil.
export function hiddenMenuIdsFor(profile) {
  return [
    ...HIDDEN_MENU_IDS,
    ...MENU_ITEMS.filter((item) => item.area && !isAreaAvailable(item.area, profile)).map((item) => item.id),
  ];
}
