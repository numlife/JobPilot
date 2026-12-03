import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SecurityService } from '@/application/security-service';
import { Keyring } from '@/infra/crypto/keyring';
import { MemoryKeyValueStore } from '@/infra/crypto/stores';
import { JobPilotDB } from '@/infra/db/database';

const TOKEN = 'jobpilot-secret-token-123';

let db: JobPilotDB;
let keyring: Keyring;
let service: SecurityService;

beforeEach(async () => {
  db = new JobPilotDB('security-token-test');
  await db.open();
  keyring = new Keyring(new MemoryKeyValueStore(), new MemoryKeyValueStore(), 10_000);
  service = new SecurityService(keyring, db, async () => 15);
  await service.initialize('test-passphrase');
});

afterEach(async () => {
  await db.delete();
});

describe('AI token 安全存储', () => {
  it('加密保存，不落明文', async () => {
    await service.setAiToken(TOKEN);
    expect(await service.aiTokenConfigured()).toBe(true);
    expect(await service.getAiToken()).toBe(TOKEN);

    const rows = await db.meta.toArray();
    expect(JSON.stringify(rows)).not.toContain(TOKEN);
  });

  it('清除后不再返回', async () => {
    await service.setAiToken(TOKEN);
    await service.setAiToken(null);
    expect(await service.aiTokenConfigured()).toBe(false);
    expect(await service.getAiToken()).toBeNull();
  });

  it('锁定后无法读取', async () => {
    await service.setAiToken(TOKEN);
    await service.lock();
    await expect(service.getAiToken()).rejects.toMatchObject({ code: 'E_CRYPTO_LOCKED' });
  });

  it('过短 token 被拒绝', async () => {
    await expect(service.setAiToken('short')).rejects.toMatchObject({ code: 'E_INVALID_REQUEST' });
  });
});
