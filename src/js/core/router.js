export function resolveRoute(value, availableRoutes) {
  const legacyStudies = value === 'estudos';
  const legacyProfile = value === 'perfil';
  const legacyGym = value === 'academia';
  const route = legacyStudies ? 'planejar' : value === 'pessoal' || legacyGym ? 'inicio' : legacyProfile ? 'config' : value;
  return {
    route: availableRoutes.has(route) ? route : 'inicio',
    focusActive: legacyStudies,
    replaceHash: value === 'pessoal' || legacyGym ? 'inicio' : legacyProfile ? 'config' : null,
  };
}
