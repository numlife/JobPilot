import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

const iconPaths = {
  16: 'icon/16.png',
  32: 'icon/32.png',
  48: 'icon/48.png',
  128: 'icon/128.png',
} as const;

export default defineConfig({
  srcDir: 'src',
  manifestVersion: 3,
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
    optimizeDeps: {
      exclude: ['@jobpilot/shared'],
    },
  }),
  manifest: ({ browser }) => {
    const base = {
      name: 'JobPilot',
      description: '基于本地简历知识库与 AI 语义理解的网页表单自动填充助手',
      version: '1.1.0',
      permissions: ['storage', 'activeTab', 'scripting'],
      host_permissions: ['http://127.0.0.1/*', 'http://localhost/*'],
      icons: iconPaths,
    };

    if (browser === 'firefox') {
      return {
        ...base,
        // Firefox 目前使用 optional_permissions 承载可选站点权限
        optional_permissions: ['https://*/*', 'http://*/*'],
        browser_specific_settings: {
          gecko: {
            id: 'jobpilot@local.dev',
            strict_min_version: '128.0',
          },
        },
      };
    }

    return {
      ...base,
      optional_host_permissions: ['https://*/*', 'http://*/*'],
    };
  },
});
