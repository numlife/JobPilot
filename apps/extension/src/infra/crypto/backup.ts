import { AppError } from '@/core/shared/errors';
import { base64ToBytes, bytesToBase64, fromUtf8, randomBytes, utf8 } from './bytes';
import { deriveKeyFromPassphrase, DEFAULT_KDF_ITERATIONS } from './kdf';

const BACKUP_AAD = 'jobpilot:backup:v1';

export interface BackupPayloadEnvelope {
  format: 'jobpilot-backup';
  version: 1;
  createdAt: number;
  kdf: {
    name: 'PBKDF2-SHA256';
    salt: string;
    iterations: number;
  };
  cipher: {
    name: 'AES-GCM';
    iv: string;
    ciphertext: string;
  };
}

/**
 * 备份使用独立的备份口令与随机密钥，不导出主 DEK。
 * 这样即使备份包泄漏，也无法直接还原资料库主密钥。
 */
export async function encryptBackup(
  payload: string,
  passphrase: string,
  iterations = DEFAULT_KDF_ITERATIONS,
): Promise<BackupPayloadEnvelope> {
  if (passphrase.length < 8) {
    throw new AppError('E_INVALID_REQUEST', '备份口令至少 8 个字符');
  }

  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveKeyFromPassphrase(passphrase, salt, iterations);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: utf8(BACKUP_AAD), tagLength: 128 },
    key,
    utf8(payload),
  );

  return {
    format: 'jobpilot-backup',
    version: 1,
    createdAt: Date.now(),
    kdf: {
      name: 'PBKDF2-SHA256',
      salt: bytesToBase64(salt),
      iterations,
    },
    cipher: {
      name: 'AES-GCM',
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
    },
  };
}

export async function decryptBackup(
  envelope: BackupPayloadEnvelope,
  passphrase: string,
): Promise<string> {
  try {
    const key = await deriveKeyFromPassphrase(
      passphrase,
      base64ToBytes(envelope.kdf.salt),
      envelope.kdf.iterations,
    );
    const plaintext = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: base64ToBytes(envelope.cipher.iv),
        additionalData: utf8(BACKUP_AAD),
        tagLength: 128,
      },
      key,
      base64ToBytes(envelope.cipher.ciphertext),
    );
    return fromUtf8(new Uint8Array(plaintext));
  } catch {
    throw new AppError('E_CRYPTO_BAD_PASSPHRASE', '备份口令不正确或文件已损坏');
  }
}
