import { browser } from 'wxt/browser';

export interface PermissionStatus {
  allSites: boolean;
  origins: string[];
}

const SITE_ORIGINS = ['http://*/*', 'https://*/*'] as const;

/** 可选站点权限的查看与撤销；基础流程不依赖全站权限。 */
export class PermissionsService {
  async status(): Promise<PermissionStatus> {
    const granted = await browser.permissions.getAll();
    const origins = granted.origins ?? [];
    return {
      allSites: SITE_ORIGINS.some((origin) => origins.includes(origin)),
      origins,
    };
  }

  async revokeSites(): Promise<PermissionStatus> {
    try {
      await browser.permissions.remove({ origins: [...SITE_ORIGINS] });
    } catch {
      // 某些浏览器在未授权时抛错，视为已撤销。
    }
    return this.status();
  }
}
