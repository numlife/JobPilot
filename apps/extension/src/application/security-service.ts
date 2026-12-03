import { browser } from 'wxt/browser';
import { AppError } from '@/core/shared/errors';
import type { Keyring } from '@/infra/crypto/keyring';
import { decryptString, encryptString, isEncryptedValue } from '@/infra/crypto/envelope';
import type { JobPilotDB } from '@/infra/db/database';

const AI_TOKEN_KEY = 'aiToken';
const AI_TOKEN_AAD = 'meta:aiToken';

export interface SecurityStatus {
  initialized: boolean;
  unlocked: boolean;
  autoLockMinutes: number;
}

export class SecurityService {
  constructor(
    private readonly keyring: Keyring,
    private readonly db: JobPilotDB,
    private readonly readAutoLockMinutes: () => Promise<number>,
  ) {}

  async status(): Promise<SecurityStatus> {
    const autoLockMinutes = await this.readAutoLockMinutes();
    this.keyring.setAutoLockMinutes(autoLockMinutes);
    const status = await this.keyring.status();
    return { ...status, autoLockMinutes };
  }

  async initialize(passphrase: string): Promise<SecurityStatus> {
    try {
      await this.keyring.initialize(passphrase);
      await this.audit('security.initialize', 'ok');
    } catch (error) {
      await this.audit('security.initialize', 'error');
      throw error;
    }
    return this.status();
  }

  async unlock(passphrase: string): Promise<SecurityStatus> {
    try {
      await this.keyring.unlock(passphrase);
      await this.audit('security.unlock', 'ok');
    } catch (error) {
      await this.audit('security.unlock', 'error');
      throw error;
    }
    return this.status();
  }

  async lock(): Promise<SecurityStatus> {
    await this.keyring.lock();
    await this.audit('security.lock', 'ok');
    return this.status();
  }

  async changePassphrase(current: string, next: string): Promise<SecurityStatus> {
    try {
      await this.keyring.changePassphrase(current, next);
      await this.audit('security.changePassphrase', 'ok');
    } catch (error) {
      await this.audit('security.changePassphrase', 'error');
      throw error;
    }
    return this.status();
  }

  /** AI 服务 token 是否存在（不解密，锁定状态也可用）。 */
  async aiTokenConfigured(): Promise<boolean> {
    const entry = await this.db.meta.get(AI_TOKEN_KEY);
    return entry !== undefined && entry.value !== null;
  }

  /** 读取 AI token；需要已解锁。 */
  async getAiToken(): Promise<string | null> {
    const entry = await this.db.meta.get(AI_TOKEN_KEY);
    if (entry === undefined || entry.value === null) {
      return null;
    }
    if (!isEncryptedValue(entry.value)) {
      await this.db.meta.delete(AI_TOKEN_KEY);
      return null;
    }
    const key = await this.keyring.getKey();
    try {
      return await decryptString(key, entry.value, AI_TOKEN_AAD);
    } catch {
      throw new AppError('E_CRYPTO_TAMPERED', 'AI token 解密失败');
    }
  }

  /** 写入或清除 AI token（AES-GCM 加密后存 meta 表）。 */
  async setAiToken(token: string | null): Promise<void> {
    if (token === null || token.trim() === '') {
      await this.db.meta.delete(AI_TOKEN_KEY);
      await this.audit('security.clearAiToken', 'ok');
      return;
    }
    const value = token.trim();
    if (value.length < 8 || value.length > 200) {
      throw new AppError('E_INVALID_REQUEST', 'token 长度需在 8–200 之间');
    }
    const key = await this.keyring.getKey();
    const encrypted = await encryptString(key, value, AI_TOKEN_AAD);
    await this.db.meta.put({ key: AI_TOKEN_KEY, value: encrypted });
    await this.audit('security.setAiToken', 'ok');
  }

  /** 清空资料库、历史、学习与所有本地键值，恢复到首次安装状态。 */
  async resetAll(): Promise<SecurityStatus> {
    await this.db.transaction(
      'rw',
      [
        this.db.profiles,
        this.db.basics,
        this.db.educations,
        this.db.workExperiences,
        this.db.projects,
        this.db.skills,
        this.db.certificates,
        this.db.awards,
        this.db.jobIntents,
        this.db.qaPairs,
        this.db.meta,
        this.db.auditLog,
        this.db.fills,
        this.db.fillRecords,
        this.db.fieldMappings,
      ],
      async () => {
        await Promise.all([
          this.db.profiles.clear(),
          this.db.basics.clear(),
          this.db.educations.clear(),
          this.db.workExperiences.clear(),
          this.db.projects.clear(),
          this.db.skills.clear(),
          this.db.certificates.clear(),
          this.db.awards.clear(),
          this.db.jobIntents.clear(),
          this.db.qaPairs.clear(),
          this.db.meta.clear(),
          this.db.auditLog.clear(),
          this.db.fills.clear(),
          this.db.fillRecords.clear(),
          this.db.fieldMappings.clear(),
        ]);
      },
    );
    await this.keyring.reset();

    // 清空 storage.local / session 中的扩展键，避免设置、扫描、匹配、撤销残留。
    const [local, session] = await Promise.all([
      browser.storage.local.get(null),
      browser.storage.session.get(null),
    ]);
    const localKeys = Object.keys(local).filter((key) => key.startsWith('jobpilot'));
    const sessionKeys = Object.keys(session).filter((key) => key.startsWith('jobpilot'));
    await Promise.all([
      localKeys.length === 0 ? Promise.resolve() : browser.storage.local.remove(localKeys),
      sessionKeys.length === 0 ? Promise.resolve() : browser.storage.session.remove(sessionKeys),
    ]);
    return this.status();
  }

  setAutoLockMinutes(minutes: number): void {
    this.keyring.setAutoLockMinutes(minutes);
  }

  private async audit(action: string, result: 'ok' | 'error'): Promise<void> {
    try {
      await this.db.auditLog.add({
        id: crypto.randomUUID(),
        ts: Date.now(),
        action,
        target: 'keyring',
        result,
      });
    } catch {
      // 审计写入失败不应影响主流程。
    }
  }
}
