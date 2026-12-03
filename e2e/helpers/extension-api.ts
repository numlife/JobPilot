import type { Page } from '@playwright/test';

interface EnvelopeLike {
  ok?: boolean;
  data?: unknown;
  error?: { code?: string; message?: string };
}

/** 在扩展页内直接走消息通道调用 background，用于准备测试数据。 */
export async function callBackground(
  page: Page,
  type: string,
  payload: Record<string, unknown> = {},
): Promise<EnvelopeLike> {
  return page.evaluate(
    async ({ type, payload }) => {
      const api = (
        globalThis as unknown as {
          chrome: {
            runtime: { sendMessage: (message: unknown) => Promise<unknown> };
          };
        }
      ).chrome;
      return api.runtime.sendMessage({
        protocolVersion: 1,
        id: crypto.randomUUID(),
        type,
        sentAt: Date.now(),
        payload,
      });
    },
    { type, payload },
  ) as Promise<EnvelopeLike>;
}

export async function findTabId(page: Page, url: string): Promise<number> {
  const tabId = await page.evaluate(async (targetUrl) => {
    const api = (
      globalThis as unknown as {
        chrome: {
          tabs: {
            query: (q: Record<string, unknown>) => Promise<Array<{ id?: number; url?: string }>>;
          };
        };
      }
    ).chrome;
    const tabs = await api.tabs.query({ url: 'http://127.0.0.1/*' });
    return tabs.find((tab) => tab.url === targetUrl)?.id ?? null;
  }, url);
  if (tabId === null) {
    throw new Error(`fixture tab not found: ${url}`);
  }
  return tabId;
}

export const TEST_PASSPHRASE = 'jobpilot-e2e-passphrase';

/** 初始化解锁口令并写入一份可用于匹配的资料。 */
export async function seedProfile(page: Page): Promise<string> {
  const initialized = await callBackground(page, 'security.initialize', {
    passphrase: TEST_PASSPHRASE,
  });
  if (initialized.ok !== true) {
    throw new Error(`security.initialize failed: ${initialized.error?.message ?? 'unknown'}`);
  }

  const created = await callBackground(page, 'profile.create', {
    name: 'E2E 资料',
    targetRole: '后端开发工程师',
  });
  if (created.ok !== true) {
    throw new Error(`profile.create failed: ${created.error?.message ?? 'unknown'}`);
  }
  const profileId = (created.data as { id: string }).id;

  const basics = await callBackground(page, 'profile.saveBasics', {
    profileId,
    input: {
      fullName: '张三',
      gender: 'male',
      birthDate: '2002-05-18',
      phone: '13800138000',
      email: 'zhangsan@example.com',
      wechat: 'zhangsan_wx',
      idNumber: null,
      location: '浙江省杭州市',
      hometown: '江苏省南京市',
      politicalStatus: '中共党员',
      website: null,
      github: null,
      linkedin: null,
      summary: '专注分布式系统的后端开发。',
    },
  });
  if (basics.ok !== true) {
    throw new Error(`profile.saveBasics failed: ${basics.error?.message ?? 'unknown'}`);
  }

  const education = await callBackground(page, 'profile.saveSection', {
    profileId,
    section: 'educations',
    inputs: [
      {
        school: '浙江大学',
        major: '计算机科学与技术',
        degree: 'master',
        startDate: '2023-09',
        endDate: '2026-06',
        gpa: '3.9/4.0',
        rank: null,
        city: '杭州',
        courses: ['分布式系统'],
        honors: [],
        description: null,
      },
    ],
  });
  if (education.ok !== true) {
    throw new Error(`profile.saveSection failed: ${education.error?.message ?? 'unknown'}`);
  }

  const intent = await callBackground(page, 'profile.saveJobIntent', {
    profileId,
    input: {
      cities: ['杭州', '上海'],
      roles: ['后端开发工程师'],
      industries: ['互联网'],
      salaryMin: 20000,
      salaryMax: 30000,
      availableDate: '2027-07-01',
      jobType: 'campus',
      remote: true,
    },
  });
  if (intent.ok !== true) {
    throw new Error(`profile.saveJobIntent failed: ${intent.error?.message ?? 'unknown'}`);
  }

  const projects = await callBackground(page, 'profile.saveSection', {
    profileId,
    section: 'projects',
    inputs: [
      {
        name: '分布式任务调度平台',
        role: '核心开发',
        startDate: '2024-03',
        endDate: '2024-12',
        background: '解决离线任务调度延迟高的问题。',
        responsibilities: ['设计调度器'],
        achievements: ['调度延迟降低 60%'],
        techStack: ['Go', 'etcd'],
        links: [],
      },
    ],
  });
  if (projects.ok !== true) {
    throw new Error(
      `profile.saveSection(projects) failed: ${projects.error?.message ?? 'unknown'}`,
    );
  }

  const qa = await callBackground(page, 'profile.saveSection', {
    profileId,
    section: 'qaPairs',
    inputs: [
      {
        question: '请做一下自我介绍',
        answer: '我是浙江大学计算机专业的硕士应届生，专注分布式存储与高并发服务开发。',
        tags: ['自我介绍'],
        maxChars: 300,
      },
    ],
  });
  if (qa.ok !== true) {
    throw new Error(`profile.saveSection(qaPairs) failed: ${qa.error?.message ?? 'unknown'}`);
  }

  return profileId;
}
