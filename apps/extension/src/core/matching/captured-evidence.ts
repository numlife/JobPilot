import type { ProfileBundle } from '@/core/profile/models';
import { CONCEPT_BY_ID } from './concepts';
import type { EvidenceIndex } from './evidence';

/** 采集事实按已确认概念加入本地索引，重复经历保留多个候选让用户选择。 */
export function addCapturedEvidence(index: EvidenceIndex, profile: ProfileBundle): void {
  for (const [position, field] of (profile.capturedFields ?? []).entries()) {
    const definition = field.concept === null ? undefined : CONCEPT_BY_ID.get(field.concept);
    if (definition === undefined) continue;
    const entry = {
      evidenceId: `ev_cap${position.toString(36).padStart(4, '0')}`,
      concept: definition.concept,
      kind: definition.kind,
      // 模型只看到字段类型和 evidenceId；原始采集值只在本地还原。
      text: `网页已采集资料：${definition.aliases.zh[0] ?? definition.concept}`,
      display: field.value,
      path: `网页采集 › 第 ${position + 1} 项 › ${field.section ?? '未分区'} › ${field.label}`,
      captured: true,
    };
    const candidates = index.byConcept.get(entry.concept) ?? [];
    candidates.push(entry);
    index.byConcept.set(entry.concept, candidates);
    index.byId.set(entry.evidenceId, entry);
    if (entry.concept.startsWith('qa.')) index.qa.push({ entry, question: field.label });
  }
}
