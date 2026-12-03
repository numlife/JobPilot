import { describe, expect, it } from 'vitest';
import {
  EnvelopeSchema,
  PROTOCOL_VERSION,
  ProfileSaveSectionPayloadSchema,
  SecurityPassphrasePayloadSchema,
} from '@/infra/messaging/protocol';

const validEnvelope = {
  protocolVersion: PROTOCOL_VERSION,
  id: 'msg-12345678',
  type: 'app.ping',
  sentAt: 1_760_000_000_000,
  payload: {},
} as const;

describe('EnvelopeSchema', () => {
  it('接受合法信封', () => {
    expect(EnvelopeSchema.safeParse(validEnvelope).success).toBe(true);
  });

  it('拒绝不匹配的协议版本', () => {
    expect(EnvelopeSchema.safeParse({ ...validEnvelope, protocolVersion: 2 }).success).toBe(false);
  });

  it('拒绝未注册的消息类型', () => {
    expect(EnvelopeSchema.safeParse({ ...validEnvelope, type: 'os.exec' }).success).toBe(false);
  });

  it('拒绝缺失 trace 字段之外的多余字段', () => {
    expect(EnvelopeSchema.safeParse({ ...validEnvelope, traceId: 'x' }).success).toBe(false);
  });
});

describe('新增协议 payload', () => {
  it('接受解锁口令', () => {
    expect(
      SecurityPassphrasePayloadSchema.safeParse({ passphrase: 'long-enough-pass' }).success,
    ).toBe(true);
  });

  it('拒绝过短口令', () => {
    expect(SecurityPassphrasePayloadSchema.safeParse({ passphrase: '123' }).success).toBe(false);
  });

  it('拒绝未知资料分区', () => {
    const parsed = ProfileSaveSectionPayloadSchema.safeParse({
      profileId: '3f0f8f74-3a4a-4f3c-9f3d-0f6a1c2d3e4f',
      section: 'unknownSection',
      inputs: [],
    });
    expect(parsed.success).toBe(false);
  });
});
