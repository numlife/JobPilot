import { z } from 'zod';
import { AppError } from '@/core/shared/errors';
import { base64ToBytes, bytesToBase64, randomBytes, type Bytes } from './bytes';
import { decryptString, encryptString, type EncryptedValue } from './envelope';
import { DEFAULT_KDF_ITERATIONS, deriveKeyFromPassphrase } from './kdf';
import type { KeyValueStore } from './stores';

const KEYRING_KEY = 'jobpilot.keyring.v1';
const SESSION_KEY = 'jobpilot.session.v1';
const VERIFY_TEXT = 'jobpilot.verify.v1';
const TOUCH_INTERVAL_MS = 30_000;

const EncryptedValueSchema: z.ZodType<EncryptedValue> = z
  .object({
    v: z.literal(1),
    alg: z.literal('A256GCM'),
    kid: z.string(),
    iv: z.string(),
    ct: z.string(),
    aad: z.string(),
  })
  .strict();

const KeyringRecordSchema = z
  .object({
    v: z.literal(1),
    salt: z.string(),
    iterations: z.number().int().min(10_000),
    wrappedDek: EncryptedValueSchema,
    verifier: EncryptedValueSchema,
    createdAt: z.number().int().min(0),
    updatedAt: z.number().int().min(0),
  })
  .strict();

const SessionRecordSchema = z
  .object({
    dek: z.string(),
    unlockedAt: z.number().int().min(0),
    lastUsedAt: z.number().int().min(0),
  })
  .strict();

type KeyringRecord = z.infer<typeof KeyringRecordSchema>;
type SessionRecord = z.infer<typeof SessionRecordSchema>;

export interface KeyringStatus {
  initialized: boolean;
  unlocked: boolean;
}

async function importDek(raw: Bytes): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
}

function assertPassphrase(passphrase: string): void {
  if (passphrase.length < 8) {
    throw new AppError('E_INVALID_REQUEST', '口令至少 8 个字符');
  }
  if (passphrase.length > 128) {
    throw new AppError('E_INVALID_REQUEST', '口令不能超过 128 个字符');
  }
}

/**
 * 密钥环：
 * - 随机 DEK 加密资料字段
 * - 口令经 PBKDF2 派生 KEK，包裹 DEK
 * - 解锁后的 DEK 只存 storage.session（浏览器会话内存），关闭浏览器即失效
 */
export class Keyring {
  private cachedKey: CryptoKey | null = null;
  private cachedRaw: Bytes | null = null;
  private lastTouchAt = 0;
  private autoLockMinutes = 15;

  constructor(
    private readonly local: KeyValueStore,
    private readonly session: KeyValueStore,
    private readonly iterations = DEFAULT_KDF_ITERATIONS,
  ) {}

  setAutoLockMinutes(minutes: number): void {
    this.autoLockMinutes = Math.max(0, Math.min(240, Math.trunc(minutes)));
  }

  async isInitialized(): Promise<boolean> {
    return (await this.readRecord()) !== null;
  }

  async status(): Promise<KeyringStatus> {
    const initialized = await this.isInitialized();
    if (!initialized) {
      return { initialized: false, unlocked: false };
    }
    if (this.cachedKey !== null) {
      return { initialized: true, unlocked: !this.isExpired(await this.readSession()) };
    }
    const session = await this.readSession();
    return { initialized: true, unlocked: session !== null && !this.isExpired(session) };
  }

  async initialize(passphrase: string): Promise<void> {
    if (await this.isInitialized()) {
      throw new AppError('E_CRYPTO_ALREADY_INITIALIZED', '资料库已初始化');
    }
    assertPassphrase(passphrase);

    const salt = randomBytes(16);
    const kek = await deriveKeyFromPassphrase(passphrase, salt, this.iterations);
    const rawDek = randomBytes(32);
    const dek = await importDek(rawDek);

    const now = Date.now();
    const record: KeyringRecord = {
      v: 1,
      salt: bytesToBase64(salt),
      iterations: this.iterations,
      wrappedDek: await encryptString(kek, bytesToBase64(rawDek), 'keyring:dek:v1'),
      verifier: await encryptString(dek, VERIFY_TEXT, 'keyring:verify:v1'),
      createdAt: now,
      updatedAt: now,
    };

    await this.local.set(KEYRING_KEY, record);
    await this.setSession(rawDek);
    this.cachedKey = dek;
    this.cachedRaw = rawDek;
  }

