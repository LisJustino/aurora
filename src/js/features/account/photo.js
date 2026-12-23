// @ts-check
// A foto do perfil: um quadrado JPEG pequeno, guardado nas preferências da conta.
const PREFIX = 'data:image/jpeg;base64,';
const MAX_BYTES = 240 * 1024;
const SIDE = 384;
const MAX_FILE = 12 * 1024 * 1024;
const QUALITIES = [0.86, 0.74, 0.6];

/** @param {{ prefs: any }} settings */
export function photoOf({ prefs }) {
  const photo = prefs.profileAppearance?.avatarImage;
  return typeof photo === 'string' && photo.startsWith(PREFIX) ? photo : '';
}

/** @param {any} account @param {string} photo vazio tira */
export function setPhoto({ settings: { prefs } }, photo) {
  const { avatarImage: _old, ...others } = prefs.profileAppearance || {};
  prefs.profileAppearance = photo ? { ...others, avatarImage: photo } : others;
}

/** Corta no meio, no maior quadrado que cabe. @param {File} file @returns {Promise<string>} */
export async function readPhoto(file) {
  if (!file.type.startsWith('image/') || file.size > MAX_FILE) throw new TypeError('Escolha uma foto de até 12 MB.');
  const image = await createImageBitmap(file).catch(() => {
    throw new TypeError('Não deu para abrir essa imagem. Escolha outra.');
  });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = SIDE;
  canvas.height = SIDE;
  /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')).drawImage(
    image,
    (image.width - side) / 2,
    (image.height - side) / 2,
    side,
    side,
    0,
    0,
    SIDE,
    SIDE,
  );
  image.close();
  const photo = QUALITIES.map((quality) => canvas.toDataURL('image/jpeg', quality)).find(
    (data) => data.startsWith(PREFIX) && ((data.length - PREFIX.length) * 3) / 4 <= MAX_BYTES,
  );
  if (!photo) throw new TypeError('Não deu para preparar essa foto. Escolha outra.');
  return photo;
}
