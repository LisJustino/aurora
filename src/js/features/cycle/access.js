// O Ciclo some para quem marca "Homem" no perfil. Vazio ou qualquer outra opção mantém o Ciclo como
// área opcional, desligada até a pessoa ativar. Os registros e a escolha de ativar ficam guardados:
// voltando para outra opção, tudo aparece de novo.
export const PROFILE_SEX_WITHOUT_CYCLE = 'm';

export function canAccessCycle(profile, _preview = false) {
  return profile?.sex !== PROFILE_SEX_WITHOUT_CYCLE;
}

// A área existe para este perfil? Só o Ciclo depende do perfil, até a pessoa mesma ligar ou desligar em Ajustes.
export function isAreaAvailable(area, profile, areas = {}) {
  return area !== 'cycle' || areas?.cycleChosen === true || canAccessCycle(profile);
}

// Ligada e existente: a escolha salva em settings.areas não muda quando o Ciclo some.
export function isAreaOn(areas, area, profile) {
  // O Diário nasceu antes de poder ser desligado: sem escolha, ele aparece.
  if (area === 'diary') return areas?.diary !== false;
  return Boolean(areas?.[area]) && isAreaAvailable(area, profile, areas);
}
