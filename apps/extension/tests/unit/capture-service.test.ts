import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CaptureService } from '@/application/capture-service';
import { field } from '../fixtures/fields';
import type { Envelope } from '@/infra/messaging/protocol';

const api = vi.hoisted(() => ({
  tabs: { query: vi.fn(), get: vi.fn(), sendMessage: vi.fn() },
  scripting: { executeScript: vi.fn() },
}));
vi.mock('wxt/browser', () => ({ browser: api }));

const status = vi.fn();
const service = new CaptureService({ status });
const result = {
  entries: [{ field: field('手机号'), value: '13800000000' }],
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

beforeEach(() => {
  vi.resetAllMocks();
  status.mockResolvedValue({ initialized: true, unlocked: true, autoLockMinutes: 15 });
  api.tabs.query.mockResolvedValue([{ id: 7 }]);
  api.tabs.get.mockResolvedValue({ id: 7, url: 'https://example.com/resume?private=ignored' });
  api.scripting.executeScript.mockResolvedValue([]);
  api.tabs.sendMessage.mockImplementation(async (_tabId: number, envelope: Envelope) => ({
    id: envelope.id,
    ok: true,
    data: result,
  }));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('采集编排与权限边界', () => {
  it('按需注入、归类，只返回预览，不缓存网址和采集值', async () => {
    const preview = await service.scan();
    expect(preview.fields[0]).toMatchObject({
      label: '手机号',
      concept: 'basics.phone',
      value: '13800000000',
    });
    expect(api.scripting.executeScript).toHaveBeenCalledWith({
      target: { tabId: 7 },
      files: ['/scanner.js'],
    });
    expect(api.tabs.sendMessage).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ type: 'content.capture' }),
    );
    expect(JSON.stringify(preview)).not.toContain('private=ignored');
  });

  it('资料库锁定时不读取网页', async () => {
    status.mockResolvedValue({ initialized: true, unlocked: false, autoLockMinutes: 15 });
    await expect(service.scan(7)).rejects.toMatchObject({ code: 'E_CRYPTO_LOCKED' });
    expect(api.tabs.get).not.toHaveBeenCalled();
    expect(api.scripting.executeScript).not.toHaveBeenCalled();
  });

  it('没有活动页和浏览器内部页均明确报错', async () => {
    api.tabs.query.mockResolvedValue([]);
    await expect(service.scan()).rejects.toMatchObject({ code: 'E_NO_ACTIVE_TAB' });
    api.tabs.get.mockResolvedValue({ url: 'chrome://settings' });
    await expect(service.scan(7)).rejects.toMatchObject({ code: 'E_NO_ACTIVE_TAB' });
    expect(api.scripting.executeScript).not.toHaveBeenCalled();
  });

  it('注入被拒绝时提供重新从网页打开插件的提示', async () => {
    api.scripting.executeScript.mockRejectedValue(new Error('permission denied'));
    await expect(service.scan(7)).rejects.toMatchObject({ code: 'E_INJECTION_FAILED' });
    expect(api.tabs.sendMessage).not.toHaveBeenCalled();
  });

  it.each([undefined, { id: 'wrong-request', ok: true, data: result }, { id: 'bad', ok: false }])(
    '拒绝无效响应或不匹配的请求 ID：%s',
    async (raw) => {
      api.tabs.sendMessage.mockResolvedValue(raw);
      await expect(service.scan(7)).rejects.toMatchObject({ code: 'E_SCAN_FAILED' });
    },
  );

  it('拒绝不符合内容契约的响应', async () => {
    api.tabs.sendMessage.mockImplementation(async (_tabId: number, envelope: Envelope) => ({
      id: envelope.id,
      ok: true,
      data: { html: '<p>unsupported</p>' },
    }));
    await expect(service.scan(7)).rejects.toMatchObject({ code: 'E_PROTOCOL_INVALID' });
  });

  it('超时退出并清理定时器，不阻塞后续重试', async () => {
    vi.useFakeTimers();
    api.tabs.sendMessage.mockReturnValue(new Promise<unknown>(() => {}));
    const assertion = expect(service.scan(7)).rejects.toMatchObject({ code: 'E_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(10_000);
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('网页关闭导致消息失败时不暴露内部异常', async () => {
    api.tabs.sendMessage.mockRejectedValue(new Error('private internal error'));
    await expect(service.scan(7)).rejects.toMatchObject({
      code: 'E_SCAN_FAILED',
      message: '网页已关闭或无法读取，请重新打开采集入口',
    });
  });
});
