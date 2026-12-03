import type { FieldMapping, LearningStats } from '@/core/history/models';
import { mappingSignature } from '@/core/history/signature';
import type { JobPilotDB } from '../database';

function hashKey(input: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * 站点级学习：用户未修改的 verified 填写会累加命中。
 * 只影响同 host + 同标签签名；命中 2 次后 Tier1 才采用。
 */
export class LearningRepository {
  constructor(private readonly db: JobPilotDB) {}

  async recordHit(
    host: string,
    label: string,
    control: string,
    concept: string,
  ): Promise<FieldMapping> {
    const signature = mappingSignature(label, control);
    const id = `lm_${hashKey(`${host}|${signature}`)}`;
    const existing = await this.db.fieldMappings.get(id);
    const hitCount = (existing?.hitCount ?? 0) + 1;
    const mapping: FieldMapping = {
      id,
      hostPattern: host,
      labelSignature: signature,
      concept,
      hitCount,
      missCount: existing?.missCount ?? 0,
      weight: Math.min(0.99, 0.5 + 0.1 * hitCount),
      updatedAt: Date.now(),
    };
    await this.db.fieldMappings.put(mapping);
    return mapping;
  }

  /** 只返回命中 ≥ 2 的映射，避免一次偶然就改变匹配。 */
  async lookup(host: string): Promise<Map<string, string>> {
    if (host === '') {
      return new Map();
    }
    const rows = await this.db.fieldMappings.where('hostPattern').equals(host).toArray();
    const map = new Map<string, string>();
    for (const row of rows) {
      if (row.hitCount >= 2) {
        map.set(row.labelSignature, row.concept);
      }
    }
    return map;
  }

  async stats(): Promise<LearningStats> {
    const count = await this.db.fieldMappings.count();
    const last = await this.db.fieldMappings.orderBy('updatedAt').last();
    return { count, lastUpdatedAt: last?.updatedAt ?? null };
  }

  async clear(): Promise<void> {
    await this.db.fieldMappings.clear();
  }
}
