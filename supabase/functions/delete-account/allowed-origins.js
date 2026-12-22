// Endereços internos dos apps de Android e iPhone. São fixos, então não dependem do segredo ALLOWED_ORIGINS,
// que guarda só os endereços do site.
const APP_ORIGINS = ['https://localhost', 'capacitor://localhost'];

export function parseAllowedOrigins(value) {
  return String(value || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => {
      try {
        const url = new URL(origin);
        return url.origin === origin
          && !url.hostname.includes('*')
          && url.protocol === 'https:';
      } catch {
        return false;
      }
    });
}

export function isAllowedOrigin(origin, configured) {
  return APP_ORIGINS.includes(origin) || parseAllowedOrigins(configured).includes(origin);
}
