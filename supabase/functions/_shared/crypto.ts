const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function randomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function sha256Base64Url(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return toBase64Url(new Uint8Array(digest));
}

async function getEncryptionKey(): Promise<CryptoKey> {
  const raw = Deno.env.get('TOKEN_ENCRYPTION_KEY') || '';
  if (!raw) {
    throw new Error('TOKEN_ENCRYPTION_KEY belum diset di Supabase Secrets.');
  }
  let keyBytes: Uint8Array;
  try {
    keyBytes = fromBase64(raw.trim());
  } catch {
    throw new Error('TOKEN_ENCRYPTION_KEY harus berupa base64.');
  }
  if (keyBytes.length !== 32) {
    throw new Error('TOKEN_ENCRYPTION_KEY harus 32 byte (base64 dari 32 byte acak).');
  }
  return crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

/**
 * Mengenkripsi token OAuth dengan AES-256-GCM. Format: v1.<iv>.<ciphertext>.
 */
export async function encryptSecret(plainText: string): Promise<string> {
  const key = await getEncryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plainText),
  );
  return `v1.${toBase64(iv)}.${toBase64(new Uint8Array(cipher))}`;
}

export async function decryptSecret(payload: string): Promise<string> {
  if (typeof payload !== 'string' || !payload.startsWith('v1.')) {
    throw new Error('Format token terenkripsi tidak dikenal.');
  }
  const [, ivB64, cipherB64] = payload.split('.');
  if (!ivB64 || !cipherB64) {
    throw new Error('Token terenkripsi tidak lengkap.');
  }
  const key = await getEncryptionKey();
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(ivB64) },
    key,
    fromBase64(cipherB64),
  );
  return decoder.decode(plain);
}
