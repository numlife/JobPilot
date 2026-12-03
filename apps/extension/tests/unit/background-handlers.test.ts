import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServices, type AppServices } from '@/entrypoints/background/container';
import { registerMessageHandlers } from '@/entrypoints/background/handlers';
import { EnvelopeResponseSchema, createEnvelope } from '@/infra/messaging/protocol';
import type { MessageType, EnvelopeResponse } from '@/infra/messaging/protocol';
import { JobPilotDB } from '@/infra/db/database';
import { ProfileBundleSchema, ProfileSchema } from '@/core/profile/models';
import { DEFAULT_SETTINGS } from '@/core/settings/schema';

type Sender = { id?: string; url?: string; tab?: { id: number } };
type Listener = (message: unknown, sender: Sender, reply: (value: unknown) => void) => boolean;
const mock = vi.hoisted(() => {
  const local: Record<string, unknown> = {};
  const session: Record<string, unknown> = {};
  function area(values: Record<string, unknown>) {
    return {
      get: async (key: string | null) => (key === null ? { ...values } : { [key]: values[key] }),
      set: async (entries: Record<string, unknown>) => {
        Object.assign(values, entries);
      },
      remove: async (keys: string | string[]) => {
        for (const key of typeof keys === 'string' ? [keys] : keys) delete values[key];
      },
    };
  }
  const state: { listener?: Listener } = {};
  return {
    local,
    session,
    state,
    api: {
      runtime: {
        id: 'unit-extension',
        getURL: (path: string) => `chrome-extension://unit-extension${path}`,
        getManifest: () => ({ version: '1.1.0' }),
        onMessage: {
          addListener: (listener: Listener) => {
            state.listener = listener;
          },
        },
      },
      storage: { local: area(local), session: area(session) },
    },
  };
});
vi.mock('wxt/browser', () => ({ browser: mock.api }));

let services: AppServices;
const sender: Sender = {
  id: 'unit-extension',
  url: 'chrome-extension://unit-extension/dashboard.html',
  tab: { id: 1 },
};

async function call(type: MessageType, payload: unknown = {}): Promise<EnvelopeResponse> {
  const listener = mock.state.listener;
  if (listener === undefined) throw new Error('listener missing');
  return new Promise((resolve, reject) => {
    if (
      !listener(createEnvelope(type, payload), sender, (raw) =>
        resolve(EnvelopeResponseSchema.parse(raw)),
      )
    )
      reject(new Error('unexpected rejection'));
  });
}
function data(response: EnvelopeResponse): unknown {
  if (!response.ok) throw new Error(response.error.message);
  return response.data;
}

beforeEach(() => {
  for (const key of Object.keys(mock.local)) delete mock.local[key];
  for (const key of Object.keys(mock.session)) delete mock.session[key];
  services = createServices();
  registerMessageHandlers(services);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await new JobPilotDB().delete();
});

