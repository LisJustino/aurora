// Endereço interno do app no iPhone. O do Android, https://localhost, já passa na regra de https.
const IOS_APP_ORIGIN = 'capacitor://localhost';

export function parseAllowedOrigins(value) {
  return String(value || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => {
      if (origin === IOS_APP_ORIGIN) return true;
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