  async unlock(passphrase: string): Promise<void> {
    const record = await this.readRecord();
    if (record === null) {
      throw new AppError('E_CRYPTO_NOT_INITIALIZED', '资料库尚未初始化');
    }

    let rawBase64: string;
    try {
      const kek = await deriveKeyFromPassphrase(
        passphrase,
        base64ToBytes(record.salt),
        record.iterations,
      );
      rawBase64 = await decryptString(kek, record.wrappedDek, 'keyring:dek:v1');
    } catch {
      throw new AppError('E_CRYPTO_BAD_PASSPHRASE', '口令不正确');
    }

    const rawDek = base64ToBytes(rawBase64);
    const dek = await importDek(rawDek);

    try {
      const verifier = await decryptString(dek, record.verifier, 'keyring:verify:v1');
      if (verifier !== VERIFY_TEXT) {
        throw new Error('verifier mismatch');
      }
    } catch {
      throw new AppError('E_CRYPTO_TAMPERED', '密钥校验失败，本地数据可能已损坏');
    }

    await this.setSession(rawDek);
    this.cachedKey = dek;
    this.cachedRaw = rawDek;
  }

  async lock(): Promise<void> {
    this.cachedKey = null;
    this.cachedRaw = null;
    this.lastTouchAt = 0;
    await this.session.remove(SESSION_KEY);
  }

  async changePassphrase(current: string, next: string): Promise<void> {
    assertPassphrase(next);
    await this.unlock(current);
    if (this.cachedRaw === null) {
      throw new AppError('E_CRYPTO_LOCKED', '资料库未解锁');
    }

    const record = await this.readRecord();
    if (record === null) {
      throw new AppError('E_CRYPTO_NOT_INITIALIZED', '资料库尚未初始化');
    }

    const salt = randomBytes(16);
    const kek = await deriveKeyFromPassphrase(next, salt, this.iterations);
    const updated: KeyringRecord = {
      ...record,
      salt: bytesToBase64(salt),
      iterations: this.iterations,
      wrappedDek: await encryptString(kek, bytesToBase64(this.cachedRaw), 'keyring:dek:v1'),
      updatedAt: Date.now(),
    };
    await this.local.set(KEYRING_KEY, updated);
  }

  async reset(): Promise<void> {
    await this.local.remove(KEYRING_KEY);
    await this.lock();
  }

  /**
   * 所有加解密操作前必须调用；同时处理自动锁定。
   */
  async getKey(): Promise<CryptoKey> {
    if (this.cachedKey !== null && this.cachedRaw !== null) {
      await this.assertNotExpired();
      await this.touch();
      return this.cachedKey;
    }

    const session = await this.readSession();
    if (session === null) {
      throw new AppError('E_CRYPTO_LOCKED', '资料库已锁定，请先解锁');
    }
    await this.assertNotExpired();

    const raw = base64ToBytes(session.dek);
    const key = await importDek(raw);
    this.cachedKey = key;
    this.cachedRaw = raw;
    await this.touch();
    return key;
  }

  private async assertNotExpired(): Promise<void> {
    const session = await this.readSession();
    if (this.isExpired(session)) {
      await this.lock();
      throw new AppError('E_CRYPTO_LOCKED', '长时间未操作，资料库已自动锁定');
    }
  }

  private isExpired(session: SessionRecord | null): boolean {
    if (session === null) {
      return true;
    }
    if (this.autoLockMinutes === 0) {
      return false;
    }
    return Date.now() - session.lastUsedAt > this.autoLockMinutes * 60_000;
  }

  private async touch(): Promise<void> {
    const now = Date.now();
    if (now - this.lastTouchAt < TOUCH_INTERVAL_MS) {
      return;
    }
    const session = await this.readSession();
    if (session === null) {
      return;
    }
    this.lastTouchAt = now;
    await this.session.set(SESSION_KEY, { ...session, lastUsedAt: now });
  }

  private async setSession(rawDek: Bytes): Promise<void> {
    const now = Date.now();
    const record: SessionRecord = {
      dek: bytesToBase64(rawDek),
      unlockedAt: now,
      lastUsedAt: now,
    };
    this.lastTouchAt = now;
    await this.session.set(SESSION_KEY, record);
  }

  private async readSession(): Promise<SessionRecord | null> {
    const raw = await this.session.get(SESSION_KEY);
    if (raw === undefined || raw === null) {
      return null;
    }
    const parsed = SessionRecordSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  }

  private async readRecord(): Promise<KeyringRecord | null> {
    const raw = await this.local.get(KEYRING_KEY);
    if (raw === undefined || raw === null) {
      return null;
    }
    const parsed = KeyringRecordSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError('E_DATA_CORRUPT', '密钥记录损坏，无法解锁');
    }
    return parsed.data;
  }
}
