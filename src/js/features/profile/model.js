import { normalizePaletteId, PALETTES } from '../appearance/palettes.js';
import { isProfileAvatarImageData } from './avatar-image.js';

export const PROFILE_SEX_OPTIONS = Object.freeze([
  Object.freeze(['f', 'Mulher']),
  Object.freeze(['m', 'Homem']),
  Object.freeze(['mtf', 'Mulher trans']),
  Object.freeze(['ftm', 'Homem trans']),
  Object.freeze(['trav', 'Travesti']),
  Object.freeze(['nb', 'Pessoa não binária']),
  Object.freeze(['o', 'Outra identidade de gênero']),
  Object.freeze(['n', 'Prefiro não informar']),
]);

export const PROFILE_SEX = Object.freeze(Object.fromEntries(PROFILE_SEX_OPTIONS));

export const PROFILE_AVATARS = Object.freeze([
  Object.freeze(['user', 'Pessoa']),
  Object.freeze(['sparkles', 'Brilhos']),
  Object.freeze(['heart', 'Coração']),
  Object.freeze(['flower', 'Flor']),
  Object.freeze(['coffee', 'Café']),
  Object.freeze(['activity', 'Energia']),
  Object.freeze(['sun', 'Sol']),
  Object.freeze(['moon', 'Lua']),
]);

// As mesmas cores prontas da marca; cores antigas passam para a mais próxima.
export const PROFILE_AVATAR_COLORS = Object.freeze(
  Object.entries(PALETTES).map(([id, [name]]) => Object.freeze([id, name])),
);

export const PROFILE_GREETING_STYLES = Object.freeze([
  Object.freeze(['dynamic', 'Variável']),
  Object.freeze(['hello', 'Olá']),
  Object.freeze(['oi', 'Oi']),
]);

export const PROFILE_APPEARANCE_DEFAULT = Object.freeze({
  avatar: 'user',
  avatarColor: 'rose',
  greeting: 'dynamic',
});

export function timeBasedGreeting(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new TypeError('A hora local para a saudação é inválida.');
  }
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function normalizeProfileAppearance(value) {
  const appearance = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const avatars = new Set(PROFILE_AVATARS.map(([id]) => id));
  const colors = new Set(PROFILE_AVATAR_COLORS.map(([id]) => id));
  const greetings = new Set(PROFILE_GREETING_STYLES.map(([id]) => id));
  // "Folha" saiu da lista porque tinha o mesmo desenho da flor.
  const avatar = appearance.avatar === 'leaf' ? 'flower' : appearance.avatar;
  const normalized = {
    ...PROFILE_APPEARANCE_DEFAULT,
    ...appearance,
    avatar: avatars.has(avatar) ? avatar : PROFILE_APPEARANCE_DEFAULT.avatar,
    avatarColor: colors.has(appearance.avatarColor)
      ? appearance.avatarColor
      : normalizePaletteId(appearance.avatarColor),
    greeting: greetings.has(appearance.greeting) ? appearance.greeting : PROFILE_APPEARANCE_DEFAULT.greeting,
  };
  if (isProfileAvatarImageData(appearance.avatarImage)) normalized.avatarImage = appearance.avatarImage;
  else delete normalized.avatarImage;
  return normalized;
}
