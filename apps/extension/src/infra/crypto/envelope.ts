import { AppError } from '@/core/shared/errors';
import { base64ToBytes, bytesToBase64, fromUtf8, utf8 } from './bytes';

export interface EncryptedValue {
  v: 1;
  alg: 'A256GCM';
  kid: string;
  iv: string;
  ct: string;
  aad: string;
}

export function isEncryptedValue(value: unknown): value is EncryptedValue {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    candidate['v'] === 1 &&
    candidate['alg'] === 'A256GCM' &&
    typeof candidate['iv'] === 'string' &&
    typeof candidate['ct'] === 'string' &&
    typeof candidate['aad'] === 'string'
  );
}

export async function encryptString(
  key: CryptoKey,
  plaintext: string,
  aad: string,
  kid = 'k1',
): Promise<EncryptedValue> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: utf8(aad),
      tagLength: 128,
    },
    key,
    utf8(plaintext),
  );

  return {
    v: 1,
    alg: 'A256GCM',
    kid,
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(ciphertext)),
    aad,
  };
}

export async function decryptString(
  key: CryptoKey,
  envelope: EncryptedValue,
  expectedAad: string,
): Promise<string> {
  if (envelope.v !== 1 || envelope.alg !== 'A256GCM') {
    throw new AppError('E_CRYPTO_TAMPERED', '密文格式不受支持');
  }
  if (envelope.aad !== expectedAad) {
    throw new AppError('E_CRYPTO_TAMPERED', '密文归属校验失败');
  }

  try {
    const plaintext = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: base64ToBytes(envelope.iv),
        additionalData: utf8(expectedAad),
        tagLength: 128,
      },
      key,
      base64ToBytes(envelope.ct),
    );
    return fromUtf8(new Uint8Array(plaintext));
  } catch (error) {
    throw new AppError('E_CRYPTO_TAMPERED', '密文校验失败，数据可能被修改', { cause: error });
  }
}
