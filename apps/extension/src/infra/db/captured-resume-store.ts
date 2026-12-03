import { CapturedFieldsSchema, type CapturedField } from '@/core/profile/capture';
import { AppError } from '@/core/shared/errors';
import { openRecord, sealRecord } from '@/infra/crypto/field-cipher';
import { isEncryptedValue } from '@/infra/crypto/envelope';
import type { Keyring } from '@/infra/crypto/keyring';
import type { JobPilotDB, MetaEntry } from './database';
import { z } from 'zod';

const SnapshotSchema = z
  .object({ id: z.uuid(), content: z.unknown().refine(isEncryptedValue) })
  .strict();

export function captureKey(profileId: string): string {
  return `capturedResume:${profileId}`;
}

/** 复用 meta 表存放加密快照；不把网页值加入可索引的明文字段。 */
export async function sealCapturedResume(
  profileId: string,
  fields: CapturedField[],
  keyring: Keyring,
): Promise<MetaEntry> {
  const parsed = CapturedFieldsSchema.safeParse(fields);
  if (!parsed.success)
    throw new AppError('E_INVALID_REQUEST', '采集资料格式不正确，请检查内容和归类');
  const key = await keyring.getKey();
  const value = await sealRecord(
    'capturedResumes',
    {
      id: profileId,
      content: JSON.stringify(parsed.data),
    },
    key,
  );
  return { key: captureKey(profileId), value };
}

export async function readCapturedResume(
  db: JobPilotDB,
  profileId: string,
  keyring: Keyring,
): Promise<CapturedField[]> {
  const stored = await db.meta.get(captureKey(profileId));
  if (stored === undefined) return [];
  const snapshot = SnapshotSchema.safeParse(stored.value);
  if (!snapshot.success || snapshot.data.id !== profileId)
    throw new AppError('E_DATA_CORRUPT', '网页采集资料已损坏');
  const opened = await openRecord('capturedResumes', snapshot.data, await keyring.getKey());
  if (typeof opened.content !== 'string')
    throw new AppError('E_DATA_CORRUPT', '网页采集资料已损坏');
  try {
    return CapturedFieldsSchema.parse(JSON.parse(opened.content));
  } catch {
    throw new AppError('E_DATA_CORRUPT', '网页采集资料已损坏');
  }
}
