// @ts-check
// Bloqueio deste aparelho com Face ID, digital ou senha da tela. É uma trava da tela: não criptografa nada.
const keyOf = (userId) => `aurora:lock:${userId}`;
const TIMEOUT = 60_000;

const random = () => crypto.getRandomValues(new Uint8Array(32));
const encode = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
const decode = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

export async function canLock() {
  const Credential = globalThis.PublicKeyCredential;
  return Boolean(await Credential?.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(() => false));
}

/** @param {string} userId */
export function createDeviceLock(
  userId,
  storage = globalThis.localStorage,
  credentials = globalThis.navigator?.credentials,
) {
  const read = () => {
    try {
      return storage.getItem(keyOf(userId));
    } catch {
      return null;
    }
  };

  return {
    isOn: () => Boolean(read()),

    /** @param {string} label como o aparelho vai chamar a chave */
    async turnOn(label) {
      const credential = /** @type {PublicKeyCredential | null} */ (
        await credentials.create({
          publicKey: {
            challenge: random(),
            rp: { name: 'aurora' },
            user: { id: random(), name: label, displayName: label },
            pubKeyCredParams: [
              { type: 'public-key', alg: -7 },
              { type: 'public-key', alg: -257 },
            ],
            authenticatorSelection: {
              authenticatorAttachment: 'platform',
              residentKey: 'discouraged',
              userVerification: 'required',
            },
            timeout: TIMEOUT,
          },
        })
      );
      if (!credential) throw new Error('O aparelho não criou a chave.');
      storage.setItem(keyOf(userId), encode(credential.rawId));
    },

    /** Só termina bem se o aparelho reconhecer a pessoa. */
    async unlock() {
      const id = read();
      if (!id) return;
      const proof = await credentials.get({
        publicKey: {
          challenge: random(),
          allowCredentials: [{ type: 'public-key', id: decode(id) }],
          userVerification: 'required',
          timeout: TIMEOUT,
        },
      });
      if (!proof) throw new Error('O aparelho não confirmou.');
    },

    turnOff() {
      try {
        storage.removeItem(keyOf(userId));
      } catch {
        // Sem armazenamento, não há trava guardada.
      }
    },
  };
}
