// Backup com senha: o arquivo .json do backup, cifrado aqui no aparelho com uma senha que a pessoa escolhe.
// A senha não vai para o Aurora e não fica guardada: sem ela, o arquivo não abre.
const ITERATIONS = 600000;
const enc = new TextEncoder();
const dec = new TextDecoder();

const toBase64 = (bytes) => {
  let text = '';
  for (const byte of new Uint8Array(bytes)) text += String.fromCharCode(byte);
  return btoa(text);
};
const fromBase64 = (value) => Uint8Array.from(atob(String(value || '')), (char) => char.charCodeAt(0));

async function deriveKey(password, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export const BACKUP_PASSWORD_MIN = 8;

export function isEncryptedBackup(text) {
  try {
    const parsed = JSON.parse(text);
    return parsed?.app === 'aurora' && parsed?.encrypted === true;
  } catch {
    return false;
  }
}

export async function encryptBackup(json, password) {
  if (String(password || '').length < BACKUP_PASSWORD_MIN)
    throw new Error('A senha precisa ter pelo menos 8 caracteres.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(json));
  return JSON.stringify(
    {
      app: 'aurora',
      encrypted: true,
      version: 1,
      kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: toBase64(salt) },
      cipher: { name: 'AES-GCM', iv: toBase64(iv) },
      data: toBase64(ciphertext),
    },
    null,
    2,
  );
}

export async function decryptBackup(text, password) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error('Este arquivo não é um backup do Aurora.');
  }
  if (file?.app !== 'aurora' || file.encrypted !== true || file.version !== 1)
    throw new Error('Este arquivo não é um backup com senha do Aurora.');
  const iterations = Number(file.kdf?.iterations);
  if (file.kdf?.name !== 'PBKDF2' || !Number.isInteger(iterations) || iterations < 100000 || iterations > 5000000)
    throw new Error('Este backup com senha está num formato que o Aurora não reconhece.');
  try {
    const key = await deriveKey(String(password || ''), fromBase64(file.kdf.salt), iterations);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(file.cipher?.iv) },
      key,
      fromBase64(file.data),
    );
    return dec.decode(plain);
  } catch {
    throw new Error('Senha errada ou arquivo alterado. Confira a senha e tente de novo.');
  }
}
