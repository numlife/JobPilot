import { describe, expect, it } from 'vitest';
import { AppError } from '@/core/shared/errors';
import { encryptBackup, decryptBackup } from '@/infra/crypto/backup';
import { base64ToBytes, bytesToBase64 } from '@/infra/crypto/bytes';
import { decryptString, encryptString } from '@/infra/crypto/envelope';
import { Keyring } from '@/infra/crypto/keyring';
import { MemoryKeyValueStore } from '@/infra/crypto/stores';

const PASSPHRASE = 'correct-horse-battery';
const ITERATIONS = 10_000;

function createKeyring(): Keyring {
  return new Keyring(new MemoryKeyValueStore(), new MemoryKeyValueStore(), ITERATIONS);
}

describe('Keyring', () => {
  it('初始化后处于解锁状态，并可加解密字段', async () => {
    const keyring = createKeyring();
    await keyring.initialize(PASSPHRASE);

    const status = await keyring.status();
    expect(status).toEqual({ initialized: true, unlocked: true });

    const key = await keyring.getKey();
    const sealed = await encryptString(key, '13800138000', 'basics:id:phone');
    expect(sealed.ct).not.toContain('13800138000');
    expect(await decryptString(key, sealed, 'basics:id:phone')).toBe('13800138000');
  });

  it('错误口令被拒绝，且不破坏已有数据', async () => {
    const keyring = createKeyring();
    await keyring.initialize(PASSPHRASE);

    await expect(keyring.unlock('wrong-passphrase')).rejects.toMatchObject({
      code: 'E_CRYPTO_BAD_PASSPHRASE',
    });

    await keyring.unlock(PASSPHRASE);
    expect((await keyring.status()).unlocked).toBe(true);
  });

  it('锁定时拒绝取密钥', async () => {
    const keyring = createKeyring();
    await keyring.initialize(PASSPHRASE);
    await keyring.lock();

    await expect(keyring.getKey()).rejects.toMatchObject({ code: 'E_CRYPTO_LOCKED' });
    expect((await keyring.status()).unlocked).toBe(false);
  });

  it('密文被篡改时抛出 E_CRYPTO_TAMPERED', async () => {
    const keyring = createKeyring();
    await keyring.initialize(PASSPHRASE);
    const key = await keyring.getKey();

    const sealed = await encryptString(key, 'secret-value', 'basics:id:phone');
    const bytes = base64ToBytes(sealed.ct);
    const first = bytes[0] ?? 0;
    bytes[0] = first ^ 0x01;

    await expect(
      decryptString(key, { ...sealed, ct: bytesToBase64(bytes) }, 'basics:id:phone'),
    ).rejects.toMatchObject({ code: 'E_CRYPTO_TAMPERED' });
  });

  it('AAD 不匹配时拒绝解密（防止密文搬运）', async () => {
    const keyring = createKeyring();
    await keyring.initialize(PASSPHRASE);
    const key = await keyring.getKey();

    const sealed = await encryptString(key, 'secret-value', 'basics:record-a:phone');
    await expect(decryptString(key, sealed, 'basics:record-b:phone')).rejects.toMatchObject({
      code: 'E_CRYPTO_TAMPERED',
    });
  });

  it('修改口令后旧口令失效、新口令可用', async () => {
    const keyring = createKeyring();
    await keyring.initialize(PASSPHRASE);
    const key = await keyring.getKey();
    const sealed = await encryptString(key, 'payload', 'test:1:field');

    await keyring.changePassphrase(PASSPHRASE, 'next-passphrase-123');
    await keyring.lock();

    await expect(keyring.unlock(PASSPHRASE)).rejects.toBeInstanceOf(AppError);
    await keyring.unlock('next-passphrase-123');

    const reopened = await keyring.getKey();
    expect(await decryptString(reopened, sealed, 'test:1:field')).toBe('payload');
  });

  it('模拟 Service Worker 重启后可从 session 恢复密钥', async () => {
    const local = new MemoryKeyValueStore();
    const session = new MemoryKeyValueStore();
    const first = new Keyring(local, session, ITERATIONS);
    await first.initialize(PASSPHRASE);

    const key = await first.getKey();
    const sealed = await encryptString(key, 'restored-value', 'test:1:field');

    const second = new Keyring(local, session, ITERATIONS);
    const restored = await second.getKey();
    expect(await decryptString(restored, sealed, 'test:1:field')).toBe('restored-value');
  });

  it('重复初始化被拒绝', async () => {
    const keyring = createKeyring();
    await keyring.initialize(PASSPHRASE);
    await expect(keyring.initialize(PASSPHRASE)).rejects.toMatchObject({
      code: 'E_CRYPTO_ALREADY_INITIALIZED',
    });
  });

  it('重置后回到未初始化状态', async () => {
    const keyring = createKeyring();
    await keyring.initialize(PASSPHRASE);
    await keyring.reset();

    expect(await keyring.isInitialized()).toBe(false);
    expect((await keyring.status()).unlocked).toBe(false);
  });
});

describe('Backup envelope', () => {
  it('加密备份可往返，错误口令被拒绝', async () => {
    const envelope = await encryptBackup('{"hello":"world"}', 'backup-pass-123', ITERATIONS);
    expect(envelope.cipher.ciphertext).not.toContain('hello');

    await expect(decryptBackup(envelope, 'backup-pass-123')).resolves.toBe('{"hello":"world"}');
    await expect(decryptBackup(envelope, 'wrong-pass-123')).rejects.toMatchObject({
      code: 'E_CRYPTO_BAD_PASSPHRASE',
    });
  });
});