describe('扩展页消息回归与采集边界', () => {
  it('允许带 tab 信息的本扩展页，拒绝网页内容脚本和其他扩展', async () => {
    expect(data(await call('app.ping'))).toMatchObject({ version: '1.1.0', protocolVersion: 1 });
    const listener = mock.state.listener;
    if (listener === undefined) throw new Error('listener missing');
    const reply = vi.fn();
    expect(
      listener(createEnvelope('capture.save', {}), { id: 'other', url: sender.url ?? '' }, reply),
    ).toBe(false);
    expect(
      listener(
        createEnvelope('capture.save', {}),
        { id: sender.id ?? '', url: 'https://example.com/' },
        reply,
      ),
    ).toBe(false);
    expect(listener(createEnvelope('capture.save', {}), { id: sender.id ?? '' }, reply)).toBe(
      false,
    );
    expect(reply).not.toHaveBeenCalled();
  });

  it('拒绝非法信封和采集参数，不写入任何资料', async () => {
    const listener = mock.state.listener;
    if (listener === undefined) throw new Error('listener missing');
    const reply = vi.fn();
    expect(listener({ type: 'not-supported' }, sender, reply)).toBe(true);
    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: false,
        error: expect.objectContaining({ code: 'E_PROTOCOL_INVALID' }),
      }),
    );
    expect(await call('capture.save', { name: 'bad', fields: [] })).toMatchObject({
      ok: false,
      error: { code: 'E_PROTOCOL_INVALID' },
    });
    expect(data(await call('profile.list'))).toEqual([]);
    expect(await call('content.capture')).toMatchObject({
      ok: false,
      error: { code: 'E_PROTOCOL_UNKNOWN_TYPE' },
    });
  });

  it('采集扫描路由传递指定 tabId，保存后能够取回、设默认和重置清理', async () => {
    data(await call('security.initialize', { passphrase: 'handler-test-passphrase' }));
    const preview = {
      fields: [
        {
          id: 'capture-phone',
          label: '手机号',
          section: null,
          concept: 'basics.phone',
          value: '13800000000',
        },
      ],
      summary: {
        total: 1,
        fillable: 1,
        skippedHidden: 0,
        skippedDangerous: 0,
        skippedUnsupported: 0,
        durationMs: 1,
        truncated: false,
      },
      omitted: 0,
    };
    const scan = vi.spyOn(services.capture, 'scan').mockResolvedValue(preview);
    expect(data(await call('capture.scan', { tabId: 3 }))).toEqual(preview);
    expect(scan).toHaveBeenCalledWith(3);
    const profile = ProfileSchema.parse(
      data(await call('capture.save', { name: '采集版本', fields: preview.fields })),
    );
    const bundle = ProfileBundleSchema.parse(data(await call('profile.get', { id: profile.id })));
    expect(bundle.capturedFields).toEqual(preview.fields);
    data(await call('profile.setDefault', { id: profile.id }));
    expect(data(await call('profile.list'))).toEqual([
      expect.objectContaining({ id: profile.id, isDefault: 1 }),
    ]);
    await mock.api.storage.session.set({ 'jobpilot.testCache': 'sample' });
    data(await call('security.reset', { confirm: 'DELETE' }));
    expect(data(await call('security.status'))).toMatchObject({
      initialized: false,
      unlocked: false,
    });
    expect(Object.keys(await mock.api.storage.session.get(null))).toHaveLength(0);
    expect(data(await call('profile.list'))).toEqual([]);
  });

  it('原有版本管理消息仍可创建、改名、复制、导出、导入和删除', async () => {
    data(await call('security.initialize', { passphrase: 'handler-test-passphrase' }));
    const profile = ProfileSchema.parse(
      data(await call('profile.create', { name: '手动版本', targetRole: null })),
    );
    data(await call('profile.update', { id: profile.id, name: '已改名', targetRole: '开发' }));
    const copy = ProfileSchema.parse(
      data(await call('profile.duplicate', { id: profile.id, name: '副本' })),
    );
    expect(copy.id).not.toBe(profile.id);
    const file = await services.profiles.exportProfile(copy.id, 'json');
    expect(data(await call('profile.export', { id: copy.id, format: 'json' }))).toMatchObject({
      fileName: file.fileName,
    });
    expect(
      data(await call('profile.import', { content: file.content, format: 'json' })),
    ).toMatchObject({ name: '副本（导入）' });
    expect(data(await call('profile.search', { query: '副本' }))).toHaveLength(2);
    data(await call('profile.delete', { id: profile.id }));
    expect(data(await call('profile.list'))).toHaveLength(2);
  });

  it('安全状态和设置消息仍可使用，锁定后采集保存失败，解锁后恢复', async () => {
    const passphrase = 'handler-test-passphrase';
    data(await call('security.initialize', { passphrase }));
    expect(data(await call('settings.get'))).toMatchObject(DEFAULT_SETTINGS);
    const settings = { ...DEFAULT_SETTINGS, security: { autoLockMinutes: 30 } };
    expect(data(await call('settings.update', { settings }))).toMatchObject(settings);
    expect(data(await call('security.aiTokenStatus'))).toEqual({ configured: false });
    data(await call('security.setAiToken', { token: 'handler-test-token' }));
    expect(data(await call('security.aiTokenStatus'))).toEqual({ configured: true });
    data(await call('security.lock'));
    expect(data(await call('security.status'))).toMatchObject({ unlocked: false });
    expect(
      await call('capture.save', {
        name: '锁定版本',
        fields: [
          { id: 'a', label: '姓名', section: null, concept: 'basics.fullName', value: '示例用户' },
        ],
      }),
    ).toMatchObject({ ok: false, error: { code: 'E_CRYPTO_LOCKED' } });
    data(await call('security.unlock', { passphrase }));
    expect(data(await call('security.status'))).toMatchObject({ unlocked: true });
    data(
      await call('security.changePassphrase', {
        current: passphrase,
        next: 'handler-next-passphrase',
      }),
    );
    expect(data(await call('security.status'))).toMatchObject({ unlocked: true });
  });
});
