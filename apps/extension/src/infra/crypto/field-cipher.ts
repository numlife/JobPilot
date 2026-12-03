import { SENSITIVE_FIELDS, type SensitiveTable } from '@/core/profile/sensitive';
import { AppError } from '@/core/shared/errors';
import { decryptString, encryptString, isEncryptedValue } from './envelope';

export function sensitiveFieldsFor(table: SensitiveTable): string[] {
  return SENSITIVE_FIELDS.filter((def) => def.table === table).map((def) => def.field);
}

function aadFor(table: SensitiveTable, recordId: string, field: string): string {
  return `${table}:${recordId}:${field}`;
}

/** 写库前加密敏感字段；其余字段原样返回。 */
export async function sealRecord<T extends { id: string }>(
  table: SensitiveTable,
  record: T,
  key: CryptoKey,
): Promise<T> {
  const output: Record<string, unknown> = { ...record };

  for (const def of SENSITIVE_FIELDS) {
    if (def.table !== table) {
      continue;
    }
    const value = output[def.field];
    if (value === null || value === undefined || value === '' || isEncryptedValue(value)) {
      continue;
    }
    if (def.type === 'number' && typeof value !== 'number') {
      continue;
    }
    output[def.field] = await encryptString(
      key,
      String(value),
      aadFor(table, record.id, def.field),
    );
  }

  // SAFETY: 只替换登记过的敏感字段，记录结构不变。
  return output as T;
}

/** 读库后解密敏感字段。未加密的历史值按原样返回，便于平滑迁移。 */
export async function openRecord<T extends { id: string }>(
  table: SensitiveTable,
  record: T,
  key: CryptoKey,
): Promise<T> {
  const output: Record<string, unknown> = { ...record };

  for (const def of SENSITIVE_FIELDS) {
    if (def.table !== table) {
      continue;
    }
    const value = output[def.field];
    if (!isEncryptedValue(value)) {
      continue;
    }

    const plaintext = await decryptString(key, value, aadFor(table, record.id, def.field));
    if (def.type === 'number') {
      const parsed = Number(plaintext);
      if (!Number.isFinite(parsed)) {
        throw new AppError('E_DATA_CORRUPT', `字段 ${def.field} 的密文内容不是有效数字`);
      }
      output[def.field] = parsed;
    } else {
      output[def.field] = plaintext;
    }
  }

  // SAFETY: 仅替换登记过的敏感字段，记录结构不变。
  return output as T;
}
