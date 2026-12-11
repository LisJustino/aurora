// Web Push sem bibliotecas: assinatura VAPID (ES256, RFC 8292) e conteúdo cifrado aes128gcm (RFC 8291),
// só com a WebCrypto. O serviço de avisos (Apple, Google ou Mozilla) recebe o aviso cifrado e não lê o texto.
const encoder = new TextEncoder();

export function base64UrlEncode(bytes) {
  let binary = '';
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlDecode(value) {
  const text = String(value || '');
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error('invalid-base64url');
  const padded = `${text}${'='.repeat((4 - (text.length % 4)) % 4)}`.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

async function hkdf(subtle, salt, ikm, info, length) {
  const key = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

// Chaves VAPID: pública crua de 65 bytes e privada (d) de 32 bytes, em base64url.
export async function importVapidKeys({ publicKey, privateKey }, subtle = crypto.subtle) {
  const pub = base64UrlDecode(publicKey);
  const d = base64UrlDecode(privateKey);
  if (pub.length !== 65 || pub[0] !== 4 || d.length !== 32) throw new Error('invalid-vapid-keys');
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x: base64UrlEncode(pub.slice(1, 33)),
    y: base64UrlEncode(pub.slice(33, 65)),
    d: base64UrlEncode(d),
    ext: false,
  };
  const key = await subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return { publicKey: base64UrlEncode(pub), signingKey: key };
}

export async function vapidAuthorization(endpoint, keys, { subject, now = Date.now(), subtle = crypto.subtle }) {
  const audience = new URL(endpoint).origin;
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = base64UrlEncode(
    encoder.encode(JSON.stringify({ aud: audience, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })),
  );
  const unsigned = `${header}.${claims}`;
  const signature = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.signingKey, encoder.encode(unsigned));
  return `vapid t=${unsigned}.${base64UrlEncode(signature)}, k=${keys.publicKey}`;
}

// Cifra o texto do aviso para a inscrição { p256dh, auth } (um único registro aes128gcm).
export async function encryptPayload(payload, { p256dh, auth }, { subtle = crypto.subtle, salt = null } = {}) {
  const uaPublic = base64UrlDecode(p256dh);
  const authSecret = base64UrlDecode(auth);
  if (uaPublic.length !== 65 || authSecret.length !== 16) throw new Error('invalid-subscription-keys');
  const local = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await subtle.exportKey('raw', local.publicKey));
  const uaKey = await subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(subtle, authSecret, shared, concat(encoder.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const recordSalt = salt || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(subtle, recordSalt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(subtle, recordSalt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12);
  const aesKey = await subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const plain = concat(encoder.encode(payload), new Uint8Array([2]));
  const cipher = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plain));
  const recordSize = new Uint8Array([0, 0, 16, 0]);
  return concat(recordSalt, recordSize, new Uint8Array([asPublic.length]), asPublic, cipher);
}

// Manda um aviso. Devolve o status HTTP do serviço de avisos (201 = entregue; 404/410 = inscrição acabou).
export async function sendWebPush(subscription, payload, keys, { subject, fetchImpl = fetch, ttl = 3600, now } = {}) {
  const body = await encryptPayload(payload, subscription);
  const response = await fetchImpl(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(subscription.endpoint, keys, { subject, now }),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttl),
      Urgency: 'high',
    },
    body,
  });
  return response.status;
}

// Gera um par de chaves VAPID novo (pública crua e privada d, em base64url).
export async function generateVapidKeys(subtle = crypto.subtle) {
  const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const publicKey = new Uint8Array(await subtle.exportKey('raw', pair.publicKey));
  const { d } = await subtle.exportKey('jwk', pair.privateKey);
  return { publicKey: base64UrlEncode(publicKey), privateKey: d };
}
