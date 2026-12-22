// Os guias por área saíram do app; a lista de áreas fica só para aceitar o que já foi salvo em areaTutorialsSeen.
const KNOWN_AREA_TUTORIAL_IDS = new Set(['inicio', 'planejar', 'financas', 'habitos', 'ciclo', 'config']);

export function normalizeAreaTutorialsSeen(value) {
  return Array.isArray(value)
    ? [...new Set(value.filter((route) => typeof route === 'string' && KNOWN_AREA_TUTORIAL_IDS.has(route)))]
    : [];
}

export function isValidAreaTutorialsSeen(value) {
  return (
    Array.isArray(value) &&
    value.every((route) => typeof route === 'string' && KNOWN_AREA_TUTORIAL_IDS.has(route)) &&
    new Set(value).size === value.length
  );
}
