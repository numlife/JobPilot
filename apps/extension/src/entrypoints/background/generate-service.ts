import type { EvidenceItem, GenerationFlag } from '@jobpilot/shared';
import type { ProfileBundle } from '@/core/profile/models';
import { buildEvidenceIndex, compactEvidence, type EvidenceEntry } from '@/core/matching/evidence';
import type { ProfileService } from '@/application/profile-service';
import type { SecurityService } from '@/application/security-service';
import { AppError } from '@/core/shared/errors';
import { requestGeneration } from '@/infra/ai/client';
import { readSettings } from '@/infra/settings/repository';

export interface GenerateRunPayload {
  task:
    | 'project_intro'
    | 'research_intro'
    | 'self_evaluation'
    | 'motivation'
    | 'job_question_answer'
    | 'cover_letter_snippet';
  question: string;
  maxChars: number;
  tone: 'professional' | 'concise' | 'warm';
}

export interface GenerateRunResult {
  text: string;
  flags: GenerationFlag[];
  confidence: number;
  usedEvidenceIds: string[];
  evidenceCount: number;
  model: string;
}

const PROJECT_CONCEPTS = [
  'project.name',
  'project.role',
  'project.background',
  'project.responsibilities',
  'project.achievements',
  'project.techStack',
];
const WORK_CONCEPTS = [
  'work.company',
  'work.title',
  'work.description',
  'work.achievements',
  'work.techStack',
];
const OPEN_TASKS = new Set([
  'self_evaluation',
  'motivation',
  'job_question_answer',
  'cover_letter_snippet',
]);

function selectEvidence(bundle: ProfileBundle, task: GenerateRunPayload['task']): EvidenceItem[] {
  const index = buildEvidenceIndex(bundle);
  const entries: EvidenceEntry[] = [];

  const pushConcept = (concept: string): void => {
    const list = index.byConcept.get(concept) ?? [];
    entries.push(...list.slice(0, 2));
  };

  if (task === 'project_intro' || task === 'research_intro') {
    for (const concept of PROJECT_CONCEPTS) {
      pushConcept(concept);
    }
    for (const concept of WORK_CONCEPTS) {
      pushConcept(concept);
    }
  } else if (OPEN_TASKS.has(task)) {
    entries.push(...index.qa.slice(0, 4).map((item) => item.entry));
    for (const concept of ['work.company', 'work.title', 'work.achievements']) {
      pushConcept(concept);
    }
    for (const concept of ['project.name', 'project.role', 'project.achievements']) {
      pushConcept(concept);
    }
    pushConcept('skill.name');
    pushConcept('basics.summary');
  }

  return compactEvidence(entries).slice(0, 12);
}

export class GenerateService {
  constructor(
    private readonly profiles: ProfileService,
    private readonly security: SecurityService,
  ) {}

  async run(payload: GenerateRunPayload): Promise<GenerateRunResult> {
    const settings = await readSettings();
    if (!settings.ai.enabled) {
      throw new AppError('E_AI_OFFLINE', '本地 AI 未启用，请先在设置中开启');
    }

    const status = await this.security.status();
    if (!status.unlocked) {
      throw new AppError('E_CRYPTO_LOCKED', '资料库已锁定，请先解锁');
    }

    const list = await this.profiles.listProfiles();
    const profile = list.find((item) => item.isDefault === 1) ?? list[0];
    if (profile === undefined) {
      throw new AppError('E_PROFILE_NOT_FOUND', '请先创建一份个人资料');
    }
    const bundle = await this.profiles.getBundle(profile.id);
    const evidence = selectEvidence(bundle, payload.task);
    if (evidence.length === 0) {
      throw new AppError('E_NO_EVIDENCE', '资料库缺少可用证据，请先补充经历或问答');
    }

    const token = await this.security.getAiToken().catch(() => null);
    const result = await requestGeneration({
      settings,
      task: payload.task,
      question: payload.question,
      maxChars: payload.maxChars,
      tone: payload.tone,
      evidence,
      traceId: crypto.randomUUID(),
      ...(token === null ? {} : { token }),
    });

    return {
      text: result.text,
      flags: result.flags,
      confidence: result.confidence,
      usedEvidenceIds: result.usedEvidenceIds,
      evidenceCount: evidence.length,
      model: settings.ai.model,
    };
  }

  /** 把生成结果保存为常见问答，供后续匹配复用。 */
  async saveToQa(input: {
    question: string;
    answer: string;
    maxChars: number | null;
  }): Promise<{ profileId: string; count: number }> {
    const list = await this.profiles.listProfiles();
    const profile = list.find((item) => item.isDefault === 1) ?? list[0];
    if (profile === undefined) {
      throw new AppError('E_PROFILE_NOT_FOUND', '请先创建一份个人资料');
    }
    const bundle = await this.profiles.getBundle(profile.id);
    const inputs = bundle.qaPairs.map((pair) => ({
      question: pair.question,
      answer: pair.answer,
      tags: pair.tags,
      maxChars: pair.maxChars,
    }));
    inputs.push({
      question: input.question,
      answer: input.answer,
      tags: ['AI 生成'],
      maxChars: input.maxChars,
    });
    await this.profiles.saveSection(profile.id, 'qaPairs', inputs);
    return { profileId: profile.id, count: inputs.length };
  }
}
